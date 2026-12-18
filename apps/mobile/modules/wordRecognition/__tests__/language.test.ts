import { matchedShape } from '../../../test-utils/v4Shape';
import metadata from '../../../public/assets/models/baybayin/labels.json';
import { align, evaluateWord } from '../alignment';
import {
  acceptedSequences,
  indexSpellings,
  registry,
  indexWords,
  lessonWords,
  reconstruct,
  tokenizeBaybayin,
  tokenizeFilipino,
} from '../language';

import { feedback, message } from '../feedback';
import type { Observation } from '../evidence';
function observed(tokens: string[]): Observation {
  const raw = tokens.map((label) => {
    const shape = { ...matchedShape };
    const primary = { label, classIndex: metadata.classes.indexOf(label), probability: 1, shape };
    return { primary, ranked: [primary], shape };
  });
  return {
    tokens,
    raw,
    status: 'recognized',
    method: 'guided',
    sourceCount: tokens.length,
    reasons: [],
    segments: tokens.map((_, i) => ({
      field: i,
      kind: 'character-body',
      members: [],
      strokeIds: [i],
      predictionIndex: i,
    })),
  };
}

test('each model index round trips through its written unit', () => {
  expect(registry.map((t) => t.id)).toEqual(metadata.classes);
  for (const t of registry) expect(tokenizeBaybayin(t.unicode)).toEqual([t.id]);
  expect(tokenizeBaybayin(' ᜐᜎᜋᜆ᜔ ')).toEqual(['sa', 'la', 'ma', 't']);
  expect(tokenizeBaybayin('')).toEqual([]);
  for (const s of ['ᜊᜒᜒ', 'ᜒ', 'ᜀ᜔', 'ᜊ ᜆ', 'ᜊ!', 'ᜊ᜕']) expect(() => tokenizeBaybayin(s)).toThrow();
});
test('curriculum spellings are reachable by the recognized units', () => {
  for (const w of lessonWords) {
    expect(reconstruct(tokenizeFilipino(w.word)).candidates).toContain(w.word);
    expect(reconstruct(w.tokens).readings).toContain(w.word);
  }
  expect(reconstruct(['ba', 'ta']).defaultReading).toBe('bata');
  expect(() => tokenizeFilipino('xyz')).toThrow();
});
test('ambiguity and bounded display preserve raw classes', () => {
  const tokens = ['bo_bu', 'to_tu'];
  const index = indexWords(['boto', 'buto'].map((word) => ({ word, tokens })));
  expect(reconstruct(tokens, index).candidates).toEqual(['boto', 'buto']);
  expect(reconstruct(Array(80).fill('e_i')).readings).toHaveLength(32);
  expect(reconstruct(tokens).tokens).toEqual(tokens);
});
test('exact token scoring ignores dictionary membership and preserves operational failures', () => {
  const score = (tokens: string[]) =>
    evaluateWord(observed(tokens), [
      ['ba', 'ta'],
      ['ba', 'da_ra'],
    ]);
  expect(score(['ba', 'da_ra']).status).toBe('correct');
  expect(score(['ta', 'ba']).status).toBe('needs-practice');
  expect(score(['ba']).alignment?.edits[1].kind).toBe('delete');
  expect(score(['ba', 'na', 'ta']).alignment?.edits[1].kind).toBe('insert');
  expect(score(['ba', 'ka']).alignment?.edits[1].kind).toBe('substitute');
  expect(align([], []).similarity).toBe(100);
  expect(evaluateWord({ ...observed([]), status: 'technical-error' }, [['ba']]).alignment).toBeNull();
});
test('IBON, MATA and unlisted readings keep the original visual evidence', () => {
  expect(reconstruct(['e_i', 'bo_bu', 'n'])).toMatchObject({
    tokens: ['e_i', 'bo_bu', 'n'],
    defaultReading: 'ebon',
    candidates: ['ibon'],
  });
  const mata = reconstruct(['ma', 'ta']);
  expect(mata.candidates).toContain('mata');
  expect(evaluateWord(observed(mata.tokens), [['ba', 'ta']]).status).toBe('needs-practice');
  expect(reconstruct(['ba', 'ba', 'ba'])).toMatchObject({ tokens: ['ba', 'ba', 'ba'], candidates: [] });
});

test('grading requires unique complete ownership, top-one and V4 shape evidence', () => {
  const ids = ['ba', 'ta'];
  const grade = (r: Observation) => evaluateWord(r, [ids]).status;
  expect(grade({ status: 'recognized', tokens: ids } as unknown as Observation)).toBe('uncertain');
  expect(grade({ ...observed(ids), raw: [] })).toBe('uncertain');
  expect(grade({ ...observed(ids), sourceCount: 3 })).toBe('uncertain');
  expect(grade({ ...observed(ids), reasons: ['overlapping-bodies'] })).toBe('uncertain');
  const duplicate = observed(ids);
  duplicate.segments[1].strokeIds = [0];
  expect(grade(duplicate)).toBe('uncertain');
  const failed = observed(ids);
  failed.raw[1].shape!.passed = false;
  expect(grade(failed)).toBe('uncertain');
  const wrong = observed(['ma', 'ta']);
  wrong.raw[0].ranked.push({ ...observed(ids).raw[0].primary, probability: 0 });
  expect(grade(wrong)).toBe('needs-practice');
  expect(grade({ ...wrong, tokens: ids })).toBe('uncertain');
});

test('approved lookup never promotes provisional entries or drops variants', () => {
  expect(acceptedSequences('  IBON ')).toEqual([['e_i', 'bo_bu', 'n']]);
  expect(acceptedSequences('gabi')).toEqual([]);
  expect(
    indexSpellings([
      { word: 'example', tokens: ['ba'] },
      { word: 'EXAMPLE', tokens: ['ta'] },
    ]).get('example')
  ).toEqual([['ba'], ['ta']]);
  expect(registry.find((t) => t.id === 'de_di')?.displayLabel).toBe('DE/DI/RE/RI');
  expect(reconstruct(['ng']).readings).toEqual(['ng']);
  expect(reconstruct(['nga', 'yo_yu', 'n']).candidates).toEqual(['ngayon']);
});

test.each([
  [['ta', 'ba'], 'order'],
  [['ba'], 'missing'],
  [['ba', 'ta', 'ta'], 'extra'],
  [['ma', 'ta'], 'wrong'],
  [['bo_bu', 'ta'], 'modifier'],
] as const)('feedback for %j is targeted only outside hidden quizzes', (ids, reason) => {
  const r = observed([...ids]);
  const grade = evaluateWord(r, [['ba', 'ta']]);
  const response = feedback(r, grade, 'guided');
  expect(response.reason).toBe(reason);
  if (ids.length === 2) expect(response.fields[0]).toBe(reason);
  expect(message(response.reason, 'tl')).not.toEqual(message(response.reason, 'en'));
  expect(feedback(r, grade, 'quiz')).toEqual({ reason: 'retry', fields: {} });
});

test('a forced prediction cannot override isolated ink or a validation gap', () => {
  const r = observed(['b', 'ba', 'wo_wu']);
  r.method = 'refined';
  r.segments[2].isolatedLine = true;
  expect(evaluateWord(r, [r.tokens]).status).toBe('uncertain');
  r.segments[2].reason = 'isolated-ink';
  r.segments[0].reason = 'invalid-mark';
  const grade = evaluateWord(r, [['ba', 'ta']]);
  expect(feedback(r, grade, 'freehand').reason).toBe('extra-marks');
  expect(feedback(r, grade, 'quiz').reason).toBe('retry');
  r.segments[2].isolatedLine = false;
  delete r.segments[2].reason;
  expect(feedback(r, grade, 'freehand').reason).toBe('modifier');
  delete r.segments[0].reason;
  r.segments[0].validatedToken = null;
  expect(evaluateWord(r, [r.tokens]).alignment).toBeNull();
});
