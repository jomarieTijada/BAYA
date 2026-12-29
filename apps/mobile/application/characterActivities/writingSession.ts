import { REQUIRED_SUCCESSFUL_TRIALS, nextValidCount } from '../../content/writingMastery';
import type { WritingTopic } from '../../content/writingLessonData';
import type { ActivityDraft } from '../resume/checkpoint';

type WritingDraft = Extract<ActivityDraft, { kind: 'writing' }>;

/** A topic has one unfinished draft. Reviewing mastered characters must never replace it. */
export function writingSession(topic: WritingTopic, counts: Record<string, number>, draft?: WritingDraft) {
  const accepted = { ...counts };
  const count = (index: number) => accepted[topic.exercises[index].characterId] ?? 0;
  const mastered = (index: number) => count(index) >= REQUIRED_SUCCESSFUL_TRIALS;
  const firstUnfinished = topic.exercises.findIndex((_, i) => !mastered(i));
  const requested = draft?.index ?? 0;
  const initial = firstUnfinished < 0 ? requested : Math.min(requested, firstUnfinished);
  let unfinished = draft;
  let revision = 0;
  return {
    initial, count, mastered,
    canAdvance: (index: number) => topic.exercises.slice(0, index + 1).every((_, i) => mastered(i)),
    record(index: number, valid: boolean) {
      accepted[topic.exercises[index].characterId] = nextValidCount(count(index), valid);
      return count(index);
    },
    restore: (index: number) => unfinished?.index === index ? unfinished : undefined,
    remember(value: WritingDraft) {
      if (mastered(value.index) && unfinished && !mastered(unfinished.index)) return false;
      unfinished = value;
      return true;
    },
    // A late response stays invalid even after returning to the same character.
    beginCheck() {
      const current = ++revision;
      return () => current === revision;
    },
    invalidate() { revision++; },
  };
}
