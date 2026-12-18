import { BAYA_CLASS_LABELS, BAYA_OUTPUT_LABELS } from '../ml/bayaClassLabels';
import type { BayaPrediction } from '../ml/writingRecognition';
import type { StrokeData } from './writingEngine';

export const MIN_OCR_CONFIDENCE = 0.80;

// Raw model probabilities only. Do not round or apply this to similarity metrics.
export function ocrRejection(top: Pick<BayaPrediction, 'label' | 'classIndex' | 'probability'>, target?: string) {
  if (top.label === 'no_class') return 'no_class';
  if (!(top.probability >= MIN_OCR_CONFIDENCE)) return 'low-confidence';
  if (target !== undefined && top.classIndex !== writingClassId(target)) return 'wrong-character';
}

export const REQUIRED_SUCCESSFUL_TRIALS = 2;
export const BAYA_WRITING_MASTERY_POLICY = Object.freeze({ requiredValidAttempts: REQUIRED_SUCCESSFUL_TRIALS });

/** IDs are model output indices, never a target-biased display-label comparison. */
export function writingClassId(label: string): number {
  const canonical = label.trim().toLowerCase().replace(/\s*\/\s*/g, '_');
  return BAYA_CLASS_LABELS.indexOf(canonical as typeof BAYA_CLASS_LABELS[number]);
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
  return validPredictions(ranked) && ranked.every((p, i) => i === 0 || ranked[i - 1].probability >= p.probability)
    && !ranked[0].rejection && !ocrRejection(ranked[0], target) && ranked[0].shape?.passed === true
    && ranked[0].shape.reason === 'matched';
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
