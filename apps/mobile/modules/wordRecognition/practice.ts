import { getReadyDatabase } from '../../database/lifecycle';
import { localLearnerService } from '../../database/services/localLearnerService';
import model from '../../ml/bayaActiveModel.json';
import type { WordResult, WordInput } from './service';
import { evaluateWord } from './alignment';
import { acceptedSequences, lessonWords, orthographyVersion } from './language';

import type { DatabaseConnection } from '../../database/types';

export { canPractice, previewEnabled } from './gates';
type FailedAttempt = Pick<WordResult, 'raw' | 'reasons' | 'processingTimeMs' | 'tokens'> & {
  status: 'technical-error';
};
export async function savePractice(
  learnerId: string,
  attemptId: string,
  entry: (typeof lessonWords)[number],
  mode: WordInput['mode'],
  result: WordResult | FailedAttempt,
  connection?: DatabaseConnection,
  signal?: AbortSignal
) {
  const db = connection ?? (await getReadyDatabase());
  signal?.throwIfAborted();
  const sequences = acceptedSequences(entry.word);
  if (!sequences.some((seq) => seq.join('|') === entry.tokens.join('|')))
    throw Error('Unapproved practice word');
  const assessment =
    result.status === 'technical-error'
      ? { status: 'technical-error' as const, alignment: null }
      : evaluateWord(result, sequences);
  const evidence = {
    questionId: 'word-preview/' + entry.word,
    expected: entry.tokens,
    word: entry.word,
    mode,
    result,
    assessment,
    model: model.modelVersion,
    profile: model.profile,
    bundle: model.cacheKey,
    orthographyVersion,
    lexiconVersion: 'lesson-examples-1',
    segmentationVersion: ('method' in result ? result.method : mode) + (mode === 'guided' ? '-2' : '-4'),
    hintUsed: false,
  };
  if (!db.withTransactionAsync) throw Error('Word practice requires a transaction');
  await db.withTransactionAsync(async (tx) => {
    if ((await localLearnerService.getActiveLearner(tx))?.profile_id !== learnerId)
      throw Error('Learner changed');
    signal?.throwIfAborted();
    await tx.runAsync(
      'INSERT INTO word_practice_attempts (learner_id,attempt_id,created_at,evidence) VALUES (?,?,?,?) ON CONFLICT(learner_id,attempt_id) DO NOTHING',
      [learnerId, attemptId, new Date().toISOString(), JSON.stringify(evidence)]
    );
    signal?.throwIfAborted();
  });
  return assessment;
}
export async function latestPractice(learnerId: string, connection?: DatabaseConnection) {
  const db = connection ?? (await getReadyDatabase());
  const row = await db.getFirstAsync<{ evidence: string }>(
    'SELECT evidence FROM word_practice_attempts WHERE learner_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1',
    [learnerId]
  );
  return row
    ? (JSON.parse(row.evidence) as {
        word: string;
        mode: WordInput['mode'];
        assessment: ReturnType<typeof evaluateWord>;
        result: WordResult;
      })
    : null;
}
