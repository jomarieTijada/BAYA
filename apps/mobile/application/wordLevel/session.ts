import { order, skills, type Topic } from '../../content/wordLevel';
import {
  alternateExit,
  arrange,
  build,
  close,
  count,
  find,
  guided,
  lesson,
  matches,
  meaning,
  missing,
  model,
  pause,
  read,
  select,
  write,
  type Item,
} from './items';

function check(topic: 'p6' | 's7', alternate: boolean): Item[] {
  const pantig = topic === 'p6';
  const pairs: Item[] = pantig
    ? alternate
      ? [
          find('LAWA', false, ['WA', 'LA', 'SA']),
          find('MATA', true, ['TA', 'MA', 'WA']),
          count('WATAWAT'),
          count('ASO'),
          select('U', ['I', 'A', 'U']),
          select('SO', ['SA', 'BO', 'SO']),
          close('TAS', ['s', 'sa', 'so_su']),
          build('MAN', false, 'na'),
          read('BI', ['BA', 'BI', 'BO']),
          read('LAN', ['LA', 'LAN', 'MAN']),
        ]
      : [
          find('SAPA', true, ['SA', 'MA', 'PA']),
          find('BATA', false, ['TA', 'BA', 'MA']),
          count('MATA'),
          count('HALAMAN'),
          select('I', ['A', 'I', 'U']),
          select('BI', ['BO', 'BA', 'BI']),
          close('LAN', ['na', 'n', 'no_nu']),
          build('TAS', false, 'sa'),
          read('SO', ['MA', 'SA', 'SO']),
          read('BON', ['BO', 'BON', 'BAN']),
        ]
    : alternate
      ? [
          read('SAPA', ['SAPA', 'LAWA', 'MATA']),
          read('IBON', ['IBON', 'ASO', 'ULAN']),
          meaning('ASO', ['ASO', 'MATA', 'BATA']),
          meaning('MATA', ['BATA', 'ASO', 'MATA'], true),
          build('BATA', true),
          build('HALAMAN', true),
          missing('WATAWAT', 1, ['WA', 'TA', 'WAT']),
          missing('KAIBIGAN', 1, ['I', 'BI', 'KA']),
          build('DAHON', false, 'na'),
          build('GATAS', false, 'sa'),
        ]
      : [
          read('BATA', ['BATA', 'MATA', 'TALA']),
          read('GATAS', ['IBON', 'GATAS', 'DAHON']),
          meaning('MATA', ['ASO', 'MATA', 'BATA']),
          meaning('ASO', ['ASO', 'BATA', 'MATA'], true),
          build('LAWA', true),
          build('WATAWAT', true),
          missing('HALAMAN', 1, ['LA', 'MA', 'HA']),
          missing('KAIBIGAN', 3, ['GA', 'GAN', 'MAN']),
          build('ULAN', false, 'na'),
          build('IBON', false, 'na'),
        ];
  return [
    model(pantig ? 'BA' : 'LAWA', [
      'Try one example. Then do ten tasks on your own. Writing is optional and never scored.',
      'Subukan ang halimbawa. Sagutin nang mag-isa ang sampung gawain. Walang puntos at opsyonal ang pagsulat.',
    ]),
    guided(pantig ? read('MA', ['MA', 'BA']) : build('SAPA', true)),
    ...pairs.slice(0, 5),
    pause,
    ...pairs.slice(5),
    write(pantig ? 'BO' : 'ASO'),
    write(pantig ? 'GAN' : 'HALAMAN'),
  ];
}

export type Run = {
  topic: Topic;
  round: number;
  cursor: number;
  results: boolean[];
  completed: boolean;
  retries: number;
  revision: number;
};
export const isCheck = (topic: Topic) => topic === 'p6' || topic === 's7';
export const initial = (topic: Topic): Run => ({
  topic,
  round: 0,
  cursor: 0,
  results: [],
  completed: false,
  retries: 0,
  revision: 0,
});
export const deck = (run: Run) =>
  isCheck(run.topic) ? check(run.topic, run.round % 2 === 1) : lesson[run.topic];
export function current(run: Run) {
  const items = deck(run);
  const alternate = run.cursor === items.length - 1 && run.retries % 2 === 1;
  const base = (alternate && alternateExit[run.topic]) || items[run.cursor];
  if (!base) return null;
  return arrange(
    base,
    (order.indexOf(run.topic) + 1) * 4231 + run.cursor * 311 + run.round * 37 + run.retries
  );
}
export const independent = (item: Item) =>
  item.kind === 'build' || item.kind === 'choose' || item.kind === 'count';
export const assessed = (run: Run, item: Item) => isCheck(run.topic) && independent(item) && !item.guided;
export function summary(run: Run) {
  const score = run.results.filter(Boolean).length;
  const missed = isCheck(run.topic)
    ? skills[run.topic].filter((_, i) => !run.results[i * 2] || !run.results[i * 2 + 1])
    : [];
  const ready = run.results.length === 10 && score >= 8 && run.results.every((hit, i, a) => hit || a[i ^ 1]);
  return { score, missed, ready };
}
export function validRun(run: Run, topic: Topic) {
  if (
    !run ||
    run.topic !== topic ||
    typeof run.completed !== 'boolean' ||
    ![run.round, run.cursor, run.retries, run.revision].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    !Array.isArray(run.results) ||
    !run.results.every((x) => typeof x === 'boolean')
  )
    return false;
  const items = deck(run);
  return (
    run.revision >= run.round * (items.length + 1) + run.cursor + run.retries &&
    run.cursor <= items.length &&
    run.results.length === items.slice(0, run.cursor).filter((i) => assessed(run, i)).length &&
    (!run.completed || run.round > 0 || (isCheck(topic) ? summary(run).ready : run.cursor === items.length))
  );
}
export function unlocked(all: Run[], topic: Topic) {
  const index = order.indexOf(topic);
  return index >= 0 && order.slice(0, index).every((t) => all.some((r) => r.topic === t && r.completed));
}
export type Action = { type: 'next'; values: number[] } | { type: 'repeat' };
export function advance(run: Run, action: Action): Run {
  const item = current(run);
  const revision = run.revision + 1;
  if (action.type === 'repeat') {
    if (item) throw Error('Finish the current round first');
    return { ...initial(run.topic), round: run.round + 1, completed: run.completed, revision };
  }
  if (!item) throw Error('Round finished');
  const { values } = action;
  const valid = values.every((x) => Number.isInteger(x) && x >= 0);
  if (
    !valid ||
    (item.kind === 'count'
      ? values.length !== 1 || values[0] < 1 || values[0] > 8
      : independent(item)
        ? !values.length ||
          (item.kind === 'choose' && values.length !== 1) ||
          new Set(values).size !== values.length ||
          values.some((x) => !item.options[x])
        : values.length !== 0)
  )
    throw Error('Invalid response');
  const correct = matches(item, values);
  if (independent(item) && !assessed(run, item) && !correct)
    return { ...run, retries: run.retries + 1, revision };
  const next = {
    ...run,
    revision,
    retries: 0,
    cursor: run.cursor + 1,
    results: assessed(run, item) ? [...run.results, correct] : run.results,
  };
  if (assessed(run, item) && summary(next).ready) next.completed = true;
  if (!isCheck(run.topic) && independent(item) && !current(next)) next.completed = true;
  return next;
}
