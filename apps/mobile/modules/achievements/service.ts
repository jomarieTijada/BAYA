import { achievementTiers } from '../../content/achievements/tiers';
import { getReadyDatabase } from '../../database/lifecycle';
import type { DatabaseConnection } from '../../database/types';
import { type SetAttempt, parseAttempt } from '../characterActivities/assessment';
import { evaluateAchievements, type EvidenceEvent } from './evaluate';
import { getBaybayinCharacterTopic } from '../../content/baybayinCharactersData';
import { kudlitVariant } from '../../content/traditionalCharacters';
import { bayaAudio } from '../audio/manifest';

const listeners = new Set<() => void>();
export const subscribeAchievements = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export async function achievementOwner(db: DatabaseConnection) {
  return (await db.getFirstAsync<{ state_value: string }>("SELECT state_value FROM local_app_state WHERE state_key = 'active_learner_profile_id';"))?.state_value;
}
export async function reconcileAchievements(profileId: string, override?: DatabaseConnection, attempt?:SetAttempt) {
  const db = override ?? await getReadyDatabase();
  const topics = await db.getAllAsync<{ activity_id: string }>("SELECT DISTINCT activity_id FROM activity_attempts WHERE learner_profile_id = ? AND result_status = 'completed';", [profileId]);
  const rows = await db.getAllAsync<{ state_value: string }>('SELECT state_value FROM local_app_state WHERE state_key LIKE ?;', [`character_assessment:v1:${profileId}:%`]);
  const events = await db.getAllAsync<EvidenceEvent>('SELECT event_type, entity_id, occurred_at FROM achievement_events WHERE learner_id = ?;', [profileId]);
  const writing = await db.getFirstAsync<{ total: number; valid: number }>(`SELECT COUNT(*) total, COALESCE(SUM(a.result_status = 'valid'),0) valid FROM activity_attempts a JOIN writing_attempts w ON a.attempt_id = w.attempt_id WHERE a.learner_profile_id = ? AND w.scoring_method IN ('baya_model_v1','baya_v4','baya_v5','baya_v6') AND a.result_status IN ('valid','invalid');`, [profileId]);
  // Invalid historical records cannot award achievements; preserve them for diagnosis.
  const attempts = rows.flatMap(r => { try { return [parseAttempt(r.state_value, profileId)]; } catch { return []; } });
  const states = evaluateAchievements({ topics: topics.map(t => t.activity_id), attempts, events, writingAttempts: writing?.total ?? 0, writingSuccess: writing?.valid ?? 0 });
  const previous = await db.getAllAsync<{ achievement_id: string }>('SELECT achievement_id FROM learner_achievements WHERE learner_id = ?;', [profileId]);
  const known = new Set(previous.map(r => r.achievement_id));
  for (const state of states) {
    if (known.has(state.definition.id) || state.availability !== 'available' || state.current < state.target) continue;
    await db.runAsync(`INSERT OR IGNORE INTO learner_achievements (learner_id, achievement_id, unlocked_at, definition_version, unlock_source, evidence_reference, notified,reward_amount,reward_attempt_id,reward_checkpoint_id) VALUES (?, ?, ?, ?, 'reconciled', ?, 0,?,?,?);`,
      [profileId, state.definition.id, new Date().toISOString(), state.definition.definitionVersion, JSON.stringify({ condition: state.definition.condition, current: state.current, target: state.target, topicIds: topics.map(t => t.activity_id), assessmentAttemptIds: attempts.map(a => a.id), eventKeys: events.map(e => `${e.event_type}:${e.entity_id}`) }),null,attempt?.id??null,attempt?.setId??null]);
  }
  const earned = await db.getAllAsync<{ achievement_id: string; unlocked_at: string }>('SELECT achievement_id, unlocked_at FROM learner_achievements WHERE learner_id = ?;', [profileId]);
  const result = [];
  const savedMilestones = new Map(events.filter(e => e.event_type.startsWith('achievement-tier:'))
    .map(e => [e.event_type + '/' + e.entity_id, e.occurred_at]));
  for (const state of states) {
    const gold = earned.find(row => row.achievement_id === state.definition.id);
    let current = gold ? state.target : state.current;
    let unlockedAt = gold?.unlocked_at ?? null;
    // The original unlock remains the final milestone, including pre-tier unlocks.
    // Intermediate milestones share the event backup's immutable compound key.
    if (!gold && state.availability === 'available') {
      for (const tier of achievementTiers(state) ?? []) {
        if (tier.metal === 'gold') continue;
        const type = 'achievement-tier:' + tier.metal;
        const key = type + '/' + state.definition.id;
        let date = savedMilestones.get(key);
        if (!date && current >= tier.target) {
          const row = await db.getFirstAsync<{occurred_at:string}>(
            'INSERT INTO achievement_events(learner_id,event_type,entity_id,occurred_at) VALUES(?,?,?,?) ON CONFLICT(learner_id,event_type,entity_id) DO NOTHING RETURNING occurred_at',
            [profileId,type,state.definition.id,new Date().toISOString()]);
          date = row?.occurred_at ?? (await db.getFirstAsync<{occurred_at:string}>(
            'SELECT occurred_at FROM achievement_events WHERE learner_id=? AND event_type=? AND entity_id=?',
            [profileId,type,state.definition.id]))?.occurred_at;
        }
        if (date) {
          current = Math.max(current,tier.target);
          unlockedAt = date;
        }
      }
    }
    result.push({ ...state, current, unlockedAt });
  }
  return result;
}
/** Isolate achievement failures from an already successful educational save. */
export async function refreshAchievements(override?: DatabaseConnection, attempt?:SetAttempt) {
  try {
    const db = override ?? await getReadyDatabase(), owner = await achievementOwner(db);
    if (owner) await reconcileAchievements(owner, db, attempt?.profileId===owner?attempt:undefined);
    listeners.forEach(l => l());
  } catch (error) { console.warn('[BAYA achievements] Reconciliation will retry on next visit.', error); }
}
export async function recordAchievementEvent(profileId: string, type: string, entity: string, override?: DatabaseConnection) {
  const db = override ?? await getReadyDatabase();
  if (await achievementOwner(db) !== profileId) return;
  await db.runAsync('INSERT OR IGNORE INTO achievement_events (learner_id, event_type, entity_id, occurred_at) VALUES (?, ?, ?, ?);', [profileId, type, entity, new Date().toISOString()]);
  const assessment = type==='offline'||type==='resume' ? await db.getFirstAsync<{state_value:string}>('SELECT state_value FROM local_app_state WHERE state_key=?',['character_assessment:v1:'+profileId+':'+entity]) : null;
  await refreshAchievements(db, assessment?parseAttempt(assessment.state_value,profileId):undefined);
}
export async function exploreCharacter(topicId: string, characterId: string, profileId: string) {
  const topic = getBaybayinCharacterTopic(topicId);
  if (!topic?.characters.some(c => c.id === characterId)) return;
  const group = topic.kudlit ? `${topic.kudlit}-kudlit` : topic.category === 'patinig' ? 'vowel' : 'base-consonant';
  const id = topic.kudlit ? kudlitVariant(characterId, topic.kudlit).id : characterId;
  await recordAchievementEvent(profileId, `explore:${group}`, id);
}
export async function recordAudioCompletion(profileId: string, id: string) {
  if (bayaAudio.some(a => a.id === id)) await recordAchievementEvent(profileId, 'audio', id);
}
