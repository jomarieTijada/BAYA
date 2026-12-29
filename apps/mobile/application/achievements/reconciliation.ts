import { achievementRepository as achievements } from '../../data/database/repositories/achievementRepository';
import { learnerRepository } from '../../data/database/repositories/learnerRepository';
import { appState, assessmentPrefix } from '../../data/database/repositories/appStateRepository';
import { achievementTiers } from '../../content/achievements/tiers';
import { getReadyDatabase } from '../services/localDatabase';
import type { DatabaseConnection } from '../../data/database/types';
import { type SetAttempt, parseAttempt } from '../characterActivities/assessment';
import { evaluateAchievements } from './evaluate';

const listeners = new Set<() => void>();
export const subscribeAchievements = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export async function reconcileAchievements(profileId: string, override?: DatabaseConnection, attempt?:SetAttempt) {
  const db = override ?? await getReadyDatabase();
  const topics = await learnerRepository.completed(db, profileId);
  const rows = await appState.list(db, assessmentPrefix(profileId));
  const events = await achievements.events(db, profileId);
  const writing = await achievements.writingStats(db, profileId);
  const attempts = rows.flatMap(r => { try { return [parseAttempt(r.state_value, profileId)]; } catch { return []; } });
  const states = evaluateAchievements({ topics: topics.map(t => t.activity_id), attempts, events, writingAttempts: writing?.total ?? 0, writingSuccess: writing?.valid ?? 0 });
  const previous = await achievements.unlocked(db, profileId);
  const known = new Set(previous.map(r => r.achievement_id));
  for (const state of states) {
    if (known.has(state.definition.id) || state.availability !== 'available' || state.current < state.target) continue;
    await achievements.unlock(db, {
      learner: profileId, id: state.definition.id, at: new Date().toISOString(), version: state.definition.definitionVersion,
      evidence: JSON.stringify({
        condition: state.definition.condition, current: state.current, target: state.target,
        topicIds: topics.map(t => t.activity_id), assessmentAttemptIds: attempts.map(a => a.id),
        eventKeys: events.map(e => e.event_type + ':' + e.entity_id),
      }),
      attempt: attempt?.id, checkpoint: attempt?.setId,
    });
  }
  const earned = await achievements.unlocked(db, profileId);
  const result = [];
  const savedMilestones = new Map(events.filter(e => e.event_type.startsWith('achievement-tier:'))
    .map(e => [e.event_type + '/' + e.entity_id, e.occurred_at]));
  for (const state of states) {
    const gold = earned.find(row => row.achievement_id === state.definition.id);
    let current = gold ? state.target : state.current;
    let unlockedAt = gold?.unlocked_at ?? null;
    if (!gold && state.availability === 'available') {
      for (const tier of achievementTiers(state) ?? []) {
        if (tier.metal === 'gold') continue;
        const type = 'achievement-tier:' + tier.metal;
        const key = type + '/' + state.definition.id;
        let date = savedMilestones.get(key);
        if (!date && current >= tier.target) {
          date = await achievements.recordTier(db, profileId, type, state.definition.id, new Date().toISOString());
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

export async function refreshForOwner(
  readOwner: (db: DatabaseConnection) => Promise<string | undefined>,
  override?: DatabaseConnection, attempt?: SetAttempt,
) {
  try {
    const db = override ?? await getReadyDatabase(), owner = await readOwner(db);
    if (owner) await reconcileAchievements(owner, db, attempt?.profileId===owner?attempt:undefined);
    listeners.forEach(l => l());
  } catch (error) { console.warn('[BAYA achievements] Reconciliation will retry on next visit.', error); }
}
