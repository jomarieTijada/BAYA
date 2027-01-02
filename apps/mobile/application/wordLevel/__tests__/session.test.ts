import { vocabulary, order, type Topic, type WordId } from '../../../content/wordLevel';
import { approvedCurriculum } from '../../../content/approvedCurriculum';
import { getBaybayinTracingGuide } from '../../../content/baybayinTracingGuides';
import { acceptedSequences } from '../../wordRecognition/language';
import { parts, units, matches, promptRecordings } from '../items';
import { advance, assessed, current, initial, summary, unlocked, validRun, type Run } from '../session';
import { extend, capture } from '../writing';

it('only strings together exact recordings for the entire visible word', () => {
  expect(promptRecordings('SAPA').map(clip => clip.label)).toEqual(['Sa', 'Pa']);
  expect(promptRecordings('ASO').map(clip => clip.label)).toEqual(['A', 'So']);
  for (const word of ['KAIBIGAN', 'WATAWAT', 'IBON', 'LAN', 'I', 'U', 'BA · TA']) {
    expect(promptRecordings(word)).toEqual([]);
  }
});

it('uses explicit boundaries from the lesson inventory and keeps Character IDs separate', () => {
  expect(approvedCurriculum.flatMap((m) => m.topics)).toHaveLength(17);
  expect(order).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 's1', 's2', 's3', 's4', 's5', 's6', 's7']);
  for (const word of Object.keys(vocabulary) as WordId[]) {
    expect(
      parts(word)
        .map((p) => p.sound)
        .join('')
    ).toBe(word);
    expect(acceptedSequences(word)).toContainEqual(units(word));
    units(word).forEach((id) => expect(getBaybayinTracingGuide(id)).toBeDefined());
  }
  expect(parts('IBON')).toEqual([
    { sound: 'I', glyphs: ['e_i'] },
    { sound: 'BON', glyphs: ['bo_bu', 'n'] },
  ]);
  expect(parts('KAIBIGAN')).toHaveLength(4);
  expect(units('KAIBIGAN')).toHaveLength(5);
  expect(parts('BAN')).toEqual([{ sound: 'BAN', glyphs: ['ba', 'n'] }]);
  expect(acceptedSequences('BAN')).toEqual([]);
});

function finish(topic: Topic, miss: number[] = [], round = 0) {
  let run: Run = { ...initial(topic), round, revision: round * 100 };
  let item;
  let steps = 0;
  while ((item = current(run))) {
    expect(validRun(run, topic)).toBe(true);
    expect(++steps).toBeLessThan(20);
    let values = item.answer;
    if (item.kind === 'choose' || item.kind === 'build') {
      const options = item.options;
      expect(item.answer.every((id) => !!options[id])).toBe(true);
      expect(matches(item, values)).toBe(true);
    }
    if (assessed(run, item) && miss.includes(run.results.length)) {
      values = item.kind === 'count' ? [1] : [item.answer[0] === 0 ? 1 : 0];
    }
    const next = advance(run, { type: 'next', values });
    if (item.kind === 'write') {
      expect(next.results).toEqual(run.results);
      expect(next.completed).toBe(run.completed);
    }
    run = next;
  }
  expect(validRun(run, topic)).toBe(true);
  return run;
}

it('completes the sequence without requiring any OCR result or scoring ink', () => {
  const all: Run[] = [];
  for (const id of order) {
    expect(unlocked(all, id)).toBe(true);
    const run = finish(id);
    expect(run.completed).toBe(true);
    all.push(run);
    expect(finish(id, [], 1).completed).toBe(true);
  }
  expect(
    unlocked(
      all.filter((r) => r.topic !== 'p6'),
      's1'
    )
  ).toBe(false);
  expect(unlocked(all, 'other' as Topic)).toBe(false);
});

it.each(['p6', 's7'] as const)('checks ten responses with coverage, including the pause in %s', (topic) => {
  const ready = finish(topic, [0, 2]);
  expect(summary(ready)).toMatchObject({ score: 8, ready: true });
  expect(ready.completed).toBe(true);
  const retry = finish(topic, [6, 7]);
  expect(summary(retry)).toMatchObject({ score: 8, ready: false });
  expect(retry.completed).toBe(false);
  expect(finish(topic, [2, 5, 7]).completed).toBe(false);
  const again = advance(retry, { type: 'repeat' });
  expect(again.results).toEqual([]);
  expect(again.round).toBe(1);
  expect(advance(ready, { type: 'repeat' }).completed).toBe(true);
});

it('rejects malformed responses and keeps a teaching miss on its current step', () => {
  const at = { ...initial('p4'), cursor: 4 };
  expect(() => advance(at, { type: 'next', values: [1, 1] })).toThrow();
  const next = advance(at, { type: 'next', values: [0] });
  expect(next).toMatchObject({ cursor: 4, retries: 1, completed: false });
  expect(validRun({ ...next, completed: true }, 'p4')).toBe(false);
  expect(validRun({ ...initial('p6'), results: [true] }, 'p6')).toBe(false);
});

it('preserves paper positions and late marks across extension, including off-screen ink', () => {
  const ink = [
    [
      { x: 0.1, y: 0.3, t: 10 },
      { x: 0.7, y: 0.4, t: 11 },
    ],
    [{ x: 0.12, y: 0.6, t: 12 }],
  ];
  const next = extend(ink, 860, 1200);
  expect(next[1][0].x * 1200).toBeCloseTo(0.12 * 860);
  expect(next[1][0].t).toBe(12);
  const before = capture(false, [ink], [{ width: 860, height: 214 }], [], 1);
  const after = capture(false, [next], [{ width: 1200, height: 214 }], [], 1);
  if (before.mode !== 'freehand' || after.mode !== 'freehand') throw Error('Expected freehand');
  expect(after.field.geometry).toEqual(before.field.geometry);
  expect(after.field.strokes[0][1].x).toBeCloseTo(before.field.strokes[0][1].x);
});
