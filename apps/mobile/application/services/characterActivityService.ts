import { appState, assessmentPrefix } from '../../data/database/repositories/appStateRepository';
import { isV6, isV7, isV8, isV8Review } from '../../ml/bayaModelConfig';
import {rewardCheckpoint} from '../rewards/awards';
import { refreshAchievements, recordAchievementEvent } from '../achievements/service';
import { observeOfflineCompletion } from '../achievements/offline';
import { matchingBoards, validMatches } from '../../content/characterActivities/matching';
import { getReadyDatabase } from './localDatabase';
import type { DatabaseConnection } from '../../data/database/types';
import { localLearnerService } from './localLearnerService';
import { getAssessmentSet, findCheckpoint } from '../../content/characterActivities/checkpoints';
import { checkpointEligibilityFromIds } from '../characterActivities/curriculum';
import { evaluateAnswer, parseAttempt, type Answer, type SetAttempt } from '../characterActivities/assessment';

const runtimeStartedAt = new Date().toISOString();
const seenAttempts = new Set<string>();
const key = (a: SetAttempt) => assessmentPrefix(a.profileId) + a.id;

async function owner(db: DatabaseConnection, expected?: string) {
  const profile = await localLearnerService.getActiveLearner(db);
  if (!profile || (expected && profile.profile_id !== expected)) throw new Error('Active learner changed. Reopen the activity.');
  return profile.profile_id;
}

async function write(db: DatabaseConnection, a: SetAttempt) {
  await appState.save(db, key(a), JSON.stringify(a));
}
async function read(db: DatabaseConnection, a: SetAttempt) {
  await owner(db, a.profileId);
  const saved = await appState.read(db, key(a));
  if (saved === undefined) throw new Error('Attempt is missing.');
  return parseAttempt(saved, a.profileId);
}

export const characterActivityService = {
  async list(override?: DatabaseConnection): Promise<SetAttempt[]> {
    const db = override ?? await getReadyDatabase(), profileId = await owner(db);
    const rows = await appState.list(db, assessmentPrefix(profileId));
    return rows.map(r => parseAttempt(r.state_value, profileId)).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  },

  async begin(setId: string, repeat = false, override?: DatabaseConnection): Promise<SetAttempt> {
    const db = override ?? await getReadyDatabase();
    if (!db.withTransactionAsync) throw new Error('Transactions required');
    const result = await db.withTransactionAsync(async tx => {
      const profileId = await owner(tx), { activity, set } = getAssessmentSet(setId);
      const checkpoint = findCheckpoint(setId);
      if (checkpoint && !checkpointEligibilityFromIds(checkpoint.id, await localLearnerService.getCompletedTopicIds(tx)).eligible) throw new Error('Checkpoint prerequisites incomplete');
      const rows = await appState.list(tx, assessmentPrefix(profileId));
      const attempts = rows.map(r => parseAttempt(r.state_value, profileId)).filter(a => a.setId === setId).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      const unfinished = attempts.find(a => a.cursor < set.questions.length);
      if (unfinished) return unfinished;
      if (!repeat && attempts[0]) return attempts[0];
      const id = await appState.randomId(tx);
      if (!id) throw new Error('Could not create attempt');
      const now = new Date().toISOString();
      const a: SetAttempt = { version: 1, id: id.id, profileId, activityId: activity.id, setId, startedAt: now, updatedAt: now, cursor: 0, responses: [], failures: [], syncState: 'local-only' };
      await write(tx, a); return a;
    });
    if (!seenAttempts.has(result.id) && result.startedAt < runtimeStartedAt && result.cursor < getAssessmentSet(result.setId).set.questions.length) {
      await recordAchievementEvent(result.profileId, 'resume', result.id, db);
    }
    seenAttempts.add(result.id);
    await refreshAchievements(db,result);
    return result;
  },

  async submit(attempt: SetAttempt, questionId: string, answer: Answer, override?: DatabaseConnection) {
    const db = override ?? await getReadyDatabase();
    if (!db.withTransactionAsync) throw new Error('Transactions required');
    const result = await db.withTransactionAsync(async tx => {
      const a = await read(tx, attempt), { set } = getAssessmentSet(a.setId);
      // retry
      if (a.responses.some(r => r.questionId === questionId)) return a;
      const q = set.questions[a.cursor];
      if (!q || q.id !== questionId || a.responses.length !== a.cursor) throw new Error('Question changed');
      const now = new Date().toISOString();
      const correct = evaluateAnswer(q, answer);// is correct answer
      if (answer.kind === 'writing' && !correct) throw new Error('Recognition needs another try.');
      a.responses.push({ questionId, answer: answer.kind === 'writing' ? { ...answer, rubric: isV8Review ? 'v8-review-1' : isV8 ? 'v8-fixed02-F' : isV7 ? 'v7a-standard-v1' : isV6 ? 'v6-validity-v1' : 'ocr-floor-v1' } : answer, correct, answeredAt: now });
      a.updatedAt = now; await write(tx, a); return a;
    });
    await refreshAchievements(db,result);
    return result;
  },

  // submit matching board, save answer each pair
  async submitMatches(attempt: SetAttempt, boardId: string, matches: Record<string, string>, played: readonly string[], override?: DatabaseConnection) {
    const db = override ?? await getReadyDatabase();
    if (!db.withTransactionAsync) throw Error('Transactions required');
    const result = await db.withTransactionAsync(async tx => {
      const a = await read(tx, attempt);
      if (a.responses.some(r => r.answer.kind === 'matching-v2' && r.answer.boardId === boardId)) return a;
      const board = matchingBoards(a.setId, a.cursor)[0];
      if (!board || board.id !== boardId || board.start !== a.cursor || a.responses.length !== a.cursor || !validMatches(board, matches)) throw Error('Incomplete or changed matching board');
      const now = new Date().toISOString();
      const responses = board.pairs.map(p => {
        const answer: Answer = { kind: 'matching-v2', boardId, boardStart: board.start, targetQuestionId: matches[p.id], audioPlayed: played.includes(p.id) };
        return { questionId: p.id, answer, correct: evaluateAnswer(p.question, answer), answeredAt: now };
      });
      a.responses.push(...responses); a.updatedAt = now;
      await write(tx, a); return a;
    });
    await refreshAchievements(db,result);
    return result;
  },

  async advance(attempt: SetAttempt, override?: DatabaseConnection) {
    const db = override ?? await getReadyDatabase();
    if (!db.withTransactionAsync) throw new Error('Transactions required');
    let advanced = false;
    const result = await db.withTransactionAsync(async tx => {
      const a = await read(tx, attempt);
      if (a.cursor !== attempt.cursor || !a.responses[a.cursor]) return a;
      if (a.responses[a.cursor]) {
        const answer = a.responses[a.cursor].answer;
        a.cursor += answer.kind === 'matching-v2' ? matchingBoards(a.setId, answer.boardStart)[0].pairs.length : 1;
      }
      a.updatedAt = new Date().toISOString(); await write(tx, a); await rewardCheckpoint(tx,a); advanced = true; return a;
    });
    if (advanced) await observeOfflineCompletion(result, db);
    await refreshAchievements(db,result);
    return result;
  },
  
  // logs failed try
  async failure(attempt: SetAttempt, reason: string, override?: DatabaseConnection,
    check?: import('../characterActivities/writingAudit').WritingCheck) {
    const db = override ?? await getReadyDatabase();
    if (!db.withTransactionAsync) throw new Error('Transactions required');
    await db.withTransactionAsync(async tx => {
      const a = await read(tx, attempt), q = getAssessmentSet(a.setId).set.questions[a.cursor];
      if (!q || a.responses[a.cursor]) return;
      a.failures = [...a.failures, { questionId: q.id, reason, at: new Date().toISOString(), subtype: check?.subtype, check }].slice(-50);
      await write(tx, a);
    });
  },
};
