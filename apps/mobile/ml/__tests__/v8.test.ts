import { createHash } from 'node:crypto';
import { perfectPair, matchedShape } from '../../test-utils/v4Shape';
import { isValidWritingResult, ocrRejection, writingClassId } from '../../content/writingMastery';
import history from '../bayaQuizHistory.json';
import { v8, labels } from '../bayaBundle';
import { BAYA_CLASS_LABELS, canonicalTarget, expectedAuxiliary } from '../bayaClassLabels';
import { decide, fusion, validV8, type Pair, type Evidence } from '../v8/decision';
import { modifier, modifierGate } from '../v8/modifier';
import { renderVector } from '../shared/vector';
import { normalizedInkTensor } from '../bayaPreprocessing';
import {
  resolveWritingFeedback,
  presentTopPrediction,
} from '../../presentation/components/learner/writing/recognitionPresentation';

const rule = history.v8Policy;
function sample(change: Partial<Pair> = {}): Evidence {
  return {
    markIssue: null,
    geometry: 0,
    bend: 0,
    pairs: Array.from({ length: 4 }, () => ({ ...perfectPair, ...change })),
  };
}
it('requires one complete pair and chooses the first qualifying reference', () => {
  const e = sample({ centerline: 0 });
  e.pairs[0] = { ...perfectPair, curvature: 0 };
  expect(decide(e, rule).outcome).toBe('uncertain drawing');
  e.pairs[1] = { ...perfectPair, local: 0.15, topology: 0.15 };
  e.pairs[2] = perfectPair;
  expect(decide(e, rule)).toEqual({ outcome: 'accepted', index: 1 });
  e.pairs[1].local -= Number.EPSILON;
  expect(decide(e, rule).index).toBe(2);
  e.pairs.pop();
  expect(decide(e, rule).index).toBe(-1);
});
it('keeps modifier, residual consensus, z limits and fusion in frozen order', () => {
  const e = sample({ missing_fraction: 0.55001 });
  e.bend = 9.0001;
  expect(decide({ ...e, markIssue: 'missing modifier' }, rule).outcome).toBe('missing modifier');
  expect(decide(e, rule).outcome).toBe('incomplete drawing');
  e.pairs[2].missing_fraction = 0.55;
  expect(decide(e, rule).outcome).toBe('uncertain drawing');
  e.bend = e.geometry = 9;
  expect(decide(e, rule).outcome).toBe('accepted');
  for (const delta of [-1e-9, 0, 1e-9]) {
    const pair = { ...perfectPair, snn: 0, ssim: (0.72 - 0.7) / 0.14 + delta };
    expect(Math.abs(fusion(pair, rule) - 0.72)).toBeLessThan(1e-8);
    expect(decide(sample(pair), rule).index).toBe(delta < 0 ? -1 : 0);
  }
});
it.each(Object.keys(rule.weights))('fails closed on missing or invalid %s even with another match', (key) => {
  for (const bad of [undefined, NaN, Infinity, -1, 1.1]) {
    const e = sample();
    Object.assign(e.pairs[3], { [key]: bad });
    expect(decide(e, rule).index).toBe(-1);
  }
});
it('rejects wrong, duplicate and missing marks and abstains outside the range', () => {
  const mark = { tag: 'below', count: 1, vector: false, cross: 0, area: 0.1, span: 0.1, dx: 0, dy: 0.4 };
  const profile = { expected: 'below', ranges: { dy: { median: 0, scale: 0.1 } } };
  expect(modifierGate(mark, profile, 4)).toBeNull();
  expect(modifierGate({ ...mark, dy: 0.40001 }, profile, 4)).toBe('uncertain drawing');
  expect(modifierGate({ ...mark, count: 2 }, profile, 4)).toBe('additional modifier');
  expect(modifierGate({ ...mark, tag: 'none' }, profile, 4)).toBe('missing modifier');
  expect(modifierGate(mark, { ...profile, expected: 'virama' }, 4)).toBe('incorrect modifier');
});

if (v8) {
  const selected = v8;
  const mapping = (labels as unknown as { display: string[] }).display;
  it.each(BAYA_CLASS_LABELS)('grades %s with all frozen profiles, never by OCR alone', (label) => {
    const classIndex = writingClassId(label);
    const p = { classIndex, label, probability: 0.8, shape: matchedShape };
    expect(canonicalTarget(mapping[classIndex])).toBe(label);
    for (const alias of mapping[classIndex].split('/')) expect(canonicalTarget(alias)).toBe(label);
    expect(expectedAuxiliary(label).modifier).toBe(selected.modifiers[label].expected);
    expect(Object.keys(selected.structural[label])).toHaveLength(17);
    expect(Object.keys(selected.curvature[label])).toHaveLength(23);
    expect(isValidWritingResult(label, [p])).toBe(true);
    expect(isValidWritingResult(label, [{ ...p, probability: 0.8 - Number.EPSILON }])).toBe(false);
    expect(isValidWritingResult(label, [{ ...p, shape: { ...matchedShape, v8: undefined } }])).toBe(false);
    for (const delta of [-Number.EPSILON, 0, Number.EPSILON])
      expect(
        isValidWritingResult(label, [
          { ...p, probability: 1, shape: { ...matchedShape, validityProbability: 0.35 + delta } },
        ]),
      ).toBe(delta >= 0);
    expect(isValidWritingResult(BAYA_CLASS_LABELS[(classIndex + 1) % 59], [p])).toBe(false);
  });
  it('keeps No Class outside the 59 learning targets and rechecks saved evidence', () => {
    expect(ocrRejection({ label: 'no_class', classIndex: 59, probability: 1 })).toBe('no_class');
    expect(validV8(JSON.parse(JSON.stringify(matchedShape)), rule)).toBe(true);
    expect(validV8({ ...matchedShape, referenceIndex: 1 }, rule)).toBe(false);
    expect(validV8({ ...matchedShape, v8: { ...matchedShape.v8!, bend: NaN } }, rule)).toBe(false);
  });
  it('matches reference_runtime.capture and tensor_for on a tap and a two-stroke cross', () => {
    const hash = (data: Uint8Array | Float32Array) => createHash('sha256').update(data).digest('hex');
    const body = [
      { x: 0.25, y: 0.4 },
      { x: 0.5, y: 0.75 },
      { x: 0.75, y: 0.4 },
    ];
    for (const cross of [false, true]) {
      const lines = cross
        ? [
            [
              { x: 0.68, y: 0.84 },
              { x: 0.82, y: 0.84 },
            ],
            [
              { x: 0.75, y: 0.76 },
              { x: 0.75, y: 0.92 },
            ],
          ]
        : [[{ x: 0.5, y: 0.15 }]];
      for (const scale of [1, 2]) {
        const { ink, framed } = renderVector([body, ...lines], { width: 380 * scale, height: 300 * scale });
        expect(hash(ink)).toBe(
          cross
            ? 'bf4b94ff5e9634ecf9bc139dd3beb56c9f25de9ece01e71f2292403eed46985c'
            : 'e1abdb06b7660f6a679012692ddcf2ec5337297c9a9af6685a0b32d864443634',
        );
        expect(hash(normalizedInkTensor(ink))).toBe(
          cross
            ? '5f77c5a47f5ef9079b2b23dfc85239061bc33add0d87b96e04e417b50f0a6257'
            : '27714389b3ad07ae2cf9fbfa2b9b892f368a537793c654a44d8675bc0d2b566e',
        );
        expect(modifier(ink, framed)).toMatchObject({
          tag: cross ? 'virama' : 'above',
          vector: cross,
          count: 1,
        });
      }
    }
  });
  it('gives a modifier hint without revealing a rejected reading', () => {
    const prediction = presentTopPrediction({ label: 'b', classIndex: 1, probability: 1 });
    const shapeReason = {
      ...matchedShape,
      passed: false,
      v8: { ...matchedShape.v8!, outcome: 'missing modifier' as const },
    };
    expect(
      resolveWritingFeedback(
        { status: 'success', prediction, accepted: false, shapeReason },
        { guided: true, assessment: true, targetClass: 'b' },
      ),
    ).toEqual({ message: 'Check the marks and their positions.' });
  });
}
