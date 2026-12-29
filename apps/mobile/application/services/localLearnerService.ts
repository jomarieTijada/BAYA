import { learnerRepository } from '../../data/database/repositories/learnerRepository';
import { appState, resumeKey } from '../../data/database/repositories/appStateRepository';
import { writingMethod, writingFeedbackCode } from '../../ml/bayaModelConfig';
import { secureId } from '../secureId';
import { rewardTopic } from '../rewards/awards';
import { refreshForOwner } from '../achievements/reconciliation';
import type { SetAttempt } from '../characterActivities/assessment';
import { withIntroCredit } from '../characterActivities/introCredit';
import { approvedCurriculum } from '../../content/approvedCurriculum';
import { getWritingTopic } from '../../content/writingLessonData';
import { canonicalTarget } from '../../ml/bayaClassLabels';
import { writingClassId, isValidWritingResult, type ModelWritingAttempt } from '../../content/writingMastery';
import { WRITING_INPUT_LIMITS } from '../../content/writingCanvasValidation';
import type { Module } from '../../content/modules/catalog';
import { getReadyDatabase } from './localDatabase';
import type { DatabaseConnection, Profile } from '../../data/database/types';

const ACTIVE_LEARNER_KEY = 'active_learner_profile_id';
export const activeLearnerId = (db: DatabaseConnection) => appState.read(db, ACTIVE_LEARNER_KEY);
export const refreshAchievements = (db?: DatabaseConnection, attempt?: SetAttempt) =>
  refreshForOwner(activeLearnerId, db, attempt);

const PENDING_WORKSPACE_KEY = 'pending_workspace_code';

const inFlightCompletions = new Map<string, Promise<void>>();
const topicListeners = new Set<() => void>();
export function subscribeTopicCompletions(listener: () => void) {
  topicListeners.add(listener);
  return () => { topicListeners.delete(listener); };
}

async function database(override?: DatabaseConnection) {
  return override ?? getReadyDatabase();
}

function activeLearner(db: DatabaseConnection) {
  return learnerRepository.active(db, ACTIVE_LEARNER_KEY);
}

async function createDefaultLearner(tx: DatabaseConnection) {
  const id = secureId();
  await learnerRepository.create(tx, id, 'Learner', new Date().toISOString());
  await appState.save(tx, ACTIVE_LEARNER_KEY, id);
  return activeLearner(tx);
}

export const localLearnerService = {
  async stageRecoveredProfile(id: string, userId: string, displayName: string): Promise<void> {
    const db = await database();
    if (!db.withTransactionAsync) throw new Error('Recovery requires a transaction.');
    await db.withTransactionAsync(async tx => {
      const now = new Date().toISOString();
      const role = await learnerRepository.stage(tx, id, userId, displayName, now);
      if (role !== 'learner') throw new Error('Invalid learner profile.');
      await learnerRepository.initializeSpending(tx, id);
    });
  },
  async activateRecoveredProfile(id:string,userId:string) {
    const db=await database();
    if (!db.withTransactionAsync) throw new Error('Recovery requires a transaction.');
    await db.withTransactionAsync(async tx=>{
      const verified = await learnerRepository.linked(tx, id, userId);
      if(!verified) throw new Error('Recovery session changed');
      await appState.save(tx,ACTIVE_LEARNER_KEY,id);
    });
  },
  async bindCloudIdentity(localId: string, userId: string): Promise<void> {
    const db = await database();
    if (!db.withTransactionAsync) throw new Error('Profile linking requires a transaction.');
    await db.withTransactionAsync(async tx => {
      const profile = await activeLearner(tx);
      if (!profile || profile.profile_id !== localId || (profile.auth_user_id && profile.auth_user_id !== userId)) throw { code: 'account_mismatch' };
      await learnerRepository.bind(tx, localId, userId);
    });
  },
  async getActiveLearner(dbOverride?: DatabaseConnection): Promise<Profile | null> {
    return activeLearner(await database(dbOverride));
  },

  //savves the writing attempt to sqlite
  async recordWritingAttempt(topicId: string, attempt: ModelWritingAttempt, dbOverride?: DatabaseConnection, expectedProfileId?: string): Promise<void> {
    const topic = getWritingTopic(topicId);
    if (!topic?.exercises.some(exercise => exercise.characterId === canonicalTarget(attempt.characterId))) throw new Error('Unknown writing exercise.');
    const pointCount = attempt.strokeData.reduce((total, stroke) => total + stroke.length, 0);
    if (!pointCount || pointCount > WRITING_INPUT_LIMITS.maxPoints || !Number.isFinite(attempt.confidence) || attempt.confidence < 0 || attempt.confidence > 1) throw new Error('Invalid writing attempt.');
    if (attempt.strokeData.some(stroke => stroke.some(point => !Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1))) throw new Error('Invalid stroke coordinates.');
    if (writingClassId(attempt.recognizedClassId) < 0 || !Number.isFinite(Date.parse(attempt.attemptedAt))
      || !['valid', 'invalid'].includes(attempt.result)
      || (attempt.result === 'valid') !== isValidWritingResult(attempt.characterId, [{
        label: attempt.recognizedClassId, classIndex: writingClassId(attempt.recognizedClassId), probability: attempt.confidence, shape: attempt.shape,
      }])) throw new Error('Invalid model assessment.');
    const db = await database(dbOverride);
    if (!db.withTransactionAsync) throw new Error('Writing attempt requires a transaction.');
    await db.withTransactionAsync(async transactionDb => {
      let learner = await activeLearner(transactionDb);
      if (expectedProfileId && learner?.profile_id !== expectedProfileId) throw new Error('Learner changed during the activity.');
      if (!learner) learner = await createDefaultLearner(transactionDb);
      await learnerRepository.saveWriting(transactionDb, learner!.profile_id, topicId, {
        result: attempt.result, recognized: attempt.recognizedClassId, confidence: attempt.confidence,
        feedback: writingFeedbackCode + ':' + attempt.result, attemptedAt: attempt.attemptedAt,
        character: canonicalTarget(attempt.characterId), strokes: JSON.stringify(attempt.strokeData), method: writingMethod,
      });
    });
    await refreshAchievements(db);
  },

  async pendingRegistration() {
    const db=await database();
    const active=await activeLearner(db);
    const pending = await appState.read(db, 'pending_password_registration');
    return active?.profile_id === pending ? active : null;
  },
  async finishRegistration(id: string) {
    await appState.removeIfEqual(await database(), 'pending_password_registration', id);
  },
  async saveProfile(name: string, workspaceCode = '', dbOverride?: DatabaseConnection, createNew = false, startRegistration=false): Promise<Profile> {
    const displayName = name.trim();
    if (!displayName) throw new Error('A learner name is required.');
    const db = await database(dbOverride);
    if (!db.withTransactionAsync) throw new Error('Profile save requires a transaction.');
    return db.withTransactionAsync(async (transactionDb) => {
      const current = createNew ? null : await activeLearner(transactionDb);
      const now = new Date().toISOString();
      const profileId = current?.profile_id ?? secureId();
      if (current) await learnerRepository.rename(transactionDb, profileId, displayName, now);
      else await learnerRepository.create(transactionDb, profileId, displayName, now);
      await appState.save(transactionDb, ACTIVE_LEARNER_KEY, profileId);
      if(startRegistration)await appState.save(transactionDb,'pending_password_registration',profileId);
      // A code alone is not a membership. Preserve it for a future mentor sync.
      const code = workspaceCode.trim().toUpperCase();
      if (code) await appState.save(transactionDb, PENDING_WORKSPACE_KEY, code);
      return (await activeLearner(transactionDb))!;
    });
  },

  async getCompletedTopicIds(dbOverride?: DatabaseConnection): Promise<Set<string>> {
    const db = await database(dbOverride);
    const learner = await activeLearner(db);
    if (!learner) return new Set();
    const rows = await learnerRepository.completed(db, learner.profile_id);
    return withIntroCredit(rows.map(row => row.activity_id));
  },

  async getTodayCompletedTopicCount(dbOverride?: DatabaseConnection, now = new Date()): Promise<number> {
    const db = await database(dbOverride);
    const learner = await activeLearner(db);
    if (!learner) return 0;
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const rows = await learnerRepository.completedBetween(db, learner.profile_id, dayStart.toISOString(), nextDay.toISOString());
    const approvedIds = new Set(approvedCurriculum.flatMap(module => module.topics.map(topic => topic.id)));
    return rows.filter(row => approvedIds.has(row.activity_id)).length;
  },

  async completeTopic(topicId: string, dbOverride?: DatabaseConnection, expectedProfileId?: string): Promise<void> {
    const module = approvedCurriculum.find(item => item.topics.some(topic => topic.id === topicId));
    if (!module) throw new Error('Topic is not in the approved curriculum.');

    const completionKey = `${expectedProfileId ?? 'active'}:${topicId}`;
    if (!dbOverride && inFlightCompletions.has(completionKey)) {
      if (__DEV__) console.info('[BAYA Progress] persist topicId=%s status=joinedExistingSave', topicId);
      return inFlightCompletions.get(completionKey)!;
    }

    const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const runCompletion = async () => {
      const db = await database(dbOverride);
      if (!db.withTransactionAsync) throw new Error('Progress update requires a transaction.');
      if (__DEV__) console.info('[BAYA Progress] persist topicId=%s status=started txId=%s', topicId, txId);
      await db.withTransactionAsync(async (transactionDb) => {
        const topicIndex = module.topics.findIndex(topic => topic.id === topicId);
        let learner = await activeLearner(transactionDb);
        if (expectedProfileId && learner?.profile_id !== expectedProfileId) throw new Error('Learner changed during the activity.');
        const priorRows = learner ? await learnerRepository.completed(transactionDb, learner.profile_id) : [];
        const priorIds = withIntroCredit(priorRows.map(row => row.activity_id));
        const priorModules = approvedCurriculum.slice(0, approvedCurriculum.indexOf(module));
        if (priorModules.some(item => item.topics.some(topic => !priorIds.has(topic.id))) ||
            module.topics.slice(0, topicIndex).some(topic => !priorIds.has(topic.id))) {
          throw new Error('Topic is locked until earlier approved topics are completed.');
        }
        if (!learner) learner = await createDefaultLearner(transactionDb);
        const learnerId = learner!.profile_id;
        const now = new Date().toISOString();
        await learnerRepository.complete(transactionDb, learnerId, topicId, now);
        await appState.remove(transactionDb, resumeKey(learnerId, topicId));
        const completedRows = await learnerRepository.completed(transactionDb, learnerId);
        const completedIds = withIntroCredit(completedRows.map(row => row.activity_id));
        const completed = module.topics.every(topic => completedIds.has(topic.id));
        await rewardTopic(transactionDb,learnerId,topicId);
        await learnerRepository.saveProgress(transactionDb, learnerId, module.id, completed ? 'completed' : 'in_progress', now);
      });
      topicListeners.forEach(listener => listener());
      await refreshAchievements(db);
      if (__DEV__) console.info('[BAYA Progress] persist topicId=%s status=committed txId=%s', topicId, txId);
    };

    if (dbOverride) {
      return runCompletion();
    }

    const task = runCompletion();
    inFlightCompletions.set(completionKey, task);
    try {
      await task;
    } catch (error) {
      if (__DEV__) console.error('[BAYA Progress] persist topicId=%s status=failed txId=%s error=%s', topicId, txId, (() => {
        if (error instanceof Error) {
          return error.message;
        } else {
          return String(error);
        }
      })());
      throw error;
    } finally {
      inFlightCompletions.delete(completionKey);
    }
  },
};

export function applyCompletedTopics(modules: Module[], ids: ReadonlySet<string>): Module[] {
  const completedIds = withIntroCredit(ids);
  let priorModuleCompleted = true;
  for (const module of modules) {
    let firstIncomplete = module.topics.findIndex(topic => !completedIds.has(topic.id));
    if (firstIncomplete < 0) firstIncomplete = module.topics.length;
    module.status = (() => {
      if (firstIncomplete === module.topics.length) {
        return 'completed';
      } else {
        if (priorModuleCompleted) {
          return 'current';
        } else {
          return 'locked';
        }
      }
    })();
    module.topics.forEach((topic, index) => {
      topic.completed = completedIds.has(topic.id);
      topic.status = (() => {
        if (topic.completed) {
          return 'completed';
        } else {
          if (index === firstIncomplete && module.status !== 'locked') {
            return 'available';
          } else {
            return 'locked';
          }
        }
      })();
    });
    priorModuleCompleted = module.status === 'completed';
  }
  return modules;
}
