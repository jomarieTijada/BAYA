import type { DatabaseConnection } from '../types';

const fields = {
  module: 'lesson_id,status,completed_at,last_activity_at,updated_at',
  achievement: 'achievement_id,unlocked_at,definition_version,unlock_source,evidence_reference,notified,reward_amount,reward_attempt_id,reward_checkpoint_id',
  event: 'event_type,entity_id,occurred_at',
  stars: 'kind,source_id,attempt_id,checkpoint_id,amount,policy_version,created_at',
} as const;
export type Kind = keyof typeof fields | 'assessment' | 'writing' | 'bookmark' | 'setting';
export type Row = Record<string,string|number|null>;
const sources = {
  module: 'learner_progress WHERE learner_profile_id=?',
  achievement: 'learner_achievements WHERE learner_id=?',
  event: 'achievement_events WHERE learner_id=?',
};
export const identifiers:Record<Kind,string[]> = {
  module:['lesson_id'],achievement:['achievement_id'],event:['event_type','entity_id'],stars:['kind','source_id'],assessment:['id'],writing:['attempt_id'],bookmark:['topicId'],setting:['key'],
};

export function readRecords(db: DatabaseConnection, local: string, kind: Exclude<Kind, 'bookmark' | 'assessment'>) {
  if(kind==='writing') return db.getAllAsync<Row>(`SELECT w.attempt_id,w.character_id,w.scoring_method FROM writing_attempts w JOIN activity_attempts a USING(attempt_id) WHERE a.learner_profile_id=?`,[local]);
  if(kind==='setting') return db.getAllAsync<Row>("SELECT state_key AS key,state_value AS value FROM local_app_state WHERE (state_key='interface_language' AND state_value IN ('en','tl')) OR (state_key='baya.storybook.intro.seen.v1' AND state_value='true')");
  if (kind==='stars') return db.getAllAsync<Row>(`SELECT t.kind,t.source_id,t.attempt_id,t.checkpoint_id,t.amount,t.policy_version,t.created_at,h.question_id,h.level,h.payload
    FROM learner_star_transactions t LEFT JOIN learner_hint_usage h ON t.id=h.transaction_id WHERE t.learner_id=? ORDER BY t.amount<0,t.id`,[local]);
  return db.getAllAsync<Row>(`SELECT ${fields[kind]} FROM ${sources[kind]}`,[local]);
}

export function storedProgress(tx: DatabaseConnection, local: string, lesson: Row[string]) {
  return tx.getFirstAsync<{ status: string; updated_at: string }>(
    'SELECT status,updated_at FROM learner_progress WHERE learner_profile_id=? AND lesson_id=?', [local, lesson]);
}

export async function updateProgress(tx: DatabaseConnection, local: string, r: Row) {
  await tx.runAsync('UPDATE learner_progress SET status=?,completed_at=?,last_activity_at=?,updated_at=? WHERE learner_profile_id=? AND lesson_id=?',[r.status,r.completed_at,r.last_activity_at,r.updated_at,local,r.lesson_id]);
}

export function isCompleted(tx: DatabaseConnection, local: string, topicId: string) {
  return tx.getFirstAsync("SELECT 1 FROM activity_attempts WHERE learner_profile_id=? AND activity_id=? AND result_status='completed'", [local, topicId]);
}

export async function insertWriting(tx: DatabaseConnection, local: string, r: Row) {
    await tx.runAsync("INSERT INTO writing_attempts(attempt_id,character_id,scoring_method,stroke_json) SELECT attempt_id,?,?,'[]' FROM activity_attempts WHERE attempt_id=? AND learner_profile_id=? ON CONFLICT(attempt_id) DO NOTHING",[r.character_id,r.scoring_method,r.attempt_id,local]);
}

export async function insertRecord(tx: DatabaseConnection, local: string, kind: keyof typeof fields, r: Row) {
  const cols=fields[kind].split(',');
  const args=cols.map(c=>r[c]);
  const placeholders=cols.map(()=>'?').join(',');
  if(kind==='module'){
    await tx.runAsync(`INSERT INTO learner_progress(learner_progress_id,learner_profile_id,${fields.module}) VALUES(lower(hex(randomblob(16))),?,${placeholders})`,[local,...args]);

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
