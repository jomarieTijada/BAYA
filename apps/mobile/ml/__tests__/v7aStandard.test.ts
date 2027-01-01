import { matchedShape } from '../../test-utils/v4Shape';
import { validWritingCanvas } from '../../content/writingCanvasValidation';
import { isValidWritingResult, writingClassId } from '../../content/writingMastery';
import { assessRecognition } from '../recognitionReliability';
import { BAYA_CLASS_LABELS, canonicalTarget, expectedAuxiliary } from '../bayaClassLabels';
import { labels, standard } from '../bayaBundle';
import history from '../bayaQuizHistory.json';
import { fusion, validStandard } from '../v7a/score';
import { renderVector } from '../shared/vector';
import { softmax } from '../bayaOutputs';

function evidence(similarity = 0.64, validityProbability = 0.7) {
  const parts = {
    snn: similarity,
    ssim: similarity,
    spatial: similarity,
    topology: similarity,
    curvature: similarity,
  };
  return {
    ...matchedShape,
    validityProbability,
    snn: similarity,
    foregroundSSIM: 2 * similarity - 1,
    spatial: similarity,
    topologyScore: similarity,
    curvature: similarity,
    topology: undefined,
    fusion: fusion(parts, history.v7aPolicy),
  };
}

it('validates the frozen V7A rubric independently of the active build', () => {
  const shape = evidence();
  expect(shape.fusion).toBe(0.64);
  expect(validStandard(shape, history.v7aPolicy)).toBe(true);
  for (const change of [
    { snn: NaN },
    { curvature: undefined },
    { referenceIndex: 4 },
    { spatial: Infinity },
    { topologyScore: 0.9 },
    { fusion: 0.99 },
    { validityProbability: NaN },
    { foregroundSSIM: -1.1 },
  ]) {
    expect(validStandard({ ...shape, ...change }, history.v7aPolicy)).toBe(false);
  }
  expect(() => softmax(new Float32Array([0, NaN]))).toThrow();
});

if (standard) {
  const known = { label: 'a', classIndex: 0, probability: 0.8, calibratedConfidence: 0.01 };
  it.each([-Number.EPSILON, 0, Number.EPSILON])(
    'grades unrounded inclusive boundaries with delta %d',
    (delta) => {
      for (const p of [
        { ...known, probability: 0.8 + delta, shape: evidence() },
        { ...known, shape: evidence(0.64, 0.7 + delta) },
        { ...known, shape: evidence(0.64 + delta) },
      ])
        expect(isValidWritingResult('a', [p])).toBe(delta >= 0);
    },
  );
  it.each(BAYA_CLASS_LABELS)('checks the canonical class and display for %s', (label) => {
    const classIndex = BAYA_CLASS_LABELS.indexOf(label);
    const display = (labels as { display?: string[] }).display![classIndex];
    expect(writingClassId(display)).toBe(classIndex);
    expect(expectedAuxiliary(label).base).toBeTruthy();
    const p = { ...known, classIndex, label, probability: 1, shape: evidence() };
    expect(isValidWritingResult(label, [p])).toBe(true);
    expect(isValidWritingResult(BAYA_CLASS_LABELS[(classIndex + 1) % 59], [p])).toBe(false);
  });
  it('resolves shared readings and rejects No Class even with high confidence', () => {
    expect(['r', 'ra', 're_ri', 'ro_ru'].map(canonicalTarget)).toEqual(['d', 'da_ra', 'de_di', 'do_du']);
    expect(
      assessRecognition([{ label: 'no_class', classIndex: 59, probability: 1, shape: evidence() }]),
    ).toEqual({ status: 'rejected', reason: 'validated-non-baybayin' });
  });
  it('retains stationary marks in an eligible drawing and rejects isolated taps', () => {
    const geometry = { width: 400, height: 200 };
    const line = [
      { x: 0.2, y: 0.5 },
      { x: 0.4, y: 0.5 },
      { x: 0.7, y: 0.55 },
    ];
    const tap = [{ x: 0.5, y: 0.1 }];
    expect(validWritingCanvas([], geometry)).toBe(false);
    expect(validWritingCanvas([tap], geometry)).toBe(false);
    expect(renderVector([line, tap], geometry).physical[1]).toEqual([[200, 20]]);
  });
}
