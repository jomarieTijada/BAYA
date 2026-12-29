import type { DatabaseConnection } from '../types';

export type Attempt = {
  attempt_id:string; activity_id:string; result_status:string; recognized_result:string|null;
  confidence_value:number|null; feedback_code:string|null; attempted_at:string;
};
const columns = 'attempt_id,activity_id,result_status,recognized_result,confidence_value,feedback_code,attempted_at';

export const attemptBackupRepository = {
  profile(db: DatabaseConnection, local: string) {
    return db.getFirstAsync<{ display_name: string; updated_at: string }>(
      'SELECT display_name,updated_at FROM profiles WHERE profile_id=?', [local]);
  },

  async updateName(tx: DatabaseConnection, local: string, name: string, previous: { display_name: string; updated_at: string }) {
    await tx.runAsync('UPDATE profiles SET display_name=? WHERE profile_id=? AND display_name=? AND updated_at=?',
      [name, local, previous.display_name, previous.updated_at]);
  },
  // guard against overlapping backup runs
  pending(db: DatabaseConnection, local: string, prefix: string) {
    return db.getAllAsync<Attempt>(`SELECT ${columns} FROM activity_attempts a WHERE learner_profile_id=?
      AND NOT EXISTS(SELECT 1 FROM local_app_state WHERE state_key=? || a.attempt_id) ORDER BY attempt_id LIMIT 100`,[local,prefix]);
  },

  async restore(tx: DatabaseConnection, local: string, row: Attempt) {
    await tx.runAsync(`INSERT INTO activity_attempts(learner_profile_id,${columns})
      VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(attempt_id) DO NOTHING`,[local,row.attempt_id,row.activity_id,row.result_status,
      row.recognized_result,row.confidence_value,row.feedback_code,row.attempted_at]);
    const existing = await tx.getFirstAsync<{learner_profile_id:string}>('SELECT learner_profile_id FROM activity_attempts WHERE attempt_id=?',[row.attempt_id]);
    return existing?.learner_profile_id;
  },
};
