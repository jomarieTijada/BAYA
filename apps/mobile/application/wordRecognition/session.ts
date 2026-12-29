import { curriculumService } from '../services/curriculumService';
import { localLearnerService } from '../services/localLearnerService';
import { secureId } from '../secureId';
import { feedback } from './feedback';
import { lessonWords } from './language';
import { canPractice, latestPractice, savePractice } from './practice';
import type { PracticeMode } from './practiceModes';
import { recognizeWord, type FieldCache, type WordInput } from './service';

// opens a practice session
export async function openPractice(signal: AbortSignal) {
  const modules = await curriculumService.getCurriculumModules();
  const learner = await localLearnerService.getActiveLearner();
  signal.throwIfAborted();
  if (!canPractice(modules) || !learner) return null;
  const last = await latestPractice(learner.profile_id);
  signal.throwIfAborted();
  return { owner: learner.profile_id, position: lessonWords.findIndex(entry => entry.word === last?.word), last };
}

// checks a word input and returns the result, grade, and feedback
export async function checkWord(input: WordInput, options: {
  owner: string; word: (typeof lessonWords)[number]; mode: PracticeMode;
  signal: AbortSignal; cache: FieldCache; hintUsed: boolean;
}) {
  const { owner, word, mode, signal, cache, hintUsed } = options;
  const result = await recognizeWord(input, signal, cache);
  signal.throwIfAborted();
  const learner = await localLearnerService.getActiveLearner();
  signal.throwIfAborted();
  if (learner?.profile_id !== owner) return null;
  const partial = result.status === 'uncertain' && !!result.segments?.some(unit => unit.validatedToken);
  if (mode === 'open') return { result, partial, grade: null };
  const grade = await savePractice(owner, secureId(), word, mode, result, undefined, signal, hintUsed);
  signal.throwIfAborted();
  const response = feedback(result, grade, mode);
  const passed: number[] = [];
  if (mode === 'guided' && grade.status !== 'technical-error') {
    for (const unit of result.segments) {
      const i = unit.field;
      if (i === undefined) continue;
      if (unit.validatedToken === word.tokens[i]) passed.push(i);
      else if (!response.fields[i] && grade.status !== 'correct')
        response.fields[i] = unit.validatedToken ? 'wrong' : 'unclear';
    }
  }
  return { result, partial, grade, response, passed };
}
