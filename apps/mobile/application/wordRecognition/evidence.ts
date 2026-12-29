import { assessRecognition } from '../../ml/recognitionReliability';
import type { BayaPrediction } from '../../ml/writingRecognition';
import { token } from './language';
import type { Box, InkPart } from './segmentation';

export type Unit = {
  field?: number;
  box?: Box;
  kind: string;
  members: number[];
  parts?: InkPart[];
  isolatedLine?: boolean;
  validatedToken?: string | null;
  strokeIds: number[];
  predictionIndex: number | null;
  reason?: string;
};
export type Prediction = {
  primary: BayaPrediction;
  ranked: BayaPrediction[];
  shape: NonNullable<BayaPrediction['shape']> | null;
};
export type Observation = {
  status: 'recognized' | 'uncertain' | 'technical-error';
  tokens: readonly string[];
  reasons: string[];
  raw: Prediction[];
  segments: Unit[];
  sourceCount: number;
  method: string;
};

export function validUnit(p: Prediction | undefined, id: string) {
  if (!p?.primary || !Array.isArray(p.ranked) || !p.ranked.length) return false;
  const top = p.ranked[0];
  const decision = assessRecognition(p.ranked, id);
  return (
    decision.status === 'recognized' && decision.accepted && !p.primary.rejection &&
    p.ranked.every((entry, i) => !i || entry.probability <= p.ranked[i-1].probability) &&
    top.label === id &&
    p.primary.label === id &&
    p.primary.classIndex === top.classIndex &&
    p.primary.probability === top.probability &&
    [p.shape, top.shape, p.primary.shape].every(
      (shape) =>
        shape?.passed === true &&
        shape.reason === 'matched' &&
        Number.isFinite(shape.fusion) &&
        Number.isFinite(shape.snn) &&
        Number.isFinite(shape.foregroundSSIM)
    ) &&
    token(id).curriculum
  );
}

// Recheck the evidence at the grading boundary, including after serialization.
export function completeObservation(r: Observation) {
  if (
    !r.method ||
    !Array.isArray(r.segments) ||
    !Array.isArray(r.raw) ||
    !Array.isArray(r.tokens) ||
    r.status !== 'recognized' ||
    r.reasons?.length !== 0 ||
    !r.tokens?.length ||
    r.raw?.length !== r.tokens.length ||
    r.segments?.length !== r.tokens.length ||
    !Number.isSafeInteger(r.sourceCount) ||
    r.sourceCount < 1
  )
    return false;
  const owned = new Set<number>();
  for (const [i, unit] of r.segments.entries()) {
    if (
      !unit ||
      !['character-body', 'stroke-body'].includes(unit.kind) ||
      !Array.isArray(unit.strokeIds) ||
      unit.reason ||
      unit.isolatedLine ||
      (unit.validatedToken !== undefined && unit.validatedToken !== r.tokens[i]) ||
      unit.predictionIndex !== i ||
      !unit.strokeIds?.length ||
      (r.method === 'guided' && unit.field !== i) ||
      !validUnit(r.raw[i], r.tokens[i])
    )
      return false;
    for (const id of unit.strokeIds) {
      if (!Number.isInteger(id) || id < 0 || id >= r.sourceCount || owned.has(id)) return false;
      owned.add(id);
    }
  }
  return owned.size === r.sourceCount;
}
