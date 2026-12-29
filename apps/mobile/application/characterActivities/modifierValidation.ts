import { expectedAuxiliary } from '../../ml/bayaClassLabels';
import { isV6 } from '../../ml/bayaModelConfig';
import type { BayaPrediction, WritingCanvasGeometry } from '../../ml/writingRecognition';
import type { StrokeData } from '../../content/writingEngine';
import { crossingMark, inconsistentMark, rasterWord } from '../wordRecognition/service';
import { assignStrokes, previewMethod, segment } from '../wordRecognition/segmentation';

//check the position of the marks and validate the writing
export function validateCharacterMarks(
  ranked: BayaPrediction[], strokes: StrokeData, geometry: WritingCanvasGeometry,
) {
  const top = ranked[0];
  if (!isV6 || !top?.shape?.passed || top.rejection || strokes.length < 2) return ranked;
  const { modifier } = expectedAuxiliary(top.label);
  if (modifier === 'none' || modifier === 'not_applicable') return ranked;
  const image = rasterWord({ strokes, geometry });
  const assigned = assignStrokes(image, segment(image, previewMethod, strokes), strokes);
  const side = modifier === 'virama' ? 'below' : modifier;
  const marks = assigned.groups.flatMap(group => group.parts).filter(p => p.role === side);
  const invalid = inconsistentMark({ parts: marks }, modifier, strokes, image)
    || (modifier === 'virama' && repeatedCross(strokes, geometry))
    || (modifier !== 'virama' && marks.some(mark =>
      crossingMark(mark.strokeIds.map(i => strokes[i]), image) === true));
  if (!invalid) return ranked;
  const rejected: BayaPrediction = { ...top, rejection: 'invalid-handwriting',
    shape: { ...top.shape, passed: false, reason: 'shape' } };
  return [rejected, ...ranked.slice(1)];
}


function repeatedCross(strokes: StrokeData, geometry: WritingCanvasGeometry) {
  if (strokes.length < 5) return false;
  const ys = strokes.flatMap(line => line.map(p => p.y));
  const middle = (Math.min(...ys) + Math.max(...ys)) / 2;
  const arms = strokes.filter(line => line.length > 1 && line.every(p => p.y > middle));
  let rightmostStart = -Infinity, leftmostEnd = Infinity;
  for (const [index, first] of arms.entries()) {
    for (let i = index + 1; i < arms.length; i++) {
      const pair = [first, arms[i]];
      if (!crossingMark(pair, geometry)) continue;
      const xs = pair.flatMap(line => line.map(p => p.x));
      rightmostStart = Math.max(rightmostStart, Math.min(...xs));
      leftmostEnd = Math.min(leftmostEnd, Math.max(...xs));
      if (rightmostStart > leftmostEnd) return true;
    }
  }
  return false;
}
