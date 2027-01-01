import { standard } from '../bayaBundle';
import { alignedMetrics, learnerFields, type ShapeAssessment } from '../handwritingShape';
import { features } from '../shared/features';
import type { StandardConfig } from './settings';

const cached = new WeakMap<Uint8Array, ReturnType<typeof features>>();
export function measure(
  ink: Uint8Array,
  ref: Uint8Array,
  label: string,
  a = features(ink),
  fields = learnerFields(ink, false),
) {
  if (!standard) throw Error('Missing V7A configuration');
  const b = cached.get(ref) ?? features(ref);
  cached.set(ref, b);
  function similarity(profile: StandardConfig['structural']) {
    const stats = profile[label].features;
    let loss = 0;
    for (const [key, { median, scale }] of Object.entries(stats)) {
      const d = Math.abs(a[key] - b[key]) / scale;
      const excess = Math.max(0, Math.abs(a[key] - median) / scale - 1);
      loss += Math.min(3, (d + Math.min(d, excess)) / 2);
    }
    return Math.exp(-loss / Object.keys(stats).length);
  }
  return {
    ...alignedMetrics(ink, ref, fields),
    topology: similarity(standard.structural),
    curvature: similarity(standard.curvature),
  };
}

export function fusion(
  scores: Record<keyof StandardConfig['rule']['weights'], number>,
  rule: StandardConfig['rule'],
) {
  const w = rule.weights;
  return (
    w.snn * scores.snn +
    w.ssim * scores.ssim +
    w.spatial * scores.spatial +
    w.topology * scores.topology +
    w.curvature * scores.curvature
  );
}
export function validStandard(shape: ShapeAssessment | undefined, rule: StandardConfig['rule']) {
  if (
    !shape ||
    shape.passed !== true ||
    shape.reason !== 'matched' ||
    !Number.isInteger(shape.referenceIndex) ||
    shape.referenceIndex < 0 ||
    shape.referenceIndex >= 4 ||
    !Number.isFinite(shape.validityProbability) ||
    !Number.isFinite(shape.foregroundSSIM) ||
    !(shape.validityProbability! >= rule.validity && shape.validityProbability! <= 1)
  )
    return false;
  const scores = {
    snn: shape.snn,
    ssim: (1 + shape.foregroundSSIM) / 2,
    spatial: shape.spatial!,
    topology: shape.topologyScore!,
    curvature: shape.curvature!,
  };
  return (
    Object.values(scores).every((v) => Number.isFinite(v) && v >= 0 && v <= 1) &&
    shape.fusion === fusion(scores, rule) &&
    shape.fusion >= rule.threshold
  );
}

export function compareStandard(
  ink: Uint8Array,
  embedding: Float32Array,
  label: string,
  refs: Uint8Array[],
  entries: { embedding: number[] }[],
) {
  if (
    !standard ||
    refs.length !== 4 ||
    entries.length !== 4 ||
    embedding.length !== 64 ||
    !embedding.every(Number.isFinite) ||
    Math.abs(Math.hypot(...embedding) - 1) > 0.001
  )
    throw Error('Invalid V7A evidence');
  const { rule } = standard;
  const fields = learnerFields(ink, false),
    a = features(ink);
  const scores = refs.map((ref, referenceIndex) => {
    const reference = entries[referenceIndex].embedding;
    const snn = Math.max(0, Math.min(1, 1 - Math.hypot(...embedding.map((v, j) => v - reference[j])) / 2));
    const parts = { ...measure(ink, ref, label, a, fields), snn };
    const value = fusion(parts, rule);
    if (!Number.isFinite(value)) throw Error('Malformed reference comparison');
    return { ...parts, referenceIndex, fusion: value };
  });
  const { topology, ssim_raw, ssim, ...best } = scores.reduce((a, b) => (a.fusion >= b.fusion ? a : b));
  const passed = best.fusion >= rule.threshold;
  const shape: ShapeAssessment = {
    ...best,
    topologyScore: topology,
    foregroundSSIM: ssim_raw,
    passed,
    reason: passed ? 'matched' : 'shape',
  };
  return { shape, scores, features: a };
}
