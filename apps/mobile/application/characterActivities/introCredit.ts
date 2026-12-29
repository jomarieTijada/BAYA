import { kudlitIntro, pangkaltasIntro } from '../../content/modifierLessons';

// These explanations used to be part of the exploration itself. Count that
// evidence for prerequisites without creating attempts or reward receipts.
export function withIntroCredit(ids: Iterable<string>) {
  const completed = new Set(ids);
  if (completed.has('topic-kudlit-upper')) completed.add(kudlitIntro.id);
  if (completed.has('topic-kudlit-virama')) completed.add(pangkaltasIntro.id);
  return completed;
}
