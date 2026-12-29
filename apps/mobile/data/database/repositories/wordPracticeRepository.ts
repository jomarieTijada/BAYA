import type { DatabaseConnection } from '../types';

export const wordPracticeRepository = {
  async save(tx: DatabaseConnection, learnerId: string, attemptId: string, evidence: unknown) {
    await tx.runAsync(
      'INSERT INTO word_practice_attempts (learner_id,attempt_id,created_at,evidence) VALUES (?,?,?,?) ON CONFLICT(learner_id,attempt_id) DO NOTHING',
      [learnerId, attemptId, new Date().toISOString(), JSON.stringify(evidence)]
    );
  },
  latest(db: DatabaseConnection, learnerId: string) {
    return db.getFirstAsync<{ evidence: string }>(
      'SELECT evidence FROM word_practice_attempts WHERE learner_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1',
      [learnerId]
    );
  },
};
