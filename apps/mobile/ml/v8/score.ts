import { v8 } from '../bayaBundle';
import type { ShapeAssessment } from '../handwritingShape';
import type { Point } from '../shared/features';
import { describeV8, descriptor } from './geometry';
import { modifier, modifierGate } from './modifier';
import { regions } from './regions';
import { decide, graphKeys, fusion, type Evidence, type ReviewScores } from './decision';

const cache = new WeakMap<Uint8Array, ReturnType<typeof describeV8>>();

export function compareV8(
  ink: Uint8Array,
  embedding: Float32Array,
  label: string,
  refs: Uint8Array[],
  entries: { embedding: number[] }[],
  framed?: Point[][],
  review?: ReviewScores,
) {
  if (
    !v8 ||
    entries.length !== 4 ||
    refs.length !== 4 ||
    embedding.length !== 64 ||
    !embedding.every(Number.isFinite) ||
    Math.abs(Math.hypot(...embedding) - 1) >= 0.001
  )
    throw Error('Invalid V8 inputs');
  const { config, rule } = v8;
  const a = describeV8(ink, config.curvature_smoothing);
  const mark = modifier(ink, framed, a.parts);
  const markIssue = modifierGate(mark, v8.modifiers[label], config.modifier_z_limit);
  const geometry = descriptor(a.values, v8.structural[label]);
  const bend = descriptor(a.values, v8.curvature[label]);
  const measure = regions(ink, a, config);
  const graphDeltas: number[][] = [];
  const scores = refs.map((ref, index) => {
    const b = cache.get(ref) ?? describeV8(ref, config.curvature_smoothing);
    cache.set(ref, b);
    if (review) graphDeltas.push(graphKeys.map(k => a.values[k] - b.values[k]));
    const z = entries[index].embedding;
    if (z.length !== 64 || !z.every(Number.isFinite) || Math.abs(Math.hypot(...z) - 1) >= 1e-5)
      throw Error('Invalid V8 reference');
    const snn = Math.max(0, Math.min(1, 1 - Math.hypot(...embedding.map((v, i) => v - z[i])) / 2));
    const pair = {
      ...measure(ref, b),
      snn,
      topology: geometry.similarity(b.values),
      curvature: bend.similarity(b.values),
    };
    if (!Object.values(pair).every(Number.isFinite)) throw Error('Invalid V8 metrics');
    return pair;
  });
  const evidence: Evidence = { pairs: scores, geometry: geometry.max, bend: bend.max, markIssue };
  if (review) evidence.graphDeltas = graphDeltas;
  const { outcome, index } = decide(evidence, rule, review);
  const passed = outcome === 'accepted';
  // A rejected comparison has no winning index. Keep the first pair for diagnostics only.
  const p = scores[passed ? index : 0];
  const shape: ShapeAssessment = {
    passed,
    reason: passed ? 'matched' : outcome === 'incomplete drawing' ? 'missing-ink' : 'shape',
    v8: { ...evidence, outcome },
    referenceIndex: index,
    snn: p.snn,
    foregroundSSIM: 2 * p.ssim - 1,
    fusion: fusion(p, rule),
    topologyScore: p.topology,
    curvature: p.curvature,
    spatial: p.spatial,
    dx: p.dx,
    dy: p.dy,
    extra_fraction: p.extra_fraction,
    missing_fraction: p.missing_fraction,
    extra_span: p.extra_span,
    missing_span: p.missing_span,
  };
  return { shape, scores, features: a.values, mark };
}
