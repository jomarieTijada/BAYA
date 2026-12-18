import { BAYA_MODEL_CONFIG } from '../../../ml/bayaModelConfig';
import {
  inconsistentMark,
  localCapture,
  recognizeSegmentedImage,
  recapture,
  recognizeWord,
  type Field,
  type FieldCache,
} from '../service';
import { captureWritingRgba, recognizePrepared } from '../../../ml/writingRecognition';
import { writingClassId } from '../../../content/writingMastery';
import { evaluateWord } from '../alignment';
import { wordReport } from '../WordDiagnostics';
import { matchedShape } from '../../../test-utils/v4Shape';

jest.mock('../../../ml/writingRecognition', () => ({
  ...jest.requireActual('../../../ml/writingRecognition'),
  captureWritingRgba: jest.fn(),
  recognizePrepared: jest.fn(),
}));
const field: Field = {
  geometry: { width: 200, height: 200 },
  strokes: [
    [
      { x: 0.1, y: 0.2 },
      { x: 0.5, y: 0.5 },
      { x: 0.9, y: 0.8 },
    ],
  ],
};
function image(extra = false) {
  const data = new Uint8ClampedArray(512 * 512 * 4).fill(255);
  for (const x of extra ? [60, 300] : [60])
    for (let y = 100; y < 250; y++)
      for (let j = x; j < x + 100; j++) data.fill(0, (y * 512 + j) * 4, (y * 512 + j) * 4 + 3);
  return data;
}
beforeEach(() => {
  jest.resetAllMocks();
  (captureWritingRgba as jest.Mock).mockReturnValue(image());
  (recognizePrepared as jest.Mock).mockResolvedValue([
    {
      label: 'ba',
      classIndex: writingClassId('ba'),
      probability: 0.99,
      shape: { passed: true, reason: 'matched', fusion: 1, snn: 1, foregroundSSIM: 1 },
    },
  ]);
});
test.each([.789, .799999])('withholds an unreliable group at %s even with a passing shape', async probability => {
  (recognizePrepared as jest.Mock).mockResolvedValueOnce([
    {label:'ba',classIndex:writingClassId('ba'),probability,shape:matchedShape}
  ]);
  const cache: FieldCache = new Map();
  const run = () => recognizeWord({mode:'guided',fields:[field,field]}, undefined, cache);
  const r = await run();
  expect(r.segments.map(s => s.validatedToken)).toEqual([null,'ba']);
  expect(r.segments[0].reason).toBe('low-confidence');
  expect(r.candidates).toEqual([]);
  expect(r.tokens).toEqual([]);
  expect(evaluateWord(r,[['ba','ba']]).status).toBe('uncertain');
  expect((await run()).tokens).toEqual(['ba','ba']);
  expect(recognizePrepared).toHaveBeenCalledTimes(3);
});
test('blank positions survive and only unchanged fields are reused', async () => {
  const cache: FieldCache = new Map();
  const run = (fields: Field[]) => recognizeWord({ mode: 'guided', fields }, undefined, cache);
  const r = await run([field, { ...field, strokes: [] }, field]);
  expect(r.segments.map((s) => s.predictionIndex)).toEqual([0, null, 1]);
  expect(r.candidates).toEqual([]);
  expect(r.tokens).toEqual([]);
  expect(r.segments.map((s) => s.validatedToken)).toEqual(['ba', null, 'ba']);
  expect(evaluateWord(r, [['ba', 'ba']]).status).toBe('uncertain');
  const filled = await run([field, field, field]);
  expect(evaluateWord(filled, [['ba', 'ba', 'ba']]).status).toBe('correct');
  expect(recognizePrepared).toHaveBeenCalledTimes(3);
  await run([field, { ...field, geometry: { width: 300, height: 200 } }, field]);
  expect(recognizePrepared).toHaveBeenCalledTimes(4);
  expect((recognizePrepared as jest.Mock).mock.calls.every((args) => args.length === 1)).toBe(true);
});
test('multiple bodies, interrupted and over-budget fields cannot pass', async () => {
  (captureWritingRgba as jest.Mock).mockReturnValueOnce(image(true));
  const r = await recognizeWord({
    mode: 'guided',
    fields: [field, { ...field, fault: 'interrupted' }, { ...field, fault: 'overflow' }, field],
  });
  expect(r.segments.map((s) => s.reason)).toEqual(['extra', 'interrupted', 'overflow', undefined]);
  expect(r.status).toBe('uncertain');
});
test('model failure preserves later field indices and blocks grading', async () => {
  (recognizePrepared as jest.Mock).mockRejectedValueOnce(Error('missing reference'));
  const r = await recognizeWord({ mode: 'guided', fields: [field, field] });
  expect(r.status).toBe('technical-error');
  expect(r.segments.map((s) => s.predictionIndex)).toEqual([null, 0]);
  expect(r.unicode).toBe('');
});
test('cancelled work is never cached', async () => {
  const c = new AbortController(),
    cache: FieldCache = new Map();
  const pending = recognizeWord({ mode: 'guided', fields: [field] }, c.signal, cache);
  c.abort();
  await expect(pending).rejects.toBeDefined();
  expect(cache.size).toBe(0);
});

test('isotropic recapture retains stationary points, proportions and only the owned strokes', () => {
  const dot = { x: 0.2, y: 0.1 };
  const strokes = [
    [
      { x: 0.1, y: 0.3 },
      { x: 0.2, y: 0.5 },
    ],
    [{ x: 0.8, y: 0.3 }],
    [dot, dot],
  ];
  recapture({ width: 200, height: 100, data: new Uint8Array(0) }, strokes, {
    box: { left: 18, top: 8, right: 42, bottom: 52 },
    strokeIds: [0, 2],
  });
  const [local, geometry] = (captureWritingRgba as jest.Mock).mock.calls[0];
  expect(geometry).toEqual({ width: 200, height: 100 });
  expect(local).toEqual([strokes[0], strokes[2]]);
  expect(local[0][1].x - local[0][0].x).toBeCloseTo(20 / 200);
  expect(local).toHaveLength(2);
  expect(local[1][0]).toEqual(local[1][1]);
  expect(local[0][1].x - local[0][0].x).toBeCloseTo((local[0][1].y - local[0][0].y) / 2);
});
test('malformed predictions fail closed and invalid inputs never call the model', async () => {
  (recognizePrepared as jest.Mock).mockResolvedValueOnce([]);
  const r = await recognizeWord({
    mode: 'guided',
    fields: [field, { ...field, strokes: [] }, { ...field, strokes: [Array(4001).fill({ x: 0, y: 0 })] }],
  });
  expect(r.status).toBe('technical-error');
  expect(r.segments.map((s) => s.reason)).toEqual(['technical-error', 'blank', 'overflow']);
  expect(recognizePrepared).toHaveBeenCalledTimes(1);
});

test('blank raster and invalid dimensions stay ungraded', async () => {
  const blank = await recognizeSegmentedImage({ width: 32, height: 32, data: new Uint8ClampedArray(4096) });
  expect(blank.status).toBe('uncertain');
  expect(blank.reasons).toContain('empty');
  const invalid = await recognizeSegmentedImage({ width: 0, height: 0, data: new Uint8ClampedArray(0) });
  expect(invalid.status).toBe('technical-error');
  expect(recognizePrepared).not.toHaveBeenCalled();
});

test('diagnostics preserve rejected modifiers, stroke ownership and replay timing without changing grading', async () => {
  const shape = { ...matchedShape, passed: false, reason: 'extra-ink', extraBranch: true };
  (recognizePrepared as jest.Mock).mockResolvedValueOnce([
    { label: 'be_bi', classIndex: writingClassId('be_bi'), probability: 0.98, shape },
  ]);
  const input = {
    mode: 'guided' as const,
    fields: [
      { ...field, strokes: [] },
      {
        ...field,
        strokes: [
          field.strokes[0].map((p, i) => ({ ...p, t: 1700000000000 + 10 * i })),
          [{ x: 0.4, y: 0.1, t: 1700000000080 }],
        ],
      },
    ],
  };
  const result = await recognizeWord(input);
  const assessment = evaluateWord(result, [['ba', 'ta']]);
  const before = JSON.stringify(result);
  const report = wordReport({
    input,
    result,
    assessment,
    prompt: 'bata',
    viewport: { width: 320, height: 568 },
  });
  expect(report.assessment?.status).toBe('uncertain');
  expect(report.candidates).toEqual([]);
  expect(report.rawTokens).toEqual([null, 'be_bi']);
  expect(report.validatedTokens).toEqual([null, null]);
  expect(report.reliableTokens).toEqual([]);
  expect(report.segments[1].topK[0].label).toBe('be_bi');
  expect(report.segments[0]).toMatchObject({ reason: 'blank', token: null, shape: null });
  expect(report.segments[1]).toMatchObject({
    strokeIds: [0, 1],
    token: 'be_bi',
    modifier: 'above',
    shape,
    reason: 'extra-ink',
  });
  expect(report.input.fields?.[1].strokes[1][0].t).toBe(80);
  expect(JSON.stringify(report)).not.toContain('1700000000000');
  expect(JSON.stringify(result)).toBe(before);
  expect(input.fields[1].strokes[1][0].t).toBe(1700000000080);
});

test('only owned strokes affect the local frame on a fractional wide canvas', () => {
  const image = { width: 801, height: 201, data: new Uint8Array(0) };
  const geometry = { width: 800.5, height: 200.25 };
  const body = [
    { x: 0.2, y: 0.2, t: 1 },
    { x: 0.25, y: 0.5, t: 2 },
  ];
  const dot = [{ x: 0.22, y: 0.1, t: 5 }];
  const frame = localCapture(image, [body, dot], { strokeIds: [0, 1] }, geometry);
  expect(frame.geometry).toEqual({ width: 200.25, height: 200.25 });
  expect(frame.strokes[0][1].x - frame.strokes[0][0].x).toBeCloseTo((0.05 * 800.5) / 200.25);
  expect(frame.strokes[1][0].t).toBe(5);
  const neighbour = [
    { x: 0.6, y: 0 },
    { x: 1, y: 1 },
  ];
  expect(localCapture(image, [body, neighbour, dot], { strokeIds: [0, 2] }, geometry)).toEqual(frame);
});

test('ownership alone cannot validate a duplicate dot, misplaced mark or unfinished cross', () => {
  const arm = [
    { x: 0.35, y: 0.8 },
    { x: 0.65, y: 0.8 },
  ];
  const stem = [
    { x: 0.5, y: 0.78 },
    { x: 0.5, y: 0.88 },
  ];
  const part = { component: 2, role: 'below' as const, strokeIds: [0, 1] };
  const s = {
    kind: 'character-body',
    strokeIds: [0, 1, 2],
    members: [1, 2],
    predictionIndex: 0,
    parts: [part],
  };
  const check = (modifier: string, paths: Field['strokes'], parts = s.parts) =>
    inconsistentMark({ ...s, parts }, modifier, paths, field.geometry);
  expect(check('virama', [arm, stem])).toBe(false);
  expect(check('virama', [arm, [{ x: 0.5, y: 0.8 }, stem[1]]])).toBe(true);
  const dot = [{ x: 0.5, y: 0.8 }];
  const single = { ...part, strokeIds: [0] };
  expect(check('virama', [dot], [single])).toBe(true);
  expect(check('below', [dot], [single])).toBe(false);
  expect(check('above', [dot], [single])).toBe(true);
  expect(check('none', [dot], [single])).toBe(true);
  expect(check('below', [dot, dot], [single, { ...single, component: 3, strokeIds: [1] }])).toBe(true);
});

if (BAYA_MODEL_CONFIG.id === 'v5-hybrid') {
  test('a No Class gap has no similarity, lookup or credit and only this box needs inference again', async () => {
    const run = (cache: FieldCache) => recognizeWord({mode:'guided',fields:[field,field]},undefined,cache);
    const cache: FieldCache = new Map();
    (recognizePrepared as jest.Mock).mockResolvedValueOnce([{label:'no_class',classIndex:63,probability:1,rejection:'no_class'}]);
    const result = await run(cache);
    expect(result.raw[0].shape).toBeNull();
    expect(result.segments[0].reason).toBe('no-class');
    expect(result.segments.map(s=>s.validatedToken)).toEqual([null,'ba']);
    expect(result.tokens).toEqual([]);
    expect(result.candidates).toEqual([]);
    expect(result.unicode).toBe('');
    expect(evaluateWord(result,[['ba']]).status).toBe('uncertain');
    expect((await run(cache)).tokens).toEqual(['ba','ba']);
    expect(recognizePrepared).toHaveBeenCalledTimes(3);
    cache.get(1)!.key='previous-bundle';
    await run(cache);
    expect(recognizePrepared).toHaveBeenCalledTimes(4);
  });
}
