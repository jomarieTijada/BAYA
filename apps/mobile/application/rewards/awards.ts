import { rewardRepository } from '../../data/database/repositories/rewardRepository';
import { learnerRepository } from '../../data/database/repositories/learnerRepository';
import {canonicalTarget} from '../../ml/bayaClassLabels';
import type {DatabaseConnection} from '../../data/database/types';
import {performanceRating, rewardPolicy, writingPoints} from './policy';
import {findCheckpoint} from '../../content/characterActivities/checkpoints';
import {approvedCurriculum} from '../../content/approvedCurriculum';
import {getWritingTopic} from '../../content/writingLessonData';
import {REQUIRED_SUCCESSFUL_TRIALS} from '../../content/writingMastery';
import {attemptedCount, complete, parseAttempt, score, type SetAttempt} from '../characterActivities/assessment';

export function checkpointRating(a: SetAttempt) {
  if (!findCheckpoint(a.setId) || a.cursor !== a.responses.length || !complete(a)) return 0;
  return performanceRating(score(a), attemptedCount(a));
}

async function award(db: DatabaseConnection, learner: string, kind: 'topic'|'checkpoint', activity: string, stars: number, percentage?: number, attempt?: string) {
  if (percentage !== undefined) await rewardRepository.rememberBest(db, learner, activity, percentage);
  if (!stars) return;
  for (let level = 0; level <= stars; level++) {
    await rewardRepository.credit(db, {
      learner, kind, activity, source: activity + ':' + level, attempt,
      amount: level === 0 ? rewardPolicy.completionCoins : rewardPolicy.starCoins,
      version: rewardPolicy.version,
    });
  }
}

export async function rewardCheckpoint(db:DatabaseConnection,a:SetAttempt){
  if (!findCheckpoint(a.setId) || a.cursor!==a.responses.length || !complete(a)) return;
  await award(db,a.profileId,'checkpoint',a.setId,checkpointRating(a),100*score(a)/attemptedCount(a),a.id);
}

export async function rewardTopic(db:DatabaseConnection, learner:string, topicId:string) {
  const writing = getWritingTopic(topicId);
  let percentage:number|undefined;
  // A completion marker alone cannot establish a scored writing traversal.
  let rating = writing ? 0 : 1;
  if (writing) {
    const rows = await rewardRepository.writingHistory(db, learner, topicId);
    let target=0, successes=0, misses=0, points=0;
    const maximum=writing.exercises.length*REQUIRED_SUCCESSFUL_TRIALS*writingPoints(0);
    for(const row of rows) {
      const id = canonicalTarget(row.character_id);
      if(target>0 && id===writing.exercises[0].characterId &&
          id!==writing.exercises[target-1].characterId) {
        target=0; successes=0; misses=0; points=0;
      }
      if(id!==writing.exercises[target].characterId) continue;
      if(row.result_status==='invalid') { misses++; continue; }
      points+=writingPoints(misses);
      misses=0;
      if(++successes<REQUIRED_SUCCESSFUL_TRIALS) continue;
      successes=0;
      if(++target<writing.exercises.length) continue;
      percentage=Math.max(percentage??0,100*points/maximum);
      rating=Math.max(rating,performanceRating(points,maximum));
      target=0; points=0;
    }
  }
  await award(db,learner,'topic',topicId,rating,percentage);
}

export async function backfillRewards(db:DatabaseConnection,learner:string) {
  const topics = await learnerRepository.completed(db, learner);
  for(const {activity_id} of topics) if(approvedCurriculum.some(m=>m.topics.some(t=>t.id===activity_id))) await rewardTopic(db,learner,activity_id);
  const rows = await rewardRepository.assessmentsByUpdate(db, learner);
  for(const row of rows) {
    let a:SetAttempt;
    try { a=parseAttempt(row.state_value,learner); } catch { continue; }
    await rewardCheckpoint(db,a);
  }
}

