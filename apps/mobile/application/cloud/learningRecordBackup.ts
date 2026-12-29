import { appState, assessmentPrefix, resumeKey } from '../../data/database/repositories/appStateRepository';
import * as records from '../../data/database/repositories/learningRecordRepository';
import { parseCheckpoint } from '../resume/checkpoint';
import type { CloudGateway } from '../../data/cloud/gateway';
import type { DatabaseConnection } from '../../data/database/types';
import { parseAttempt } from '../characterActivities/assessment';

type Kind = records.Kind;
type Row = records.Row;
const { identifiers } = records;

async function collect(db:DatabaseConnection, local:string, kind:Kind, remote:string) {
  if (kind === 'bookmark') {
    const rows = await appState.list(db, 'activity_resume:' + local + ':');
    return rows.flatMap(row=>{
      const checkpoint=parseCheckpoint(row.state_value,local);
      if(!checkpoint) return [];
      const draft=checkpoint.draft.kind==='writing'?{...checkpoint.draft,strokes:[]}:checkpoint.draft;
      return [{...checkpoint,profileId:remote,draft}];
    });
  }
  if (kind === 'assessment') {
    const rows = await appState.list(db, assessmentPrefix(local));
    return rows.map(row => ({...parseAttempt(row.state_value,local),profileId:remote}));
  }
  return records.readRecords(db, local, kind);
}

export async function backupRecords(client:CloudGateway,db:DatabaseConnection, local:string,remote:string, kinds:Kind[]=Object.keys(identifiers) as Kind[]) {
  const permit = await appState.read(db, 'backup.spend.' + local);
  for (const kind of kinds) {
    for (const record of await collect(db,local,kind,remote)) {
      const key = JSON.stringify(identifiers[kind].map(k => (record as Row)[k]));
      const receipt = `backup.record.${local}.${remote}.${kind}.${key}`;
      const version = JSON.stringify(record);
      if (await appState.read(db, receipt) === version) continue;
      const row = record as Row;
      if (kind==='stars' && row.kind==='hint' && row.policy_version===2) {
        const saved = await client.purchaseHint(remote, row, -Number(row.amount));
        if (saved.error) throw saved.error;
        if (saved.data?.source_id!==row.source_id || saved.data.amount!==row.amount)
          throw Error('Missing hint backup receipt');
      } else {
        const saved = await client.uploadRecord(remote, kind, record, permit || '');
        if (saved.error) throw saved.error;
      }
      await appState.replace(db, receipt, version);
    }
  }
}

function canonicalJSON(value:unknown):string {
  return JSON.stringify(value,(_key,item)=>item && typeof item==='object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])) : item);
}

export async function applyLearningRecord(tx:DatabaseConnection,local:string,remote:string,kind:Kind,r:Row) {
  if(kind==='writing'){
    await records.insertWriting(tx, local, r);
    return;
  }
  if(kind==='bookmark'){
    const c=parseCheckpoint(JSON.stringify(r),remote);
    if(!c) throw new Error('Invalid saved checkpoint');
    if (await records.isCompleted(tx, local, c.topicId)) return;
    const key = resumeKey(local, c.topicId);
    const old = await appState.read(tx, key);
    if (old === undefined || (parseCheckpoint(old, local)?.savedAt ?? '') < c.savedAt)
      await appState.replace(tx, key, JSON.stringify({ ...c, profileId: local }));
    return;
  }
  if(kind==='setting'){
    if((r.key==='interface_language'&&['en','tl'].includes(String(r.value))) || (r.key==='baya.storybook.intro.seen.v1'&&r.value==='true'))
      await appState.insertMissing(tx, r.key, r.value);
    return;
  }
  if (kind==='assessment') {
    const a=parseAttempt(JSON.stringify(r),remote);
    const key = assessmentPrefix(local) + a.id;
    const prior = await appState.read(tx, key);
    if (prior !== undefined) {
      const old = parseAttempt(prior, local);
      if (old.responses.some((res,i) => a.responses[i] && canonicalJSON(res)!==canonicalJSON(a.responses[i]))) throw new Error('Conflicting assessment');
      if (old.cursor>a.cursor || old.responses.length>a.responses.length || old.updatedAt>=a.updatedAt) return;
    }
    await appState.replace(tx, key, JSON.stringify({ ...a, profileId: local }));
    return;
  }
  if (kind === 'module') {
    const existing = await records.storedProgress(tx, local, r.lesson_id);
    if (existing) {
      if (existing.updated_at < String(r.updated_at) && (existing.status !== 'completed' || r.status === 'completed'))
        await records.updateProgress(tx, local, r);
      return;
    }
  }
  await records.insertRecord(tx, local, kind, r);
}

async function restoreKind(client:CloudGateway,db:DatabaseConnection,local:string,remote:string,kind:Kind) {
  if (!db.withTransactionAsync) throw new Error('Recovery requires transactions.');
  for(const debitPass of kind==='stars'?[false,true]:[false]){
    let cursor='';
    while(true){
      const result=await client.readRecords(remote, kind, cursor);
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

export async function restoreRecords(client:CloudGateway,db:DatabaseConnection,local:string,remote:string) {
  for(const kind of ['stars','achievement','event','assessment','module','bookmark','writing','setting'] as Kind[]) {
    await restoreKind(client,db,local,remote,kind);
  }
}
