import '../../../test-utils/v6Selection';
import { writingClassId } from '../../../content/writingMastery';
import { BAYA_CLASS_LABELS, expectedAuxiliary } from '../../../ml/bayaClassLabels';
import { captureWritingRgba, recognizePrepared, recognizeWriting } from '../../../ml/writingRecognition';
import { matchedShape } from '../../../test-utils/v4Shape';
import { rasterWord } from '../../wordRecognition/service';
import { quizFrame, recognizeQuizWriting } from '../quizWriting';
import { assessPracticeWriting, assessQuizWriting, practiceInputIssue } from '../writingAssessment';

jest.mock('../../../ml/writingRecognition', () => ({
  ...jest.requireActual('../../../ml/writingRecognition'),
  recognizePrepared: jest.fn(), recognizeWriting: jest.fn(), captureWritingRgba: jest.fn(),
}));
jest.mock('../../wordRecognition/service', () => ({
  ...jest.requireActual('../../wordRecognition/service'), rasterWord: jest.fn(),
}));

const geometry = { width: 512, height: 512 };
const body = [{ x: .1, y: .2 }, { x: .6, y: .35 }, { x: .3, y: .7 }];
const cross = [
  [{ x: .7, y: .69 }, { x: .8, y: .69 }],
  [{ x: .75, y: .64 }, { x: .75, y: .74 }],
];
const virama = BAYA_CLASS_LABELS.find(label => expectedAuxiliary(label).modifier === 'virama')!;
function prediction(label: string, probability = .99) {
  return { label, probability, classIndex: writingClassId(label), shape: matchedShape };
}
function capture(otherTop: number, extra: number[][] = []) {
  const data = new Uint8ClampedArray(512 * 512 * 4).fill(255);
  for (const [x, y, size] of [[190, 190, 95], [296, otherTop, 24], ...extra]) {
    for (let row = y; row < y + size; row++)
      for (let col = x; col < x + size; col++) {
        const offset = (row * 512 + col) * 4;
        data.fill(0, offset, offset + 3);
      }
  }
  jest.mocked(captureWritingRgba).mockReturnValue(data);
  jest.mocked(rasterWord).mockReturnValue({ ...geometry, data });
}
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(recognizeWriting).mockResolvedValue([prediction('ba')]);
  jest.mocked(recognizePrepared).mockResolvedValue([prediction('ba')]);
});

it.each([[400, 200], [200, 400], [200, 200], [412.5, 211.25]])(
  'uses the shorter side at %d by %d, including a translated 10%% boundary', (width, height) => {
    const size = { width, height };
    for (const extent of [.099, .1, .15]) {
      const strokes = [[0, .5, 1].map(t => ({
        x: .67 + (width <= height ? extent * t : 0),
        y: .3 + (width > height ? extent * t : 0),
      }))];
      expect(practiceInputIssue(strokes, size)).toBe(extent < .1 ? 'too-small' : null);
      expect(Boolean(quizFrame(strokes, size))).toBe(extent >= .1);
    }
  }
);
it.each([
  [[{ x: .1, y: .1 }, { x: .14, y: .1 }, { x: .19, y: .1 }]],
  [[{ x: .1, y: .1 }, { x: .8, y: .8 }]],
  [[{ x: .1, y: .1 }, { x: .1, y: .5 }, { x: 1.01, y: .8 }]],
  [[{ x: .1, y: .1 }, { x: .1, y: .1 }, { x: .1, y: .1 }]],
].map(strokes => ({ strokes })))('cannot infer or award for unusable input %#', async ({ strokes }) => {
  expect((await assessPracticeWriting(strokes, geometry, 'ba')).attempt).toBeNull();
  expect(await recognizeQuizWriting(strokes, geometry, 'ba')).toBe('too-small');
  expect(recognizeWriting).not.toHaveBeenCalled();
  expect(captureWritingRgba).not.toHaveBeenCalled();
});
it('retains the independent travel guard at the landscape extent boundary', async () => {
  const size = { width: 844, height: 390 };
  const strokes = [[0, .5, 1].map(t => ({ x: .2 + t * 39 / 844, y: .3 }))];
  expect(quizFrame(strokes, size)).not.toBeNull();
  expect(practiceInputIssue(strokes, size)).toBe('too-small');
  expect(await recognizeQuizWriting(strokes, size, 'ba')).toBe('too-small');
  expect(recognizePrepared).not.toHaveBeenCalled();
});
it.each([.799999, .8])('keeps raw OCR and mastery aligned at %f', async probability => {
  const ranked = [prediction('ba', probability)];
  jest.mocked(recognizeWriting).mockResolvedValue(ranked);
  const practice = await assessPracticeWriting([body], geometry, 'ba');
  expect(practice.attempt?.result).toBe(probability >= .8 ? 'valid' : 'invalid');
  expect(Boolean(assessQuizWriting(ranked, 'ba').answer)).toBe(probability >= .8);
});
it('withholds practice and quiz awards for a clearly separate side stroke', async () => {
  capture(226);
  const strokes = [body, [{ x: .73, y: .39 }, { x: .75, y: .53 }]];
  const practice = await assessPracticeWriting(strokes, geometry, 'ba');
  expect(practice.attempt).toBeNull();
  expect(practice.decision.status).toBe('separate-ink');
  expect(await recognizeQuizWriting(strokes, geometry, 'ba')).toBe('separate-ink');
});
it('still blocks the separate side stroke after a third disconnected dot', async () => {
  capture(226, [[140, 150, 7]]);
  const strokes = [body, [{ x: .73, y: .39 }, { x: .75, y: .53 }], [{ x: .01, y: .08 }]];
  const result = await assessPracticeWriting(strokes, geometry, 'ba');
  expect(result.decision.status).toBe('separate-ink');
  expect(result.attempt).toBeNull();
  expect(recognizeWriting).not.toHaveBeenCalled();
});
it('leaves off-midline groups for validation and limits experimental deferral to two groups', async () => {
  capture(273, [[140, 150, 7]]);
  const strokes = [body, [{ x: .01, y: .08 }], ...cross];
  await assessPracticeWriting(strokes, geometry, virama);
  expect(recognizeWriting).toHaveBeenCalledTimes(1);
  expect(await recognizeQuizWriting(strokes, geometry, virama, 'detached-cross-v1')).toBe('separate-ink');
  expect(recognizePrepared).not.toHaveBeenCalled();
});
it.each([false, true])('keeps a repeated endpoint on a T from becoming an interior crossing, reversed %s', async reverse => {
  capture(273);
  const tip = {x:.75, y:.69};
  const stem = [cross[1][0], tip, {...tip}, {...tip}];
  const strokes = [body, cross[0], reverse ? stem.reverse() : stem];
  jest.mocked(recognizePrepared).mockResolvedValue([prediction(virama)]);
  expect(await recognizeQuizWriting(strokes, geometry, virama, 'detached-cross-v1')).toBe('separate-ink');
  expect(recognizePrepared).not.toHaveBeenCalled();
});
it('defers only a plausible detached cross in the opt-in evaluation', async () => {
  capture(273);
  const strokes = [body, ...cross];
  const ranked = [prediction(virama)];
  jest.mocked(recognizePrepared).mockResolvedValue(ranked);
  expect(await recognizeQuizWriting(strokes, geometry, virama)).toBe('separate-ink');
  expect(recognizePrepared).not.toHaveBeenCalled();
  const run = () => recognizeQuizWriting(strokes, geometry, virama, 'detached-cross-v1');
  expect(await run()).toEqual(ranked);
  for (const candidate of [prediction('ba'), prediction(virama, .79),
    { ...prediction(virama), shape: { ...matchedShape, passed: false } },
    { ...prediction(virama), shape: { ...matchedShape, validityProbability: 0 } }]) {
    jest.mocked(recognizePrepared).mockResolvedValueOnce([candidate]);
    expect(await run()).toBe('separate-ink');
  }
  jest.clearAllMocks();
  for (const other of [[body, cross[0]], [body, cross[0], cross[0]],
    [body, ...cross.map(line => line.map(p => ({ ...p, y: p.y - .3 }))) ]]) {
    expect(await recognizeQuizWriting(other, geometry, virama, 'detached-cross-v1')).toBe('separate-ink');
  }
  expect(recognizePrepared).not.toHaveBeenCalled();
});
