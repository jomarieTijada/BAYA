import type { StrokeData } from '../../content/writingEngine';
import {
  CAPTURE_SIZE, MIN_RECOGNIZABLE_EXTENT, strokeExtent, type WritingCanvasGeometry,
} from '../../ml/writingRecognition';

// Compare before reframing. strokeExtent is scaled by the longer canvas side.
export function hasRecognizableExtent(strokes: StrokeData, { width, height }: WritingCanvasGeometry) {
  const minimum = MIN_RECOGNIZABLE_EXTENT * Math.min(width, height) / Math.max(width, height);
  // Subtracting translated coordinates can lose a few ulps at exactly 10%.
  return strokeExtent(strokes, { width, height }) + 4 * Number.EPSILON * CAPTURE_SIZE >= minimum;
}
