import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const db = new PGlite();
const owner = '00000000-0000-4000-8000-000000000001';
try {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA baya_private;
    CREATE FUNCTION baya_private.own_profile() RETURNS uuid LANGUAGE sql AS $$ SELECT '${owner}'::uuid $$;
    CREATE TABLE baya_private.learner_recovery(profile_id uuid PRIMARY KEY);
    INSERT INTO baya_private.learner_recovery VALUES('${owner}');`);
  for (const name of ['202611290011_learning_record_backup','202612080001_performance_rewards']) {
    await db.exec(await readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
  }
  await db.exec('SET ROLE authenticated');
  const credit = body => db.query('SELECT public.backup_learning_record($1,$2,$3,$4)',[owner,'stars',body,'']);
  const balance = async () => {
    const {rows}=await db.query("SELECT public.restore_learning_records($1,'stars','') AS receipts",[owner]);
    return rows[0].receipts.reduce((sum,r)=>sum+r.body.amount,0);
  };
  const spend = (question,level,cost) => db.query('SELECT public.purchase_learner_hint($1,$2,$3,$4,$5,$6)',[
    owner,'practice-attempt',question,question.startsWith('character-4-')?'checkpoint-v1-topic-3-2':'checkpoint-v1-topic-2-1',JSON.stringify({level,en:'Hint',tl:'Pahiwatig'}),cost]);
  const start={kind:'achievement',source_id:'wallet:opening',amount:20,policy_version:2};
  await credit(start);await credit(start);assert.equal(await balance(),20);
  const activity='checkpoint-v1-topic-2-1';
  for(const level of [0,1,2,0,2]){
    await credit({kind:'checkpoint',source_id:activity+':'+level,checkpoint_id:activity,amount:level?5:10,policy_version:2});
  }
  assert.equal(await balance(),40);
  await assert.rejects(credit({...start,source_id:'other-wallet'}));
  await assert.rejects(credit({...start,kind:'pass'}));
  await assert.rejects(spend('character-2-q-01','answer-revealed',5));
  await spend('character-2-q-01','answer-revealed',10);
  await spend('character-2-q-01','answer-revealed',10);
  await spend('character-4-q-02','clue',5);
  assert.equal(await balance(),25);
  await credit({kind:'checkpoint',source_id:activity+':3',checkpoint_id:activity,amount:5,policy_version:2});
  for(const question of ['character-2-q-03','character-2-q-04','character-2-q-05']) await spend(question,'answer-revealed',10);
  await assert.rejects(spend('character-2-q-06','answer-revealed',10),/insufficient_coins/);
  assert.equal(await balance(),0);
  console.log('PASS cloud coin migration, duplicate milestone sync, hint replay, price and balance checks');
} finally {await db.close();}
