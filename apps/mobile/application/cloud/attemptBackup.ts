import { attemptBackupRepository as attempts, type Attempt } from '../../data/database/repositories/attemptBackupRepository';
import { appState } from '../../data/database/repositories/appStateRepository';
import { backfillRewards } from '../rewards/awards';
import { secureId } from '../secureId';
import { backupRecords, restoreRecords } from './learningRecordBackup';
import type { CloudGateway } from '../../data/cloud/gateway';
import { getReadyDatabase } from '../services/localDatabase';

const ackPrefix = (local:string,remote:string) => `backup.ack.${local}.${remote}.`;
const ownerKey = (local:string) => `backup.owner.${local}`;

export async function enableAttemptBackup(local:string, remote:string) {
  const db = await getReadyDatabase();
  await appState.replace(db, ownerKey(local), remote);
}

export async function uploadSavedAttempts(client:CloudGateway, local:string) {
  const db = await getReadyDatabase();
  const owner = await appState.read(db, ownerKey(local));
  if (owner === undefined) return;
  const profile = await attempts.profile(db, local);
  const key = 'backup.profile.' + local;
  const previous = await appState.read(db, key);
  if(profile){
    const prior=previous?JSON.parse(previous):null;
    const remote=await client.uploadName(owner, prior?.revision ?? 0,
      prior?.display_name === profile.display_name ? null : profile.display_name);
    if(remote.error) throw remote.error;
    if(!db.withTransactionAsync) throw new Error('Profile sync requires a transaction.');
    await db.withTransactionAsync(async tx=>{
      await attempts.updateName(tx, local, remote.data.display_name, profile);
      await appState.replace(tx, key, JSON.stringify(remote.data));
    });
  }
  const prefix = ackPrefix(local,owner);
  while (true) {
    const rows = await attempts.pending(db, local, prefix);
    if (!rows.length) break;
    const result = await client.uploadAttempts(owner, rows);
    if (result.error) throw result.error;
    if (result.data!==rows.length || !db.withTransactionAsync) throw new Error('Missing backup acknowledgement');
    await db.withTransactionAsync(async tx => {
      for (const row of rows) await appState.insertMissing(tx, prefix + row.attempt_id, '1');
    });
  }
  await backupRecords(client,db,local,owner);
  await restoreSavedAttempts(client,local,owner);
  await appState.replace(db, 'backup.last.' + local, new Date().toISOString());
}

export async function restoreSavedAttempts(client:CloudGateway, local:string, remote:string) {
  const db = await getReadyDatabase();
  if (!db.withTransactionAsync) throw new Error('Restore requires transactions.');
  let cursor = '';
  while (true) {
    const result = await client.readAttempts(remote, cursor);
    if (result.error) throw result.error;
    const rows:Attempt[] = result.data;
    if (!Array.isArray(rows)) throw new Error('Invalid backup response');
    await db.withTransactionAsync(async tx => {
      for (const row of rows) {
        const owner = await attempts.restore(tx, local, row);
        if (owner !== local) throw new Error('Attempt belongs to another learner');
        await appState.insertMissing(tx, ackPrefix(local, remote) + row.attempt_id, '1');
      }
    });
    if (rows.length<100) break;
    cursor=rows[rows.length-1].attempt_id;
  }
  await restoreRecords(client,db,local,remote);
  await db.withTransactionAsync(tx => backfillRewards(tx,local));
}

export async function registerSpendingInstallation(client:CloudGateway, local:string) {
  const db=await getReadyDatabase();
  const key='backup.spend.'+local;
  const prior = await appState.read(db, key);
  if (prior === undefined) await appState.insertMissing(db, key, secureId());
  const token = await appState.read(db, key);
  if (token === undefined) throw new Error('Missing spending installation');
  const result=await client.claimInstallation(token);
  if(result.error) throw result.error;
  await appState.replace(db, 'backup.spendAllowed.' + local, result.data === true ? '1' : '0');
}
