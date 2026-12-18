import { backfillRewards } from '../rewards/awards';
import { secureId } from '../secureId';
import { backupRecords, restoreRecords } from './learningRecordBackup';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getReadyDatabase } from '../../database/lifecycle';

type Attempt = {
  attempt_id:string; activity_id:string; result_status:string; recognized_result:string|null;
  confidence_value:number|null; feedback_code:string|null; attempted_at:string;
};
const columns = 'attempt_id,activity_id,result_status,recognized_result,confidence_value,feedback_code,attempted_at';
const ackPrefix = (local:string,remote:string) => `backup.ack.${local}.${remote}.`;
const ownerKey = (local:string) => `backup.owner.${local}`;

export async function enableAttemptBackup(local:string, remote:string) {
  const db = await getReadyDatabase();
  await db.runAsync('INSERT OR REPLACE INTO local_app_state(state_key,state_value) VALUES(?,?)',[ownerKey(local),remote]);
}

export async function uploadSavedAttempts(client:SupabaseClient, local:string) {
  const db = await getReadyDatabase();
  const owner = await db.getFirstAsync<{state_value:string}>('SELECT state_value FROM local_app_state WHERE state_key=?',[ownerKey(local)]);
  if (!owner) return;
  const profile=await db.getFirstAsync<{display_name:string;updated_at:string}>('SELECT display_name,updated_at FROM profiles WHERE profile_id=?',[local]);
  const key='backup.profile.'+local;
  const previous=await db.getFirstAsync<{state_value:string}>('SELECT state_value FROM local_app_state WHERE state_key=?',[key]);
  if(profile){
    const prior=previous?JSON.parse(previous.state_value):null;
    const remote=await client.rpc('backup_learner_name',{p_expected:owner.state_value,p_revision:prior?.revision??0,
      p_name:prior?.display_name===profile.display_name?null:profile.display_name});
    if(remote.error) throw remote.error;
    if(!db.withTransactionAsync) throw new Error('Profile sync requires a transaction.');
    await db.withTransactionAsync(async tx=>{
      await tx.runAsync('UPDATE profiles SET display_name=? WHERE profile_id=? AND display_name=? AND updated_at=?',[remote.data.display_name,local,profile.display_name,profile.updated_at]);
      await tx.runAsync('INSERT OR REPLACE INTO local_app_state VALUES(?,?)',[key,JSON.stringify(remote.data)]);
    });
  }
  const prefix = ackPrefix(local,owner.state_value);
  while (true) {
    const rows = await db.getAllAsync<Attempt>(`SELECT ${columns} FROM activity_attempts a WHERE learner_profile_id=?
      AND NOT EXISTS(SELECT 1 FROM local_app_state WHERE state_key=? || a.attempt_id) ORDER BY attempt_id LIMIT 100`,[local,prefix]);
    if (!rows.length) break;
    const result = await client.rpc('backup_learner_attempts',{p_expected:owner.state_value,p_rows:rows});
    if (result.error) throw result.error;
    if (result.data!==rows.length || !db.withTransactionAsync) throw new Error('Missing backup acknowledgement');
    await db.withTransactionAsync(async tx => {
      for (const row of rows) await tx.runAsync('INSERT OR IGNORE INTO local_app_state VALUES(?,?)',[prefix+row.attempt_id,'1']);
    });
  }
  await backupRecords(client,db,local,owner.state_value);
  await restoreSavedAttempts(client,local,owner.state_value);
  await db.runAsync('INSERT OR REPLACE INTO local_app_state VALUES(?,?)',['backup.last.'+local,new Date().toISOString()]);
}

export async function restoreSavedAttempts(client:SupabaseClient, local:string, remote:string) {
  const db = await getReadyDatabase();
  if (!db.withTransactionAsync) throw new Error('Restore requires transactions.');
  let cursor = '';
  while (true) {
    const result = await client.rpc('restore_learner_attempts',{p_after:cursor,p_expected:remote});
    if (result.error) throw result.error;
    const rows:Attempt[] = result.data;
    if (!Array.isArray(rows)) throw new Error('Invalid backup response');
    await db.withTransactionAsync(async tx => {
      for (const row of rows) {
        await tx.runAsync(`INSERT INTO activity_attempts(learner_profile_id,${columns})
          VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(attempt_id) DO NOTHING`,[local,row.attempt_id,row.activity_id,row.result_status,
          row.recognized_result,row.confidence_value,row.feedback_code,row.attempted_at]);
        const existing = await tx.getFirstAsync<{learner_profile_id:string}>('SELECT learner_profile_id FROM activity_attempts WHERE attempt_id=?',[row.attempt_id]);
        if (existing?.learner_profile_id !== local) throw new Error('Attempt belongs to another learner');
        await tx.runAsync('INSERT OR IGNORE INTO local_app_state VALUES(?,?)',[ackPrefix(local,remote)+row.attempt_id,'1']);
      }
    });
    if (rows.length<100) break;
    cursor=rows[rows.length-1].attempt_id;
  }
  await restoreRecords(client,db,local,remote);
  await db.withTransactionAsync(tx => backfillRewards(tx,local));
}

export async function registerSpendingInstallation(client:SupabaseClient, local:string) {
  const db=await getReadyDatabase();
  const key='backup.spend.'+local;
  const prior=await db.getFirstAsync<{state_value:string}>('SELECT state_value FROM local_app_state WHERE state_key=?',[key]);
  if (!prior) await db.runAsync('INSERT OR IGNORE INTO local_app_state VALUES(?,?)',[key,secureId()]);
  const token=(await db.getFirstAsync<{state_value:string}>('SELECT state_value FROM local_app_state WHERE state_key=?',[key]))!.state_value;
  const result=await client.rpc('claim_spending_installation',{p_token:token});
  if(result.error) throw result.error;
  await db.runAsync('INSERT OR REPLACE INTO local_app_state VALUES(?,?)',['backup.spendAllowed.'+local,result.data===true?'1':'0']);
}
