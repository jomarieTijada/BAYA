import type { ShapeAssessment } from '../ml/handwritingShape';

export const matchedShape: ShapeAssessment = {
  validityProbability: 1, passed: true, reason: 'matched', fusion: 1, snn: 1, foregroundSSIM: 1,
  referenceIndex: 0, dx: 0, dy: 0, extra_fraction: 0, missing_fraction: 0, extra_span: 0, missing_span: 0,
  topology: [{
    referenceIndex: 0, failures: [],
    scores: { components: 0, extraHoles: 0, endpoints: 0, forks: 0, localExtra: 0, localMissing: 0, interruptedFraction: 0 },
  }],
};
