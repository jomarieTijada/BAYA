import { previewLessons } from '../../constants/lessonPolicy';
import { validateCharacterMarks } from './modifierValidation';
import { hasRecognizableExtent } from './writingInput';
import { separatePracticeBody } from './sideInk';
import { validWritingCanvas } from '../../content/writingCanvasValidation';
import type { StrokeData } from '../../content/writingEngine';
import { validPredictions, type ModelWritingAttempt } from '../../content/writingMastery';
import { BAYA_CLASS_LABELS } from '../../ml/bayaClassLabels';
import { assessRecognition, canAwardWritingMastery } from '../../ml/recognitionReliability';
import {
  recognizeWriting,
  type BayaPrediction, type BayaRecognitionObserver, type WritingCanvasGeometry,
} from '../../ml/writingRecognition';

// Rank probabilities
export function rankPredictions(predictions: BayaPrediction[]): BayaPrediction[] {
  if (!validPredictions(predictions)) throw new Error('Invalid recognition predictions.');
  return [...predictions].sort((left, right) => right.probability - left.probability).slice(0, 3);
}
// See the input if theres an issue, null if no issue
export function practiceInputIssue(strokes: StrokeData, geometry: WritingCanvasGeometry): 'empty' | 'too-small' | null {
  const insufficient = strokes.length ? 'too-small' : 'empty';
  if (!validWritingCanvas(strokes, geometry)) return insufficient;
  return hasRecognizableExtent(strokes, geometry) ? null : 'too-small';
}

//inspect the predictions and validates, and grades a practice writing attempt
export async function assessPracticeWriting(
  strokes: StrokeData, geometry: WritingCanvasGeometry, target: string, observer?: BayaRecognitionObserver,
) {
  const issue = practiceInputIssue(strokes, geometry);
  if (issue) return { ranked: [], decision: { status: issue }, attempt: null };
  if (separatePracticeBody(strokes, geometry)) {
    return { ranked: [], decision: { status: 'separate-ink' as const }, attempt: null };
  }
  const predictions = await recognizeWriting(strokes, geometry, 3, { ...observer, expectedCharacter: target, lessonPreview: previewLessons });
  if (!validPredictions(predictions)) throw new Error('BAYA recognition returned malformed predictions.');
  const ranked = validateCharacterMarks(rankPredictions(predictions), strokes, geometry);
  const decision = assessRecognition(ranked, target, previewLessons);
  const miss = decision.status === 'rejected' && decision.reason !== 'validated-non-baybayin';
  if (decision.status !== 'recognized' && !miss) return { ranked, decision, attempt: null };
  const top = ranked[0];
  const valid = canAwardWritingMastery({ strokes, geometry, target, decision, preview: previewLessons });
  const attempt: ModelWritingAttempt = {
    characterId: target, strokeData: strokes, imageData: null,
    recognizedClassId: BAYA_CLASS_LABELS[top.classIndex], confidence: top.probability, shape: top.shape,
    result: valid ? 'valid' : 'invalid', attemptedAt: new Date().toISOString(),
  };
  return { ranked, decision, attempt };
}

export function assessQuizWriting(predictions: BayaPrediction[], target: string) {
  const decision = assessRecognition(predictions, target);
  if (decision.status !== 'recognized') {
    return { decision, failure: 'reason' in decision ? decision.reason : decision.status };
  }
  // Only the original top prediction
  if (!decision.accepted || decision.prediction.classIndex !== predictions[0].classIndex) {
    return { decision, failure: 'structure-retry' };
  }
  return { decision, answer: { kind: 'writing' as const, prediction: decision.prediction } };
}
