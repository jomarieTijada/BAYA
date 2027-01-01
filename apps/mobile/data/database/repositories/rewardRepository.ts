import type { DatabaseConnection } from '../types';
import { assessmentPrefix } from './appStateRepository';

type Kind = 'topic'|'module'|'matching'|'writing'|'checkpoint'|'achievement'|'hint';
export type LedgerRow = {assistance?:string;id:number;kind:Kind;source_id:string;amount:number;policy_version:number;created_at:string;attempt_id:string|null;checkpoint_id:string|null};

export const rewardRepository = {
  ledger(db: DatabaseConnection, learner: string) {
    return db.getAllAsync<LedgerRow>(
      'SELECT t.*, h.level AS assistance FROM learner_star_transactions t LEFT JOIN learner_hint_usage h ON h.transaction_id=t.id WHERE t.learner_id=? ORDER BY t.id DESC',
      [learner]);
  },

  async rememberBest(db: DatabaseConnection, learner: string, activity: string, percentage: number) {
    await db.runAsync(`INSERT INTO learner_best_performance(learner_id,activity_id,percentage) VALUES(?,?,?)
      ON CONFLICT(learner_id,activity_id) DO UPDATE SET percentage=excluded.percentage WHERE excluded.percentage>percentage`,
      [learner, activity, percentage]);
  },

  async credit(db: DatabaseConnection, receipt: {
    learner: string; kind: 'topic' | 'checkpoint'; source: string; amount: number;
    attempt?: string; activity: string; version: number;
  }) {
    await db.runAsync(`INSERT INTO learner_star_transactions(learner_id,kind,source_id,amount,attempt_id,checkpoint_id,policy_version)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(learner_id,kind,source_id) DO NOTHING`,
      [receipt.learner, receipt.kind, receipt.source, receipt.amount, receipt.attempt ?? null, receipt.activity, receipt.version]);
  },

  writingHistory(db: DatabaseConnection, learner: string, topicId: string) {
    return db.getAllAsync<{character_id:string;result_status:string}>(`SELECT w.character_id,a.result_status
      FROM activity_attempts a JOIN writing_attempts w USING(attempt_id)
      WHERE a.learner_profile_id=? AND a.activity_id=? AND w.scoring_method IN ('baya_model_v1','baya_v4','baya_v5','baya_v6','baya_v7a','baya_v8')
      AND a.result_status IN ('valid','invalid') ORDER BY a.attempted_at,a.attempt_id`,[learner,topicId]);
  },

  assessmentsByUpdate(db: DatabaseConnection, learner: string) {
    return db.getAllAsync<{ state_value: string }>(
      `SELECT state_value FROM local_app_state WHERE state_key LIKE ? ORDER BY CASE WHEN json_valid(state_value) THEN json_extract(state_value, '$.updatedAt') END`,
      [assessmentPrefix(learner) + '%']);
  },

  hint(db: DatabaseConnection, learner: string, attempt: string, question: string) {
    return db.getFirstAsync<{ payload: string }>(
      'SELECT payload FROM learner_hint_usage WHERE learner_id=? AND attempt_id=? AND question_id=?', [learner, attempt, question]);
  },
  
  async chargeHint(tx: DatabaseConnection, receipt: {
    learner: string; attempt: string; question: string; checkpoint: string;
    amount: number; version: number; level: string; payload: string;
  }) {
    const { learner, attempt, question, checkpoint, amount, version, level, payload } = receipt;
    const debit = await tx.runAsync(
      "INSERT INTO learner_star_transactions(learner_id,kind,source_id,amount,attempt_id,checkpoint_id,policy_version) VALUES(?,'hint',?,?,?,?,?)",
      [learner, attempt + ':' + question, amount, attempt, checkpoint, version]);
    await tx.runAsync(
      'INSERT INTO learner_hint_usage(transaction_id,learner_id,attempt_id,question_id,level,payload) VALUES(?,?,?,?,?,?)',
      [debit.lastInsertRowId, learner, attempt, question, level, payload]);
  },
};
