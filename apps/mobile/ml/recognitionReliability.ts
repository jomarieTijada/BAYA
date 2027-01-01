import { validWritingCanvas } from '../content/writingCanvasValidation';
import { isValidWritingResult, ocrRejection, validPredictions, validityPasses } from '../content/writingMastery';
import type { StrokeData } from '../content/writingEngine';
import type { BayaPrediction } from './writingRecognition';


export type RecognitionDecision =
  | { status: 'recognized'; prediction: BayaPrediction; accepted: boolean }
  | { status: 'uncertain'; reason: 'missing-structural-assessment' }
  | { status: 'insufficient-input' }
  | { status: 'rejected'; reason: 'invalid-handwriting' | 'validated-non-baybayin' | 'low-confidence' | 'wrong-character' }
  | { status: 'error' };

  // interpret the model output and determine if valid handwriting
export function assessRecognition(predictions: readonly BayaPrediction[], target?: string, preview = false): RecognitionDecision {
  if (!validPredictions(predictions)) return { status: 'error' };
  const top = [...predictions].sort((a, b) => b.probability - a.probability || a.classIndex - b.classIndex)[0];
  const reason = ocrRejection(top, target, preview) ?? top.rejection;
  if (reason) return { status: 'rejected', reason: reason === 'no_class' ? 'validated-non-baybayin' : reason };
  if (typeof top.shape?.passed !== 'boolean') {
    return { status: 'uncertain', reason: 'missing-structural-assessment' };
  }
  if (!validityPasses(top.shape.validityProbability) ||
      (top.validityProbability !== undefined && top.validityProbability !== top.shape.validityProbability))
    return { status: 'rejected', reason: 'invalid-handwriting' };
  return { status: 'recognized', prediction: { ...top }, accepted: isValidWritingResult(target ?? top.label, [top], preview) };
}

//check the recognition if it is match to the target
export function canAwardWritingMastery(input: {
  strokes: StrokeData;
  geometry: { width: number; height: number };
  target: string;
  decision: RecognitionDecision;
  preview?: boolean;
}): boolean {
  return validWritingCanvas(input.strokes, input.geometry)
    && input.decision.status === 'recognized' && input.decision.accepted
    && isValidWritingResult(input.target, [input.decision.prediction], input.preview);
}
