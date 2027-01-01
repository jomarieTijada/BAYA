import { learnerRepository } from '../../data/database/repositories/learnerRepository';
import { appState, resumeKey } from '../../data/database/repositories/appStateRepository';
import { canonicalTarget } from '../../ml/bayaClassLabels';
import { REQUIRED_SUCCESSFUL_TRIALS } from '../../content/writingMastery';
import { approvedCurriculum } from '../../content/approvedCurriculum';
import { getReadyDatabase } from './localDatabase';
import type { DatabaseConnection } from '../../data/database/types';
import { localLearnerService } from './localLearnerService';
import type { WritingResults } from '../characterActivities/writingSession';
import { validStoredStrokes, parseCheckpoint, type Checkpoint } from '../resume/checkpoint';

let pending: Promise<unknown> = Promise.resolve();
/** Invocation order is maintained across saves, clears and activity instances. */
function ordered<T>(work: () => Promise<T>): Promise<T> {
  const next = pending.then(work, work);
  pending = next.catch(() => undefined);
  return next;
}
export const activityResumeService = {
  /** A navigation bookmark is separate from completion and unfinished work. */
  rememberOpened(profileId: string, topicId: string, override?: DatabaseConnection): Promise<void> {
    return ordered(async () => {
      const module = approvedCurriculum.find(item => item.topics.some(topic => topic.id === topicId));
      if (!module) return;
      const db = override ?? await getReadyDatabase();
      if ((await localLearnerService.getActiveLearner(db))?.profile_id !== profileId) return;
      await appState.save(db, `last_topic:${profileId}:${module.id}`, topicId);
    });
  },
  async lastOpened(moduleId: string, override?: DatabaseConnection): Promise<string | null> {
    await pending;
    const db = override ?? await getReadyDatabase();
    const owner = await localLearnerService.getActiveLearner(db);
    if (!owner) return null;
    const topic = await appState.read(db, `last_topic:${owner.profile_id}:${moduleId}`);
    return topic && approvedCurriculum.find(item => item.id === moduleId)?.topics.some(t => t.id === topic) ? topic : null;
  },
  async read(profileId: string, topicId?: string, override?: DatabaseConnection): Promise<Checkpoint | null> {
    await pending;
    const db = override ?? await getReadyDatabase();
    const owner = await localLearnerService.getActiveLearner(db);
    if (owner?.profile_id !== profileId) return null;
    const rows = await appState.list(db, 'activity_resume:' + profileId + ':');
    const complete = await localLearnerService.getCompletedTopicIds(db);
    return rows.map(row => parseCheckpoint(row.state_value, profileId)).filter((c): c is Checkpoint => !!c && (!topicId || c.topicId === topicId) && !complete.has(c.topicId))
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0] ?? null;
  },
  save(checkpoint: Checkpoint, override?: DatabaseConnection): Promise<void> {
    const snapshot = JSON.stringify(checkpoint);
    return ordered(async () => {
      const c = parseCheckpoint(snapshot, checkpoint.profileId);
      if (!c) throw new Error('Invalid activity checkpoint.');
      const db = override ?? await getReadyDatabase();
      if (!db.withTransactionAsync) throw new Error('Checkpoint requires a transaction.');
      await db.withTransactionAsync(async tx => {
        if ((await localLearnerService.getActiveLearner(tx))?.profile_id !== c.profileId) return;
        if ((await localLearnerService.getCompletedTopicIds(tx)).has(c.topicId)) return;
        await appState.save(tx, resumeKey(c.profileId, c.topicId), JSON.stringify(c));
      });
    });
  },
  clear(profileId: string, topicId: string, override?: DatabaseConnection): Promise<void> {
    return ordered(async () => {
      const db = override ?? await getReadyDatabase();
      await appState.remove(db, resumeKey(profileId, topicId));
    });
  },
  async writingProgress(c: Checkpoint, override?: DatabaseConnection) {
    if (c.draft.kind !== 'writing') return { counts: {}, results: {}, alreadyCompleted: false };
    const db = override ?? await getReadyDatabase();
    const alreadyCompleted = (await localLearnerService.getCompletedTopicIds(db)).has(c.topicId);
    // Completed topics no longer have a draft start time. Their saved valid
    // attempts still belong to this learner and topic during review.
    const since = alreadyCompleted ? { ...c, startedAt: new Date(0).toISOString() } : c;
    return { ...await activityResumeService.acceptedResults(since, db), alreadyCompleted };
  },
  /** Mastery comes from saved validated attempts, never editable checkpoint counters. */
  async acceptedCounts(c: Checkpoint, override?: DatabaseConnection): Promise<Record<string, number>> {
    return (await activityResumeService.acceptedResults(c, override)).counts;
  },
  async acceptedResults(c: Checkpoint, override?: DatabaseConnection) {
    const db = override ?? await getReadyDatabase();
    const results: WritingResults = {};
    if ((await localLearnerService.getActiveLearner(db))?.profile_id !== c.profileId) return { counts: {}, results };
    const rows = await learnerRepository.acceptedWriting(db, c.profileId, c.topicId, c.startedAt);
    const counts: Record<string, number> = {};
    for (const row of rows) {
      if (!row.recognized_result || !row.character_id) continue;
      const id = canonicalTarget(row.character_id);
      if (canonicalTarget(row.recognized_result) !== id) continue;
      let ink: unknown;
      try { ink = JSON.parse(row.stroke_json ?? '[]'); }
      catch { ink = []; } // A damaged drawing must not erase earned stars.
      const score = row.confidence_value;
      results[id] = {
        confidence: Number.isFinite(score) && score >= 0 && score <= 1 ? score : undefined,
        strokes: validStoredStrokes(ink) ? ink : [],
      };
      counts[id] = Math.min(REQUIRED_SUCCESSFUL_TRIALS, (counts[id] ?? 0) + 1);
    }
    return { counts, results };
  },
};
