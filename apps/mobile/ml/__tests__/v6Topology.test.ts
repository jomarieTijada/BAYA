import '../../test-utils/v6Selection';
import { models } from '../../model-bundles/registry.json';
import { describeTopology, topologyEvidence, topologyFailures, topologyLimits, topologyProfile } from '../v6Topology';
import { compareReference, learnerFields } from '../handwritingShape';
import { BAYA_MODEL_CONFIG, isV6 } from '../bayaModelConfig';
import { isValidWritingResult, writingClassId } from '../../content/writingMastery';
import { matchedShape } from '../../test-utils/v4Shape';

function line(gap = 0) {
  const ink = new Uint8Array(160 * 160);
  for (let y = 30; y < 130; y++) {
    if (y < 75 || y >= 75 + gap) ink.fill(255, y * 160 + 75, y * 160 + 83);
  }
  return ink;
}

const pair = { dx: 0, dy: 0, referenceIndex: 1 };

it('keeps the exported profile first and restricts the experiment to V6', () => {
  expect(models['v6-final'].profiles).toEqual(['ocr_validity_snn_ssim_spatial', topologyProfile]);
  for (const [id, bundle] of Object.entries(models)) {
    if (id !== 'v6-final') expect(bundle.profiles).not.toContain(topologyProfile);
  }
});

it('keeps all original spatial limits before evaluating connectivity', () => {
  const fields = learnerFields(line(), false);
  const ref = line(45);
  const results = models['v6-final'].profiles.map(profile =>
    compareReference(fields, Float32Array.of(1), ref, [1], 0, profile));
  expect(results[0].passed).toBe(false);
  expect(results[1]).toEqual(results[0]);
});

it('measures separated regions without changing any input ink', () => {
  const tinyGap = line(2);
  const copy = tinyGap.slice();
  const ref = line();
  expect(topologyEvidence(describeTopology(tinyGap), ref, pair).scores.components).toBe(0);
  expect(tinyGap.every((v, i) => v === copy[i])).toBe(true);
  const broken = line(26);
  expect(topologyEvidence(describeTopology(broken), ref, pair).scores.components).toBe(1);
  expect(topologyEvidence(describeTopology(broken), broken, pair).failures).toEqual([]);
});

it('distinguishes an added enclosure from a loop in the reference', () => {
  const loop = line();
  for (let y = 50; y < 90; y++) {
    loop.fill(255, y * 160 + (y < 58 || y >= 82 ? 75 : 105), y * 160 + 113);
  }
  const description = describeTopology(loop);
  expect(topologyEvidence(description, line(), pair).scores.extraHoles).toBe(1);
  expect(topologyEvidence(description, loop, pair).failures).toEqual([]);
});

it('requires finite evidence and includes each exact limit', () => {
  expect(topologyFailures(topologyLimits)).toEqual([]);
  for (const [k,v] of Object.entries(topologyLimits)) {
    for (const value of [NaN, Infinity, v + 1e-6]) {
      expect(topologyFailures({ ...topologyLimits, [k]: value })).toEqual([k]);
    }
  }
});

if (isV6) {
  it('cannot borrow a different reference or bypass the experimental veto at award time', () => {
    const profile = jest.replaceProperty(BAYA_MODEL_CONFIG, 'profile', topologyProfile);
    try {
      const prediction = { label: 'a', classIndex: writingClassId('a'), probability: 1, shape: { ...matchedShape, topology: undefined } };
      const evidence = topologyEvidence(describeTopology(line()), line(), pair);
      expect(isValidWritingResult('a', [prediction])).toBe(false);
      const ranked = [{ ...prediction, shape: { ...matchedShape, topology: [evidence] } }];
      expect(isValidWritingResult('a', ranked)).toBe(false);
      evidence.referenceIndex = matchedShape.referenceIndex;
      expect(isValidWritingResult('a', ranked)).toBe(true);
      evidence.scores.components = 1;
      expect(isValidWritingResult('a', ranked)).toBe(false);
    } finally {
      profile.restore();
    }
  });
}
