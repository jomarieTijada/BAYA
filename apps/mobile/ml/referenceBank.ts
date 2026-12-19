import {
  similarity_policy as policy,
  reference_embeddings as embeddings,
  preprocessing as cfg,
} from './bayaBundle';
import { compareSkeletons, describe, generalizedProfile, referenceSkeleton, structuralFailures } from './generalizedStructure';
import model from './bayaActiveModel.json';
import { describeTopology, topologyEvidence, topologyProfile, type TopologyEvidence } from './v6Topology';
import { compareReference, eiStructure, learnerFields, type ShapeAssessment } from './handwritingShape';

const bank: Record<string, { image: string; embedding: number[] }[]> = embeddings;
const hashes: Record<string, string> = model.sha256;
const cache = new Map<string, Promise<Uint8Array>>();
async function readReference(path: string) {
  const hash = hashes[path];
  if (!hash) throw Error('Unknown model reference');
  const integrity = 'sha256-' + btoa(String.fromCharCode(...hash.match(/../g)!.map((v) => parseInt(v, 16))));
  const response = await fetch(model.labelsUrl.slice(0, -'labels.json'.length) + path, {
    integrity,
  });
  if (!response.ok) throw Error('Missing reference image');
  const bitmap = await createImageBitmap(await response.blob());
  try {
    if (bitmap.width !== cfg.image_size || bitmap.height !== cfg.image_size)
      throw Error('Invalid reference dimensions');
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw Error('Canvas unavailable');
    ctx.drawImage(bitmap, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return Uint8Array.from({ length: canvas.width * canvas.height }, (_, i) => 255 - data[i * 4]);
  } finally {
    bitmap.close();
  }
}
function reference(path: string) {
  let promise = cache.get(path);
  if (!promise) {
    promise = readReference(path).catch((error) => {
      cache.delete(path);
      throw error;
    });
    cache.set(path, promise);
  }
  return promise;
}
export async function validateShape(
  ink: Uint8Array,
  embedding: Float32Array,
  label: string,
  diagnostic?: { expected?: string; predicted: string; confidence: number }
) {
  const entries = bank[label];
  if (!Array.isArray(entries) || !entries.length) throw Error('Missing model reference bank.');
  const legacy = model.profile === 'v4';
  const skeleton = model.profile === generalizedProfile ? describe(ink) : undefined;
  const local = !!skeleton || model.profile === 'ocr_snn_ssim_local';
  const structural = legacy || local || model.profile === 'ocr_snn_ssim_structure';
  const a = learnerFields(ink, structural, local);
  const parts = a.components.length > 2 && a.regions?.length === 2 ? a.regions : a.components;
  const vowelIssue = structural && label === 'e_i' ? eiStructure(parts) : undefined;
  let broken = local;
  let depthLoss = Infinity, depthVotes = 0;
  let excessiveInk = local, deficientInk = local;
  let firstPassing: ShapeAssessment | undefined;
  const references = [];
  let extraBranch = true;
  let extraComponent = true;
  let missingBranch = true;
  let isolatedExtra = true;
  let isolatedMissing = true;
  let best: ShapeAssessment | undefined;
  const evidence: TopologyEvidence[] = [];
  let topology: ReturnType<typeof describeTopology> | undefined;
  for (const [i, entry] of entries.entries()) {
    if (
      !entry.image.startsWith('reference_templates/' + label + '/') ||
      entry.embedding.length !== embedding.length ||
      !entry.embedding.every(Number.isFinite) ||
      Math.abs(Math.hypot(...entry.embedding) - 1) > 0.001
    )
      throw Error('Invalid model reference embedding');
    const template = await reference(entry.image);
    const metrics = compareReference(
      a,
      embedding,
      template,
      entry.embedding,
      i,
      model.profile
    );
    if (model.profile === topologyProfile && metrics.passed) {
      topology ??= describeTopology(ink);
      const check = topologyEvidence(topology, template, metrics);
      evidence.push(check);
      if (check.failures.length) {
        metrics.passed = false;
        metrics.reason = 'shape';
      }
    }
    if (skeleton) {
      const scores = compareSkeletons(skeleton, referenceSkeleton(template), metrics.dx, metrics.dy);
      const failures = structuralFailures(scores, metrics);
      metrics.generalized = { scores, failures };
      if (failures.length) {
        metrics.passed = false;
        metrics.reason = 'shape';
      }
    }
    if (metrics.passed && (!firstPassing || (!legacy && metrics.fusion > firstPassing.fusion)))
      firstPassing = metrics;
    if (!best || metrics.fusion > best.fusion) best = metrics;
    if (!structural) continue;
    if (metrics.local) {
      broken &&= metrics.local.broken;
      depthLoss = Math.min(depthLoss, metrics.local.depthLoss);
      if (metrics.local.depthLoss > policy.spatial.tolerance_px) depthVotes++;
      excessiveInk &&= metrics.extra_fraction > policy.selected_policy.spatial_limits.extra_fraction;
      deficientInk &&= metrics.missing_fraction > policy.selected_policy.spatial_limits.missing_fraction;
    }
    extraComponent &&= metrics.extraComponent === true;
    extraBranch &&= metrics.extraBranch === true;
    missingBranch &&= metrics.missingBranch === true;
    isolatedExtra &&= metrics.isolatedExtra === true;
    isolatedMissing &&= metrics.isolatedMissing === true;
    if (__DEV__ && legacy && diagnostic) {
      const limits = policy.selected_policy.spatial_limits;
      const required = { fusion: policy.selected_policy.threshold, ...limits };
      const checks = {
        fusion: metrics.fusion >= required.fusion,
        extra_fraction: metrics.extra_fraction <= required.extra_fraction,
        missing_fraction: metrics.missing_fraction <= required.missing_fraction,
        extra_span: metrics.extra_span <= required.extra_span,
        missing_span: metrics.missing_span <= required.missing_span,
      };
      type Check = keyof typeof checks;
      const failed = (Object.keys(checks) as Check[]).filter((key) => !checks[key]);
      // Name the exact comparison that rejects each template, never a generic reason.
      const failedCondition = failed
        .map((key) => {
          const operator = key === 'fusion' ? '<' : '>';
          return `${key}=${metrics[key].toFixed(4)} ${operator} ${required[key].toFixed(4)}`;
        })
        .join('; ');
      references.push({ template: entry.image, ...metrics, required, checks, failed, failedCondition });
    }
    if (legacy && firstPassing && !extraBranch && !extraComponent && !missingBranch && (!__DEV__ || !diagnostic)) break;
  }
  if (!structural) {
    const result = firstPassing ?? best!;
    if (evidence.length) result.topology = evidence;
    return result;
  }
  // A local veto needs agreement across the bank. The numeric checks still
  // have to pass together on a single reference.
  const result = firstPassing ?? best!;
  result.profilePassed = result.passed;
  result.structure = { extraBranch, missingBranch, extraComponent };
  // Require less depth than even the shallowest accepted form and a
  // loss exceeding the spatial tolerance on at least three of four.
  const flattened = local && depthLoss > 0 && depthVotes * 4 >= entries.length * 3;
  if (local) result.localConsensus = { broken, depthLoss, depthVotes, flattened, excessiveInk, deficientInk };
  const extraMark = extraBranch || extraComponent;
  const localFailure = extraMark || missingBranch;
  if (vowelIssue) {
    result.passed = false;
    result.reason = 'shape';
    result.vowelIssue = vowelIssue;
  } else if (localFailure) {
    result.passed = false;
    result.reason = extraMark && missingBranch ? 'shape' : extraMark ? 'extra-ink' : 'missing-ink';
  } else if (broken || flattened || excessiveInk || deficientInk) {
    result.passed = false;
    result.reason = broken ? 'missing-ink' : flattened || excessiveInk === deficientInk
      ? 'shape' : excessiveInk ? 'extra-ink' : 'missing-ink';
  } else if (!firstPassing && isolatedExtra !== isolatedMissing) {
    result.reason = isolatedExtra ? 'extra-ink' : 'missing-ink';
  }
  if (__DEV__ && legacy && diagnostic) {
    const closest =
      !firstPassing && best
        ? references.find((item) => item.referenceIndex === best.referenceIndex)
        : undefined;
    console.info(
      '[BAYA V4] Reference comparison',
      JSON.stringify({
        ...diagnostic,
        bank: label,
        dimensions: [cfg.image_size, cfg.image_size],
        foregroundPixels: a.field.points.length,
        minimumFusion: policy.selected_policy.threshold,
        spatialMaxima: policy.selected_policy.spatial_limits,
        fusionWeights: policy.fusion_weights,
        references,
        rejectedBy: vowelIssue
          ? { reason: result.reason, vowelIssue }
          : localFailure
            ? {
                reason: result.reason,
                extraBranch,
                extraComponent,
                missingBranch,
                condition: 'All references agree on a structural mismatch',
              }
            : closest
              ? {
                  template: closest.template,
                  reason: best!.reason,
                  failed: closest.failed,
                  condition: closest.failedCondition,
                }
              : null,
        accepted: result.passed && (!diagnostic.expected || diagnostic.expected === diagnostic.predicted),
      })
    );
  }
  return result;
}
