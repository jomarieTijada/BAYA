import { inspect, keepMatched } from '../writing';
import { recognizeWord, type WordInput, type WordResult } from '../../wordRecognition/service';

jest.mock('../../wordRecognition/service', () => ({ recognizeWord: jest.fn() }));
const observe = jest.mocked(recognizeWord);
const field = {
  strokes: [
    [
      { x: 0.1, y: 0.2 },
      { x: 0.3, y: 0.7 },
    ],
  ],
  geometry: { width: 320, height: 320 },
};
const input: WordInput = { mode: 'freehand', field };
const uncertain: WordResult = {
  method: 'refined',
  status: 'uncertain',
  sourceCount: 1,
  reasons: ['ambiguous-ownership'],
  segments: [
    {
      kind: 'unresolved',
      members: [],
      predictionIndex: null,
      strokeIds: [0],
      validatedToken: null,
      reason: 'ambiguous-ownership',
    },
  ],
  raw: [],
  tokens: [],
  readings: [],
  defaultReading: '',
  unicode: '',
  candidates: [],
  truncated: false,
  processingTimeMs: 0,
};

it('sends only ink to V6 and never fills an unresolved slot from the prompt', async () => {
  observe.mockResolvedValue(uncertain);
  const signal = new AbortController().signal;
  for (const prompt of ['BON', 'LAN', 'KAIBIGAN'] as const) {
    const result = await inspect(input, prompt, signal);
    expect(result.reason).toBe('unclear');
    expect(result.review.every((unit) => !unit.matched)).toBe(true);
  }
  expect(observe.mock.calls).toEqual([
    [input, signal],
    [input, signal],
    [input, signal],
  ]);
});

it('separates technical errors and ignores results after the notebook is closed', async () => {
  observe.mockResolvedValue({ ...uncertain, status: 'technical-error' });
  const controller = new AbortController();
  const result = await inspect(input, 'LAN', controller.signal);
  expect(result.reason).toBe('technical');
  controller.abort();
  await expect(inspect(input, 'LAN', controller.signal)).rejects.toThrow();
});

it('selective retry retains only matched units, including late strokes', async () => {
  observe.mockResolvedValue(uncertain);
  const result = await inspect(input, 'BON', new AbortController().signal);
  const [stroke] = field.strokes;
  const mark = [{ x: 0.2, y: 0.9 }];
  const end = [{ x: 0.7, y: 0.7 }];
  const review = [
    { ...result.review[0], matched: true, strokeIds: [0, 2] },
    { ...result.review[1], matched: false, strokeIds: [1] },
  ];
  expect(keepMatched([[stroke, end, mark]], false, { ...result, review })).toEqual([[stroke, mark]]);
  expect(keepMatched([[stroke, mark], [end]], true, { ...result, review })).toEqual([[stroke, mark], []]);
});
