import type { StrokeData } from '../content/writingEngine';
import { preprocessing as config } from './bayaBundle';
import {
  CAPTURE_SIZE,
  MIN_STROKE_WIDTH,
  captureStrokeWidth,
  strokeExtent,
  type WritingCanvasGeometry,
} from './writingRecognition';

// Empty space on a wide phone can shrink the capture enough to hit the pen
// width floor. Reframe only those drawings, preserving every path and mark.
export function characterFrame(strokes: StrokeData, geometry: WritingCanvasGeometry) {
  const { width, height } = geometry;
  const short = Math.min(width, height);
  const extent = (strokeExtent(strokes, geometry) * Math.max(width, height)) / CAPTURE_SIZE;

  if (width === height || captureStrokeWidth(strokes, geometry) > MIN_STROKE_WIDTH)
    return { strokes, geometry };

  const points = strokes.flat();
  const xs = points.map((p) => p.x * width);
  const ys = points.map((p) => p.y * height);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const side = Math.max(short, extent * config.crop_side_multiplier);
  return {
    geometry: { width: side, height: side },
    strokes: strokes.map((line) =>
      line.map((p) => ({
        ...p,
        x: 0.5 + (p.x * width - cx) / side,
        y: 0.5 + (p.y * height - cy) / side,
      }))
    ),
  };
}
