import type { DatabaseConnection } from '../types';

export type EvidenceEvent = { event_type: string; entity_id: string; occurred_at: string };

export const achievementRepository = {
  events(db: DatabaseConnection, profileId: string) {
    return db.getAllAsync<EvidenceEvent>('SELECT event_type, entity_id, occurred_at FROM achievement_events WHERE learner_id = ?;', [profileId]);
  },
  
  hasEvent(db: DatabaseConnection, profileId: string, type: string) {
    return db.getFirstAsync('SELECT 1 FROM achievement_events WHERE learner_id = ? AND event_type = ? LIMIT 1;', [profileId, type]);
  },

  async record(db: DatabaseConnection, profileId: string, type: string, entity: string, occurredAt: string) {
    await db.runAsync('INSERT OR IGNORE INTO achievement_events (learner_id, event_type, entity_id, occurred_at) VALUES (?, ?, ?, ?);',
      [profileId, type, entity, occurredAt]);
  },

  writingStats(db: DatabaseConnection, profileId: string) {
    return db.getFirstAsync<{ total: number; valid: number }>(`SELECT COUNT(*) total, COALESCE(SUM(a.result_status = 'valid'),0) valid FROM activity_attempts a JOIN writing_attempts w ON a.attempt_id = w.attempt_id WHERE a.learner_profile_id = ? AND w.scoring_method IN ('baya_model_v1','baya_v4','baya_v5','baya_v6','baya_v7a','baya_v8') AND a.result_status IN ('valid','invalid')
      AND (w.scoring_method NOT IN ('baya_v7a','baya_v8') OR a.result_status = 'valid');`, [profileId]);
  },

  unlocked(db: DatabaseConnection, profileId: string) {
    return db.getAllAsync<{ achievement_id: string; unlocked_at: string }>(
      'SELECT achievement_id, unlocked_at FROM learner_achievements WHERE learner_id = ?;', [profileId]);
  },

  async unlock(db: DatabaseConnection, unlock: {
    learner: string; id: string; at: string; version: number; evidence: string; attempt?: string; checkpoint?: string;
  }) {
    await db.runAsync(`INSERT OR IGNORE INTO learner_achievements
      (learner_id, achievement_id, unlocked_at, definition_version, unlock_source, evidence_reference, notified,reward_amount,reward_attempt_id,reward_checkpoint_id)
      VALUES (?, ?, ?, ?, 'reconciled', ?, 0,?,?,?);`,
      [unlock.learner, unlock.id, unlock.at, unlock.version, unlock.evidence, null, unlock.attempt ?? null, unlock.checkpoint ?? null]);
  },

  async recordTier(db: DatabaseConnection, learner: string, type: string, id: string, at: string) {
    const row = await db.getFirstAsync<{ occurred_at: string }>(
      'INSERT INTO achievement_events(learner_id,event_type,entity_id,occurred_at) VALUES(?,?,?,?) ON CONFLICT(learner_id,event_type,entity_id) DO NOTHING RETURNING occurred_at',
      [learner, type, id, at]);
    return row?.occurred_at ?? (await db.getFirstAsync<{ occurred_at: string }>(
      'SELECT occurred_at FROM achievement_events WHERE learner_id=? AND event_type=? AND entity_id=?',
      [learner, type, id]))?.occurred_at;
  },

  async notices(db: DatabaseConnection, owner: string, previous: number, previousEvent: number) {
    const result = await db.getFirstAsync<{ id: number; coins: number }>(
      'SELECT COALESCE(MAX(id),0) id, COALESCE(SUM(CASE WHEN id>? AND amount>0 THEN amount ELSE 0 END),0) coins FROM learner_star_transactions WHERE learner_id=?',
      [previous, owner]);
    const rows = await db.getAllAsync<{ achievement_id: string }>(
      'SELECT achievement_id FROM learner_achievements WHERE learner_id=? AND notified=0 ORDER BY unlocked_at', [owner]);
    const tiers = await db.getAllAsync<{ id: number; entity_id: string; event_type: string }>(
      "SELECT rowid AS id,entity_id,event_type FROM achievement_events WHERE learner_id=? AND event_type IN ('achievement-tier:bronze','achievement-tier:silver') AND rowid>? ORDER BY rowid",
      [owner, previousEvent]);
    return { result, rows, tiers };
  },

  async markNotified(db: DatabaseConnection, owner: string, ids: string[]) {
    if (!ids.length) return;
    await db.runAsync('UPDATE learner_achievements SET notified=1 WHERE learner_id=? AND achievement_id IN (' +
      ids.map(() => '?').join(',') + ')', [owner, ...ids]);
  },
};
