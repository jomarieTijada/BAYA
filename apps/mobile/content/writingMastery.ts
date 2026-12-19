import { BAYA_MODEL_CONFIG, isV6 } from '../ml/bayaModelConfig';
import { topologyFailures, topologyProfile } from '../ml/v6Topology';
import { similarity_policy as policy } from '../ml/bayaBundle';
import { BAYA_CLASS_LABELS, BAYA_OUTPUT_LABELS, canonicalTarget } from '../ml/bayaClassLabels';
import type { BayaPrediction } from '../ml/writingRecognition';
import type { StrokeData } from './writingEngine';

export const MIN_OCR_CONFIDENCE = 0.80;

// Raw model probabilities only. Do not round or apply this to similarity metrics.
export function ocrRejection(top: Pick<BayaPrediction, 'label' | 'classIndex' | 'probability'>, target?: string) {
  if (top.label === 'no_class') return 'no_class';
  if (!(top.probability >= MIN_OCR_CONFIDENCE)) return 'low-confidence';
  if (target !== undefined && top.classIndex !== writingClassId(target)) return 'wrong-character';
}

export const validityThreshold = (policy.selected_policy as { validity_threshold?: number }).validity_threshold;
export function validityPasses(value?: number) {
  return !isV6 || (typeof value === 'number' && value <= 1 && validityThreshold !== undefined && value >= validityThreshold);
}

// Evidence can cross serialization boundaries in quizzes and word recognition.
export function validShape(shape: BayaPrediction['shape'], rule: Pick<typeof policy.selected_policy, 'threshold' | 'spatial_limits'> &
    { validity_threshold?: number } = policy.selected_policy, requireValidity = isV6) {
  if (shape?.passed !== true || shape.reason !== 'matched') return false;
  if (!requireValidity) return true;
  const { threshold, spatial_limits: limits } = rule;
  const minimum = rule.validity_threshold;
  if (typeof shape.validityProbability !== 'number' || minimum === undefined ||
      !(shape.validityProbability >= minimum && shape.validityProbability <= 1)) return false;
  return Number.isInteger(shape.referenceIndex) && shape.referenceIndex >= 0 && shape.referenceIndex < 4
    && [shape.snn, shape.foregroundSSIM, shape.fusion].every(Number.isFinite)
    && shape.snn >= 0 && shape.snn <= 1 && Math.abs(shape.foregroundSSIM) <= 1
    && Math.abs(shape.fusion - (shape.snn + (shape.foregroundSSIM + 1) / 2) / 2) < 1e-6
    && shape.fusion >= threshold && shape.fusion <= 1
    && (Object.keys(limits) as (keyof typeof limits)[]).every(key => Number.isFinite(shape[key]) && shape[key] >= 0 && shape[key] <= limits[key]);
}

export const REQUIRED_SUCCESSFUL_TRIALS = 2;
export const BAYA_WRITING_MASTERY_POLICY = Object.freeze({ requiredValidAttempts: REQUIRED_SUCCESSFUL_TRIALS });

/** IDs are model output indices, never a target-biased display-label comparison. */
export function writingClassId(label: string): number {
  return BAYA_CLASS_LABELS.indexOf(canonicalTarget(label));
}

export function validPredictions(predictions: readonly BayaPrediction[]): boolean {
  return Array.isArray(predictions) && predictions.length > 0 && new Set(predictions.map(p => p?.classIndex)).size === predictions.length
    && predictions.every(p => p && Number.isInteger(p.classIndex) && p.classIndex >= 0
      && p.classIndex < BAYA_OUTPUT_LABELS.length && typeof p.label === 'string'
      && (p.label === 'no_class' ? BAYA_OUTPUT_LABELS[p.classIndex] === p.label : writingClassId(p.label) === p.classIndex)
      && typeof p.probability === 'number' && Number.isFinite(p.probability) && p.probability >= 0 && p.probability <= 1);
}

/** Input must be ranked by the inference layer's stable descending order. */
export function isValidWritingResult(target: string, ranked: readonly BayaPrediction[]): boolean {
  if (BAYA_MODEL_CONFIG.profile === topologyProfile) {
    const shape = ranked?.[0]?.shape;
    const check = shape?.topology?.find(e => e.referenceIndex === shape.referenceIndex);
    if (!check?.scores || check.failures?.length !== 0 || topologyFailures(check.scores).length) return false;
  }
  return validPredictions(ranked) && ranked.every((p, i) => i === 0 || ranked[i - 1].probability >= p.probability)
    && !ranked[0].rejection && !ocrRejection(ranked[0], target) && validShape(ranked[0].shape)
    && (ranked[0].validityProbability === undefined || ranked[0].validityProbability === ranked[0].shape?.validityProbability);
}

export function nextValidCount(count: number, valid: boolean): number {
  let current;
  if (Number.isInteger(count) && count >= 0) {
    current = count;
  } else {
    current = 0;
  }
  if (valid) {
    current += 1;
  }
  return Math.min(REQUIRED_SUCCESSFUL_TRIALS, current);
}

export interface ModelWritingAttempt {
  characterId: string;
  strokeData: StrokeData;
  imageData: null;
  recognizedClassId: string;
  confidence: number;
  shape?: BayaPrediction['shape'];
  result: 'valid' | 'invalid';
  attemptedAt: string;
}
