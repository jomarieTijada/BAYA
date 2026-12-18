import { parseCheckpoint } from '../resume/checkpoint';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { DatabaseConnection } from '../../database/types';
import { parseAttempt } from '../characterActivities/assessment';

const fields = {
  module: 'lesson_id,status,completed_at,last_activity_at,updated_at',
  achievement: 'achievement_id,unlocked_at,definition_version,unlock_source,evidence_reference,notified,reward_amount,reward_attempt_id,reward_checkpoint_id',
  event: 'event_type,entity_id,occurred_at',
  stars: 'kind,source_id,attempt_id,checkpoint_id,amount,policy_version,created_at',
} as const;
type Kind = keyof typeof fields | 'assessment' | 'writing' | 'bookmark' | 'setting';
type Row = Record<string,string|number|null>;
const sources = {
  module: 'learner_progress WHERE learner_profile_id=?',
  achievement: 'learner_achievements WHERE learner_id=?',
  event: 'achievement_events WHERE learner_id=?',
};
const identifiers:Record<Kind,string[]> = {
  module:['lesson_id'],achievement:['achievement_id'],event:['event_type','entity_id'],stars:['kind','source_id'],assessment:['id'],writing:['attempt_id'],bookmark:['topicId'],setting:['key'],
};
async function collect(db:DatabaseConnection, local:string, kind:Kind, remote:string) {
  if(kind==='writing') return db.getAllAsync<Row>(`SELECT w.attempt_id,w.character_id,w.scoring_method FROM writing_attempts w JOIN activity_attempts a USING(attempt_id) WHERE a.learner_profile_id=?`,[local]);
  if(kind==='bookmark') {
    const rows=await db.getAllAsync<{state_value:string}>('SELECT state_value FROM local_app_state WHERE state_key LIKE ?',['activity_resume:'+local+':%']);
    return rows.flatMap(row=>{
      const checkpoint=parseCheckpoint(row.state_value,local);
      if(!checkpoint) return [];
      const draft=checkpoint.draft.kind==='writing'?{...checkpoint.draft,strokes:[]}:checkpoint.draft;
      return [{...checkpoint,profileId:remote,draft}];
    });
  }
  if(kind==='setting') return db.getAllAsync<Row>("SELECT state_key AS key,state_value AS value FROM local_app_state WHERE (state_key='interface_language' AND state_value IN ('en','tl')) OR (state_key='baya.storybook.intro.seen.v1' AND state_value='true')");
  if (kind==='assessment') {
    const rows = await db.getAllAsync<{state_value:string}>('SELECT state_value FROM local_app_state WHERE state_key LIKE ?',['character_assessment:v1:'+local+':%']);
    return rows.map(row => ({...parseAttempt(row.state_value,local),profileId:remote}));
  }
  if (kind==='stars') return db.getAllAsync<Row>(`SELECT t.kind,t.source_id,t.attempt_id,t.checkpoint_id,t.amount,t.policy_version,t.created_at,h.question_id,h.level,h.payload
    FROM learner_star_transactions t LEFT JOIN learner_hint_usage h ON t.id=h.transaction_id WHERE t.learner_id=? ORDER BY t.amount<0,t.id`,[local]);
  return db.getAllAsync<Row>(`SELECT ${fields[kind]} FROM ${sources[kind]}`,[local]);
}
export async function backupRecords(client:SupabaseClient,db:DatabaseConnection, local:string,remote:string, kinds:Kind[]=Object.keys(identifiers) as Kind[]) {
  const permit = await db.getFirstAsync<{state_value:string}>('SELECT state_value FROM local_app_state WHERE state_key=?',['backup.spend.'+local]);
  for (const kind of kinds) {
    for (const record of await collect(db,local,kind,remote)) {
      const key = JSON.stringify(identifiers[kind].map(k => (record as Row)[k]));
      const receipt = `backup.record.${local}.${remote}.${kind}.${key}`;
      const version = JSON.stringify(record);
      if ((await db.getFirstAsync<{state_value:string}>('SELECT state_value FROM local_app_state WHERE state_key=?',[receipt]))?.state_value===version) continue;
      const row = record as Row;
      if (kind==='stars' && row.kind==='hint' && row.policy_version===2) {
        // Credits are uploaded first. The server deduplicates by attempt and question,
        // including when a restored device retries a purchase after a lost response.
        const saved = await client.rpc('purchase_learner_hint',{
          p_expected:remote, p_attempt:row.attempt_id, p_question:row.question_id,
          p_checkpoint:row.checkpoint_id, p_payload:row.payload, p_cost:-Number(row.amount),
        });
        if (saved.error) throw saved.error;
        if (saved.data?.source_id!==row.source_id || saved.data.amount!==row.amount)
          throw Error('Missing hint backup receipt');
      } else {
        const saved = await client.rpc('backup_learning_record',{p_expected:remote,p_kind:kind,p_body:record,p_permit:permit?.state_value || ''});
        if (saved.error) throw saved.error;
      }
      await db.runAsync('INSERT OR REPLACE INTO local_app_state VALUES(?,?)',[receipt,version]);
    }
  }
}
function canonicalJSON(value:unknown):string {
  return JSON.stringify(value,(_key,item)=>item && typeof item==='object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])) : item);
}
export async function applyLearningRecord(tx:DatabaseConnection,local:string,remote:string,kind:Kind,r:Row) {
  if(kind==='writing'){
    await tx.runAsync("INSERT INTO writing_attempts(attempt_id,character_id,scoring_method,stroke_json) SELECT attempt_id,?,?,'[]' FROM activity_attempts WHERE attempt_id=? AND learner_profile_id=? ON CONFLICT(attempt_id) DO NOTHING",[r.character_id,r.scoring_method,r.attempt_id,local]);
    return;
  }
  if(kind==='bookmark'){
    const c=parseCheckpoint(JSON.stringify(r),remote);
    if(!c) throw new Error('Invalid saved checkpoint');
    const completed=await tx.getFirstAsync("SELECT 1 FROM activity_attempts WHERE learner_profile_id=? AND activity_id=? AND result_status='completed'",[local,c.topicId]);
    if(completed) return;
    const key='activity_resume:'+local+':'+c.topicId;
    const old=await tx.getFirstAsync<{state_value:string}>('SELECT state_value FROM local_app_state WHERE state_key=?',[key]);
    if(!old || (parseCheckpoint(old.state_value,local)?.savedAt??'')<c.savedAt)
      await tx.runAsync('INSERT OR REPLACE INTO local_app_state VALUES(?,?)',[key,JSON.stringify({...c,profileId:local})]);
    return;
  }
  if(kind==='setting'){
    if((r.key==='interface_language'&&['en','tl'].includes(String(r.value))) || (r.key==='baya.storybook.intro.seen.v1'&&r.value==='true'))
      await tx.runAsync('INSERT OR IGNORE INTO local_app_state VALUES(?,?)',[r.key,r.value]);
    return;
  }
  if (kind==='assessment') {
    const a=parseAttempt(JSON.stringify(r),remote);
    const key='character_assessment:v1:'+local+':'+a.id;
    const prior=await tx.getFirstAsync<{state_value:string}>('SELECT state_value FROM local_app_state WHERE state_key=?',[key]);
    if (prior) {
      const old=parseAttempt(prior.state_value,local);
      if (old.responses.some((res,i) => a.responses[i] && canonicalJSON(res)!==canonicalJSON(a.responses[i]))) throw new Error('Conflicting assessment');
      if (old.cursor>a.cursor || old.responses.length>a.responses.length || old.updatedAt>=a.updatedAt) return;
    }
    await tx.runAsync('INSERT OR REPLACE INTO local_app_state VALUES(?,?)',[key,JSON.stringify({...a,profileId:local})]);
    return;
  }
  const cols=fields[kind].split(',');
  const args=cols.map(c=>r[c]);
  const placeholders=cols.map(()=>'?').join(',');
  if(kind==='module'){
    const existing=await tx.getFirstAsync<{status:string;updated_at:string}>('SELECT status,updated_at FROM learner_progress WHERE learner_profile_id=? AND lesson_id=?',[local,r.lesson_id]);
    if(!existing) await tx.runAsync(`INSERT INTO learner_progress(learner_progress_id,learner_profile_id,${fields.module}) VALUES(lower(hex(randomblob(16))),?,${placeholders})`,[local,...args]);
    else if(existing.updated_at<String(r.updated_at) && (existing.status!=='completed'||r.status==='completed')) await tx.runAsync('UPDATE learner_progress SET status=?,completed_at=?,last_activity_at=?,updated_at=? WHERE learner_profile_id=? AND lesson_id=?',[r.status,r.completed_at,r.last_activity_at,r.updated_at,local,r.lesson_id]);
  } else {
    const table={achievement:'learner_achievements',event:'achievement_events',stars:'learner_star_transactions'}[kind];
    const constraints={achievement:'learner_id,achievement_id',event:'learner_id,event_type,entity_id',stars:'learner_id,kind,source_id'}[kind];
    // SQLite BEFORE INSERT balance triggers also fire on idempotent hint retries.
    const exists=await tx.getFirstAsync(`SELECT 1 FROM ${table} WHERE learner_id=? AND ${identifiers[kind].map(c=>c+'=?').join(' AND ')}`,[local,...identifiers[kind].map(c=>r[c])]);
    if(!exists) await tx.runAsync(`INSERT INTO ${table}(learner_id,${fields[kind]}) VALUES(?,${placeholders}) ON CONFLICT(${constraints}) DO NOTHING`,[local,...args]);
    if(kind==='stars' && r.kind==='hint' && r.question_id) await tx.runAsync(`INSERT INTO learner_hint_usage(transaction_id,learner_id,attempt_id,question_id,level,payload)
      SELECT id,learner_id,attempt_id,?,?,? FROM learner_star_transactions WHERE learner_id=? AND kind='hint' AND source_id=?
      ON CONFLICT(learner_id,attempt_id,question_id) DO NOTHING`,[r.question_id,r.level,r.payload,local,r.source_id]);
  }
}
async function restoreKind(client:SupabaseClient,db:DatabaseConnection,local:string,remote:string,kind:Kind) {
  if (!db.withTransactionAsync) throw new Error('Recovery requires transactions.');
  // Apply credits first so the local balance check can accept historical purchases.
  for(const debitPass of kind==='stars'?[false,true]:[false]){
    let cursor='';
    while(true){
      const result=await client.rpc('restore_learning_records',{p_expected:remote,p_kind:kind,p_after:cursor});
      if(result.error) throw result.error;
      const rows:{record_key:string;body:Row}[]=result.data;
      await db.withTransactionAsync(async tx=>{
        for(const {body} of rows) if(kind!=='stars'||(Number(body.amount)<0)===debitPass) await applyLearningRecord(tx,local,remote,kind,body);
      });
      if(rows.length<100) break;
      cursor=rows[rows.length-1].record_key;
    }
  }
}

export async function restoreRecords(client:SupabaseClient,db:DatabaseConnection,local:string,remote:string) {
  for(const kind of ['stars','achievement','event','assessment','module','bookmark','writing','setting'] as Kind[]) {
    await restoreKind(client,db,local,remote,kind);
  }
}
