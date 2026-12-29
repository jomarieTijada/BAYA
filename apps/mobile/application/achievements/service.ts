import { achievementRepository as achievements } from '../../data/database/repositories/achievementRepository';
import { appState, assessmentPrefix } from '../../data/database/repositories/appStateRepository';
import { activeLearnerId, refreshAchievements } from '../services/localLearnerService';
import { getReadyDatabase } from '../services/localDatabase';
import type { DatabaseConnection } from '../../data/database/types';
import { parseAttempt } from '../characterActivities/assessment';
import { getBaybayinCharacterTopic } from '../../content/baybayinCharactersData';
import { recordingById } from '../../content/audio';
export { reconcileAchievements, subscribeAchievements } from './reconciliation';
export { activeLearnerId as achievementOwner, refreshAchievements };

//
export async function recordAchievementEvent(profileId: string, type: string, entity: string, override?: DatabaseConnection) {
  const db = override ?? await getReadyDatabase();
  if (await activeLearnerId(db) !== profileId) return;
  await achievements.record(db, profileId, type, entity, new Date().toISOString());
  const assessment = type === 'offline' || type === 'resume'
    ? await appState.read(db, assessmentPrefix(profileId) + entity) : undefined;
  await refreshAchievements(db, assessment === undefined ? undefined : parseAttempt(assessment, profileId));
}

export async function exploreCharacter(topicId: string, characterId: string, profileId: string) {
  const topic = getBaybayinCharacterTopic(topicId);
  const character = topic?.characters.find(c => c.id === characterId || ('baseId' in c && c.baseId === characterId));
  if (!topic || !character) return;
  const group = topic.form?.concept ?? (topic.category === 'patinig' ? 'vowel' : 'base-consonant');
  await recordAchievementEvent(profileId, `explore:${group}`, character.id);
}

export async function recordAudioCompletion(profileId: string, id: string) {
  if (recordingById(id)) await recordAchievementEvent(profileId, 'audio', id);
}

export type NoticeCursor = { owner: string; id: number; eventId: number };

export async function pendingNotices(last: NoticeCursor | null, override?: DatabaseConnection) {
  const db = override ?? await getReadyDatabase();
  const owner = await activeLearnerId(db);
  if (!owner) return null;
  const previous = last?.owner === owner ? last : null;
  const { result, rows, tiers } = await achievements.notices(
    db, owner, previous?.id ?? Number.MAX_SAFE_INTEGER, previous?.eventId ?? 0);
  if (!result) return null;
  const ids = rows.map(row => row.achievement_id);
  const upgrades = new Map(previous ? tiers.map(row => [row.entity_id, row] as const) : []);
  for (const id of ids) upgrades.delete(id);
  return {
    cursor: { owner, id: result.id, eventId: tiers.at(-1)?.id ?? previous?.eventId ?? 0 },
    ids, coins: result.coins, upgrades: [...upgrades.values()],
    acknowledge: () => achievements.markNotified(db, owner, ids),
  };
}
