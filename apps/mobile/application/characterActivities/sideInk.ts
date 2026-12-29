import type { StrokeData } from '../../content/writingEngine';
import type { RgbaImage } from '../../ml/bayaPreprocessing';
import { isV6 } from '../../ml/bayaModelConfig';
import { CAPTURE_SIZE, captureWritingRgba, rasterPenWidth, type WritingCanvasGeometry } from '../../ml/writingRecognition';
import { previewMethod, segment } from '../wordRecognition/segmentation';
import { crossingMark } from '../wordRecognition/service';

type Span = { left: number; right: number };
function hasGap(boxes: Span[], tolerance: number) {
  let right = boxes[0]?.right;
  for (const box of boxes.slice(1)) {
    if (box.left - right > tolerance) return true;
    right = Math.max(right, box.right);
  }
  return false;
}

// A gap alone cannot distinguish an extra character from a displaced modifier.
// Practice blocks unambiguous body-level ink. Assessments keep the stricter veto.
export function sideInk(image: RgbaImage, pen: number) {
  const boxes = segment(image, previewMethod).groups.map(g => g.box).sort((a, b) => a.left - b.left);
  if (!hasGap(boxes, pen + 1)) return null;
  const size = (b: typeof boxes[number]) => Math.max(b.bottom - b.top, b.right - b.left) + 1;
  const body = boxes.reduce((largest, b) => size(b) > size(largest) ? b : largest);
  const middle = (body.top + body.bottom) / 2;
  // A third detached dot must not cancel a clear body-level separation.
  if (boxes.some(b => Math.max(b.left - body.right, body.left - b.right) - 1 > pen
    && b.top <= middle && b.bottom >= middle)) return 'body';
  const [left, right] = boxes;
  if (boxes.length === 2 && body === left && right.top > middle && size(right) <= size(body) / 2
    && right.left - body.right - 1 <= 3 * pen) return 'lower-right';
  return 'separate';
}

export function separatePracticeBody(strokes: StrokeData, geometry: WritingCanvasGeometry) {
  if (!isV6 || strokes.length < 2) return false;
  // Avoid an extra raster on ordinary overlapping strokes, including late dots.
  const spans = strokes.map(line => {
    const xs = line.map(p => p.x);
    return { left: Math.min(...xs), right: Math.max(...xs) };
  }).sort((a, b) => a.left - b.left);
  if (!hasGap(spans, 0)) return false;
  const image = { width: CAPTURE_SIZE, height: CAPTURE_SIZE, data: captureWritingRgba(strokes, geometry) };
  return sideInk(image, rasterPenWidth(strokes, geometry)) === 'body';
}

// Experimental only. Require both final arms to belong to the lower-right ink,
// with an interior crossing and a distinct body to their left.
export function detachedCross(strokes: StrokeData, geometry: WritingCanvasGeometry) {
  if (!isV6 || strokes.length < 3) return false;
  const body = strokes.slice(0, -2).flat();
  const ys = body.map(p => p.y);
  const middle = (Math.min(...ys) + Math.max(...ys)) / 2;
  const right = Math.max(...body.map(p => p.x));
  const arms = strokes.slice(-2);
  return arms.every(line => line.every(p => p.x > right && p.y > middle))
    && crossingMark(arms, geometry) === true;
}
