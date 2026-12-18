import type { StrokeData } from '../../content/writingEngine';
import { preprocessBayaImageWithTransform } from '../../ml/bayaPreprocessing';
import {
  CAPTURE_SIZE, MIN_RECOGNIZABLE_EXTENT,
  captureStrokeWidth, captureWritingRgba, recognizePrepared, strokeExtent,
  type BayaPrediction, type WritingCanvasGeometry,
} from '../../ml/writingRecognition';
import { characterFrame } from '../../ml/characterFrame';
import { previewMethod, segment } from '../wordRecognition/segmentation';

export function quizFrame(strokes: StrokeData, geometry: WritingCanvasGeometry) {
  const { width, height } = geometry;
  const short = Math.min(width, height);
  const extent = strokeExtent(strokes, geometry) * Math.max(width, height) / CAPTURE_SIZE;
  if (extent < short * MIN_RECOGNIZABLE_EXTENT / CAPTURE_SIZE) return null;
  return characterFrame(strokes, geometry);
}

export async function recognizeQuizWriting(
  strokes: StrokeData, geometry: WritingCanvasGeometry, expectedCharacter: string
): Promise<BayaPrediction[] | 'too-small' | 'separate-ink'> {
  const frame = quizFrame(strokes, geometry);
  if (!frame) return 'too-small';
  const image = {
    width: CAPTURE_SIZE, height: CAPTURE_SIZE,
    data: captureWritingRgba(frame.strokes, frame.geometry),
  };
  if (strokes.length > 1) {
    // Check the same bitmap that V4 will see. A detached kudlit can belong
    // to its base. Only flag a clear horizontal gap after mark assignment.
    const { groups } = segment(image, previewMethod);
    const pen = captureStrokeWidth(frame.strokes, frame.geometry);
    const boxes = groups.map(g => g.box).sort((a, b) => a.left - b.left);
    let right = boxes[0]?.right;
    for (const box of boxes.slice(1)) {
      if (box.left - right - 1 > pen) return 'separate-ink';
      right = Math.max(right, box.right);
    }
  }
  return recognizePrepared(preprocessBayaImageWithTransform(image), 3, { expectedCharacter, assessment: true });
}
