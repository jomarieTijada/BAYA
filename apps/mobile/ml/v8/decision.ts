import type { ShapeAssessment } from '../handwritingShape';
import type { modifierGate } from './modifier';
import { v8Review1 } from '../bayaQuizHistory.json';
import type { Rule } from './settings';

type Metric = keyof Rule['weights'];
export type Pair = Record<Metric, number> & {
  dx: number;
  dy: number;
  extra_fraction: number;
  missing_fraction: number;
  extra_span: number;
  missing_span: number;
};
export type Evidence = {
  geometry: number;
  bend: number;
  markIssue: ReturnType<typeof modifierGate>;
  pairs: Pair[];
  // Count differences for each reference. Older frozen results need no extra evidence.
  graphDeltas?: number[][];
};
export type Outcome =
  | 'accepted'
  | 'incomplete drawing'
  | 'uncertain drawing'
  | NonNullable<Evidence['markIssue']>;

export function fusion(pair: Pair, rule: Rule) {
  return (Object.keys(rule.weights) as Metric[]).reduce((sum, key) => sum + rule.weights[key] * pair[key], 0);
}

function complete(pair: Pair, rule: Rule) {
  return (
    pair &&
    (Object.keys(rule.weights) as Metric[]).every(
      (k) => Number.isFinite(pair[k]) && pair[k] >= 0 && pair[k] <= 1,
    ) &&
    [pair.dx, pair.dy].every((v) => Number.isInteger(v) && Math.abs(v) <= 6) &&
    [pair.extra_fraction, pair.missing_fraction].every((v) => Number.isFinite(v) && v >= 0 && v <= 1) &&
    [pair.extra_span, pair.missing_span].every((v) => Number.isFinite(v) && v >= 0 && v <= Math.SQRT2)
  );
}

export const graphKeys = ['components', 'holes', 'endpoints', 'junctions', 'branches'] as const;

function sameGraph(e: Evidence, index: number) {
  const delta = e.graphDeltas?.[index];
  return Array.isArray(delta) && delta.length === graphKeys.length &&
    graphKeys.every((_, i) => delta[i] === 0);
}

// Only the local review profile supplies both independent, unrounded scores.
export type ReviewScores = { raw: number; validity: number };
export function reviewEligible(scores?: ReviewScores) {
  return !!scores && Number.isFinite(scores.raw) && scores.raw >= v8Review1.raw && scores.raw <= 1 &&
    Number.isFinite(scores.validity) && scores.validity >= v8Review1.validity && scores.validity <= 1;
}

// Frozen F, after independent OCR, prompt and validity checks. Residual consensus
// uses the entire bank. Stop at the first coherent match in exported order.
export function decide(e: Evidence, rule: Rule, review?: ReviewScores): { outcome: Outcome; index: number } {
  const reject = (outcome: Outcome) => ({ outcome, index: -1 });
  if (
    !e ||
    !Array.isArray(e.pairs) ||
    e.pairs.length !== rule.references ||
    !Array.from(e.pairs).every((p) => complete(p, rule)) ||
    ![e.geometry, e.bend].every((v) => Number.isFinite(v) && v >= 0)
  )
    return reject('uncertain drawing');
  if (e.markIssue !== null) return reject(e.markIssue || 'uncertain drawing');
  if (e.pairs.every((p) => p.missing_fraction > rule.residual)) return reject('incomplete drawing');
  if (e.geometry > rule.zlimit || e.bend > rule.zlimit) return reject('uncertain drawing');
  const firstMatch = (threshold: number, strict = false) => e.pairs.findIndex(
    (p, i) => (!strict || sameGraph(e, i)) &&
      Math.min(p.topology, p.curvature) >= rule.component &&
      Math.min(p.local, p.centerline) >= rule.local_floor &&
      fusion(p, rule) >= threshold,
  );
  // Preserve every original winner, including its index. Reconsider only a fusion miss.
  let index = firstMatch(rule.threshold);
  if (index < 0 && reviewEligible(review)) index = firstMatch(v8Review1.fusion, true);
  return index < 0 ? reject('uncertain drawing') : { outcome: 'accepted', index };
}

export function validV8(shape: ShapeAssessment | undefined, rule: Rule, reviewRaw?: number) {
  if (
    !shape?.v8 ||
    shape.v8.outcome !== 'accepted' ||
    shape.passed !== true ||
    shape.reason !== 'matched' ||
    !Number.isFinite(shape.validityProbability) ||
    !(shape.validityProbability! >= rule.validity && shape.validityProbability! <= 1)
  )
    return false;
  const { index } = decide(shape.v8, rule, reviewRaw === undefined ? undefined : {
    raw: reviewRaw, validity: shape.validityProbability!,
  });
  if (index < 0 || index !== shape.referenceIndex) return false;
  const p = shape.v8.pairs[index];
  return (
    shape.fusion === fusion(p, rule) &&
    shape.snn === p.snn &&
    shape.foregroundSSIM === 2 * p.ssim - 1 &&
    shape.spatial === p.spatial &&
    shape.curvature === p.curvature &&
    shape.topologyScore === p.topology &&
    shape.dx === p.dx &&
    shape.dy === p.dy &&
    shape.extra_fraction === p.extra_fraction &&
    shape.missing_fraction === p.missing_fraction &&
    shape.extra_span === p.extra_span &&
    shape.missing_span === p.missing_span
  );
}
