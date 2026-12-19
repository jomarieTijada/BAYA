import {canonicalTarget} from '../../ml/bayaClassLabels';
import type {DatabaseConnection} from '../../database/types';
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

// One immutable receipt per milestone across every attempt and installation.
async function award(db: DatabaseConnection, learner: string, kind: 'topic'|'checkpoint', activity: string, stars: number, percentage?: number, attempt?: string) {
  if (percentage !== undefined) await db.runAsync(`INSERT INTO learner_best_performance(learner_id,activity_id,percentage) VALUES(?,?,?)
    ON CONFLICT(learner_id,activity_id) DO UPDATE SET percentage=excluded.percentage WHERE excluded.percentage>percentage`,[learner,activity,percentage]);
  if (!stars) return;
  for (let level = 0; level <= stars; level++) {
    await db.runAsync(`INSERT INTO learner_star_transactions(learner_id,kind,source_id,amount,attempt_id,checkpoint_id,policy_version)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(learner_id,kind,source_id) DO NOTHING`,
      [learner,kind,activity+':'+level,level===0?rewardPolicy.completionCoins:rewardPolicy.starCoins,attempt??null,activity,rewardPolicy.version]);
  }
}
export async function rewardCheckpoint(db:DatabaseConnection,a:SetAttempt){
  if (!findCheckpoint(a.setId) || a.cursor!==a.responses.length || !complete(a)) return;
  await award(db,a.profileId,'checkpoint',a.setId,checkpointRating(a),100*score(a)/attemptedCount(a),a.id);
}

export async function rewardTopic(db:DatabaseConnection, learner:string, topicId:string) {
  const writing = getWritingTopic(topicId);
  let percentage:number|undefined;
  let rating = 1; // Reading and exploration have a completion objective only.
  if (writing) {
    const rows=await db.getAllAsync<{character_id:string;result_status:string}>(`SELECT w.character_id,a.result_status
      FROM activity_attempts a JOIN writing_attempts w USING(attempt_id)
      WHERE a.learner_profile_id=? AND a.activity_id=? AND w.scoring_method IN ('baya_model_v1','baya_v4','baya_v5','baya_v6')
      AND a.result_status IN ('valid','invalid') ORDER BY a.attempted_at,a.attempt_id`,[learner,topicId]);
    // Each full traversal has its own score. Additional samples for an already
    // mastered character cannot improve another traversal.
    let target=0, successes=0, misses=0, points=0;
    const maximum=writing.exercises.length*REQUIRED_SUCCESSFUL_TRIALS*10;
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
  const topics=await db.getAllAsync<{activity_id:string}>("SELECT DISTINCT activity_id FROM activity_attempts WHERE learner_profile_id=? AND result_status='completed'",[learner]);
  for(const {activity_id} of topics) if(approvedCurriculum.some(m=>m.topics.some(t=>t.id===activity_id))) await rewardTopic(db,learner,activity_id);
  const rows=await db.getAllAsync<{state_value:string}>('SELECT state_value FROM local_app_state WHERE state_key LIKE ? ORDER BY CASE WHEN json_valid(state_value) THEN json_extract(state_value, \'$.updatedAt\') END',['character_assessment:v1:'+learner+':%']);
  for(const row of rows) {
    let a:SetAttempt;
    try { a=parseAttempt(row.state_value,learner); } catch { continue; }
    await rewardCheckpoint(db,a);
  }
}

