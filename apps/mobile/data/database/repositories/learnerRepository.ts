import type { DatabaseConnection, Profile } from '../types';
import { appState } from './appStateRepository';

async function newId(db: DatabaseConnection): Promise<string> {
  const row = await appState.randomId(db);
  if (!row?.id) throw new Error('Unable to create a local identifier.');
  const hex = row.id;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`;
}

export const learnerRepository = {
  byAuthUser(db: DatabaseConnection, userId: string) {
    return db.getFirstAsync<{ profile_id: string }>("SELECT profile_id FROM profiles WHERE auth_user_id=? AND role='learner' LIMIT 1", [userId]);
  },
  async restoreCompletion(tx: DatabaseConnection, id: string, row: { attempt_id: string; attempted_at: string; topic: string }) {
    await tx.runAsync(`INSERT INTO activity_attempts(attempt_id,learner_profile_id,activity_id,result_status,attempted_at)
          SELECT ?,?,activity_id,'completed',? FROM activities WHERE activity_id=? AND NOT EXISTS(SELECT 1 FROM activity_attempts WHERE learner_profile_id=? AND activity_id=? AND result_status='completed')
          ON CONFLICT(attempt_id) DO NOTHING`,[row.attempt_id,id,row.attempted_at,row.topic,id,row.topic]);
  },
  active(db: DatabaseConnection, key: string) {
    return db.getFirstAsync<Profile>(
      `SELECT p.profile_id, p.auth_user_id, p.display_name, p.role, p.created_at, p.updated_at
       FROM profiles p JOIN local_app_state s ON s.state_value = p.profile_id
       WHERE s.state_key = ? AND p.role = 'learner';`, [key]);
  },
  async stage(tx: DatabaseConnection, id: string, userId: string, displayName: string, now: string) {
    await tx.runAsync(`INSERT INTO profiles(profile_id,auth_user_id,display_name,role,created_at,updated_at)
      VALUES(?,?,?,'learner',?,?) ON CONFLICT(profile_id) DO UPDATE SET auth_user_id=excluded.auth_user_id
      WHERE profiles.role='learner'`, [id,userId,displayName,now,now]);
    const owner = await tx.getFirstAsync<{role:string}>('SELECT role FROM profiles WHERE profile_id=?',[id]);
    return owner?.role;
  },
  async initializeSpending(tx: DatabaseConnection, id: string) {
    await tx.runAsync('INSERT OR IGNORE INTO local_app_state VALUES(?,?)', ['backup.spendAllowed.' + id, '0']);
  },
  linked(tx: DatabaseConnection, id: string, userId: string) {
    return tx.getFirstAsync('SELECT 1 FROM profiles WHERE profile_id=? AND auth_user_id=? AND role=?', [id, userId, 'learner']);
  },
  async bind(tx: DatabaseConnection, id: string, userId: string) {
    await tx.runAsync('UPDATE profiles SET auth_user_id = ? WHERE profile_id = ?;', [userId, id]);
  },
  async rename(tx: DatabaseConnection, id: string, displayName: string, now: string) {
    await tx.runAsync('UPDATE profiles SET display_name = ?, updated_at = ? WHERE profile_id = ?;', [displayName, now, id]);
  },
  async create(tx: DatabaseConnection, id: string, displayName: string, now: string) {
    await tx.runAsync(`INSERT INTO profiles (profile_id, auth_user_id, display_name, role, created_at, updated_at)
      VALUES (?, NULL, ?, 'learner', ?, ?);`, [id, displayName, now, now]);
  },
  async saveWriting(tx: DatabaseConnection, learnerId: string, topicId: string, evidence: {
    result: string; recognized: string; confidence: number; feedback: string; attemptedAt: string;
    character: string; strokes: string; method: string;
  }) {
    const id = await newId(tx);
    await tx.runAsync(
      `INSERT INTO activity_attempts (attempt_id, learner_profile_id, activity_id, result_status, recognized_result, confidence_value, feedback_code, attempted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [id, learnerId, topicId, evidence.result, evidence.recognized, evidence.confidence, evidence.feedback, evidence.attemptedAt]);
    await tx.runAsync(
      `INSERT INTO writing_attempts (attempt_id, character_id, stroke_json, image_data, scoring_method)
       VALUES (?, ?, ?, NULL, ?);`,
      [id, evidence.character, evidence.strokes, evidence.method]);
  },
  completed(db: DatabaseConnection, learnerId: string) {
    return db.getAllAsync<{ activity_id: string }>(
      "SELECT DISTINCT activity_id FROM activity_attempts WHERE learner_profile_id = ? AND result_status = 'completed';", [learnerId]);
  },
  firstCompletions(db: DatabaseConnection, learnerId: string) {
    return db.getAllAsync<{ activity_id: string; completed_at: string }>(
      `SELECT activity_id, MIN(attempted_at) AS completed_at FROM activity_attempts
       WHERE learner_profile_id = ? AND result_status = 'completed' GROUP BY activity_id;`, [learnerId]);
  },
  completedBetween(db: DatabaseConnection, learnerId: string, start: string, end: string) {
    return db.getAllAsync<{ activity_id: string }>(
      `SELECT activity_id FROM activity_attempts
       WHERE learner_profile_id = ? AND result_status = 'completed'
       GROUP BY activity_id HAVING MIN(attempted_at) >= ? AND MIN(attempted_at) < ?;`, [learnerId, start, end]);
  },
  acceptedWriting(db: DatabaseConnection, profileId: string, topicId: string, startedAt: string) {
    return db.getAllAsync<{ character_id: string; recognized_result: string; confidence_value: number; stroke_json: string | null }>(
      `SELECT w.character_id, a.recognized_result, a.confidence_value,
         CASE WHEN ROW_NUMBER() OVER (PARTITION BY w.character_id, a.recognized_result ORDER BY a.attempted_at DESC, a.rowid DESC) = 1
           THEN w.stroke_json END AS stroke_json
       FROM writing_attempts w JOIN activity_attempts a ON a.attempt_id = w.attempt_id
       WHERE a.learner_profile_id = ? AND a.activity_id = ? AND a.result_status = 'valid' AND a.attempted_at >= ? ORDER BY a.attempted_at, a.rowid;`, [profileId, topicId, startedAt]);
  },
  async complete(tx: DatabaseConnection, learnerId: string, topicId: string, now: string) {
    await tx.runAsync(
      `INSERT INTO activity_attempts
       (attempt_id, learner_profile_id, activity_id, result_status, recognized_result, confidence_value, feedback_code, attempted_at)
       SELECT ?, ?, ?, 'completed', NULL, NULL, NULL, ?
       WHERE NOT EXISTS (
         SELECT 1 FROM activity_attempts WHERE learner_profile_id = ? AND activity_id = ? AND result_status = 'completed'
       );`, [await newId(tx), learnerId, topicId, now, learnerId, topicId]);
  },
  async saveProgress(tx: DatabaseConnection, learnerId: string, lessonId: string, status: 'completed' | 'in_progress', now: string) {
    const progress = await tx.getFirstAsync<{ learner_progress_id: string }>(
      'SELECT learner_progress_id FROM learner_progress WHERE learner_profile_id = ? AND lesson_id = ? LIMIT 1;',
      [learnerId, lessonId]);
    if (progress) {
      await tx.runAsync(
        `UPDATE learner_progress SET status = ?, completed_at = CASE WHEN ? = 'completed' THEN COALESCE(completed_at, ?) ELSE NULL END, last_activity_at = ?, updated_at = ?
         WHERE learner_progress_id = ?;`, [status, status, now, now, now, progress.learner_progress_id]);
    } else {
      await tx.runAsync(
        `INSERT INTO learner_progress
         (learner_progress_id, learner_profile_id, lesson_id, status, completed_at, last_activity_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [await newId(tx), learnerId, lessonId, status, status === 'completed' ? now : null, now, now]);
    }
  },
};
