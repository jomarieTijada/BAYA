import { isV8 } from '../ml/bayaModelConfig';
import { fusion, type Pair } from '../ml/v8/decision';
import history from '../ml/bayaQuizHistory.json';
import type { ShapeAssessment } from '../ml/handwritingShape';

export const perfectPair: Pair = {
  snn: 1,
  ssim: 1,
  spatial: 1,
  topology: 1,
  curvature: 1,
  local: 1,
  centerline: 1,
  body: 1,
  mark: 1,
  multiscale: 1,
  chamfer: 1,
  distance: 1,
  dx: 0,
  dy: 0,
  extra_fraction: 0,
  missing_fraction: 0,
  extra_span: 0,
  missing_span: 0,
};
export const matchedShape: ShapeAssessment = {
  spatial: 1,
  curvature: 1,
  topologyScore: 1,
  validityProbability: 1,
  passed: true,
  reason: 'matched',
  fusion: 1,
  snn: 1,
  foregroundSSIM: 1,
  referenceIndex: 0,
  dx: 0,
  dy: 0,
  extra_fraction: 0,
  missing_fraction: 0,
  extra_span: 0,
  missing_span: 0,
  ...(isV8
    ? {
        v8: {
          outcome: 'accepted' as const,
          markIssue: null,
          geometry: 0,
          bend: 0,
          pairs: Array.from({ length: 4 }, () => ({ ...perfectPair })),
        },
        fusion: fusion(perfectPair, history.v8Policy),
      }
    : {}),
  topology: [
    {
      referenceIndex: 0,
      failures: [],
      scores: {
        components: 0,
        extraHoles: 0,
        endpoints: 0,
        forks: 0,
        localExtra: 0,
        localMissing: 0,
        interruptedFraction: 0,
      },
    },
  ],
};
