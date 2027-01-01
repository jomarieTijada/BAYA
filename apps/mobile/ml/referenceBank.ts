import { compareV8 } from './v8/score';
import type { Point } from './shared/features';
import {compareStandard} from './v7a/score';
import { reference } from './modelAssets';
import {
  v8, standard, similarity_policy as policy,
  reference_embeddings as embeddings,
  preprocessing as cfg,
} from './bayaBundle';
import { compareSkeletons, describe, generalizedProfile, referenceSkeleton, structuralFailures } from './generalizedStructure';
import model from './bayaActiveModel.json';
import { alignedMatch, minimumCandidateFusion } from './handwritingAlignment';
import { describeTopology, topologyEvidence, topologyProfile, type TopologyEvidence } from './v6Topology';
import { compareReference, eiStructure, learnerFields, type ShapeAssessment } from './handwritingShape';

export const diagnostics = new WeakMap<ShapeAssessment,ReturnType<typeof compareStandard | typeof compareV8>>();
const bank: Record<string, { image: string; embedding: number[] }[]> = embeddings;
//compares the input against reference, validate shape
export async function validateShape(
  ink: Uint8Array,
  embedding: Float32Array,
  label: string,
  diagnostic?: { expected?: string; predicted: string; confidence: number },
  framed?: Point[][],
  review?: import('./v8/decision').ReviewScores,
) {
  const entries = bank[label];
  if (!Array.isArray(entries) || !entries.length) throw Error('Missing model reference bank.');
  if (v8 || standard) {
    if (entries.length!==4 || entries.some(e=>!e.image.startsWith('reference_templates/'+label+'/') ||
      e.embedding.length!==64 || !e.embedding.every(Number.isFinite) || Math.abs(Math.hypot(...e.embedding)-1)>.001))
      throw Error('Invalid handwriting references');
    const images=await Promise.all(entries.map(e=>reference(e.image)));
    const result=v8 ? compareV8(ink,embedding,label,images,entries,framed,review)
      : compareStandard(ink,embedding,label,images,entries);
    if (__DEV__) diagnostics.set(result.shape,result);
    return result.shape;
  }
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
  const comparisons: ShapeAssessment[] = [];
  let topology: ReturnType<typeof describeTopology> | undefined;
  for (const entry of entries) {
    if (
      !entry.image.startsWith('reference_templates/' + label + '/') ||
      entry.embedding.length !== embedding.length ||
      !entry.embedding.every(Number.isFinite) ||
      Math.abs(Math.hypot(...entry.embedding) - 1) > 0.001
    )
      throw Error('Invalid model reference embedding');
  }

  const templates = model.profile === topologyProfile
    ? await Promise.all(entries.map(entry => reference(entry.image)))
    : undefined;
  for (const [i, entry] of entries.entries()) {
    const template = templates ? templates[i] : await reference(entry.image);
    const metrics = compareReference(
      a,
      embedding,
      template,
      entry.embedding,
      i,
      model.profile
    );
    if (templates) comparisons.push(metrics);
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
  if (templates && !firstPassing && best && best.fusion >= minimumCandidateFusion) {
    const match = alignedMatch(a, topology ?? describeTopology(ink), embedding, templates, entries, comparisons);
    if (match) return match;
  }
  if (!structural) {
    const result = firstPassing ?? best!;
    if (evidence.length) result.topology = evidence;
    return result;
  }

  const result = firstPassing ?? best!;
  result.profilePassed = result.passed;
  result.structure = { extraBranch, missingBranch, extraComponent };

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
