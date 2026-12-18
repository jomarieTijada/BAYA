import type { ShapeAssessment } from '../ml/handwritingShape';

export const matchedShape: ShapeAssessment = {
  passed: true, reason: 'matched', fusion: 1, snn: 1, foregroundSSIM: 1,
  referenceIndex: 0, dx: 0, dy: 0, extra_fraction: 0, missing_fraction: 0, extra_span: 0, missing_span: 0,
};
