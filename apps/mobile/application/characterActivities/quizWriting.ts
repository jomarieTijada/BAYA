import { vectorCapture } from '../../ml/bayaModelConfig';
import { validateCharacterMarks } from './modifierValidation';
import { hasRecognizableExtent } from './writingInput';
import { detachedCross, sideInk } from './sideInk';
import { validWritingCanvas } from '../../content/writingCanvasValidation';
import { expectedAuxiliary } from '../../ml/bayaClassLabels';
import { assessRecognition } from '../../ml/recognitionReliability';
import type { StrokeData } from '../../content/writingEngine';
import { preprocessBayaImageWithTransform } from '../../ml/bayaPreprocessing';
import {
  recognizeWriting, CAPTURE_SIZE, rasterPenWidth, captureWritingRgba, recognizePrepared,
  type BayaPrediction, type WritingCanvasGeometry,
} from '../../ml/writingRecognition';
import { characterFrame } from '../../ml/characterFrame';

// blocks tiny marks, if too small=null, passes valid (strokes)
export function quizFrame(strokes: StrokeData, geometry: WritingCanvasGeometry) {
  if (!hasRecognizableExtent(strokes, geometry)) return null;
  return characterFrame(strokes, geometry);
}

export async function recognizeQuizWriting(
  strokes: StrokeData, geometry: WritingCanvasGeometry, expectedCharacter: string,
  experiment?: 'detached-cross-v1',
): Promise<BayaPrediction[] | 'too-small' | 'separate-ink'> {
  if (!validWritingCanvas(strokes, geometry)) return 'too-small';
  if (vectorCapture) return recognizeWriting(strokes,geometry,3,{expectedCharacter,assessment:true});
  const frame = quizFrame(strokes, geometry);
  if (!frame) return 'too-small';
  const image = {
    width: CAPTURE_SIZE, height: CAPTURE_SIZE,
    data: captureWritingRgba(frame.strokes, frame.geometry),
  };
  const side = strokes.length > 1 ? sideInk(image, rasterPenWidth(frame.strokes, frame.geometry)) : null;
  if (side && !(experiment === 'detached-cross-v1' && side === 'lower-right'
    && detachedCross(strokes, geometry))) return 'separate-ink';
  const ranked = await recognizePrepared(preprocessBayaImageWithTransform(image), 3, { expectedCharacter, assessment: true });
  const validated = validateCharacterMarks(ranked, strokes, geometry);
  if (side) {
    const decision = assessRecognition(validated, expectedCharacter);
    if (decision.status !== 'recognized' || !decision.accepted
      || decision.prediction.classIndex !== validated[0].classIndex
      || expectedAuxiliary(decision.prediction.label).modifier !== 'virama') return 'separate-ink';
  }
  return validated;
}
