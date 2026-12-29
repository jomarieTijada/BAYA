import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { verifyProgressGateway } from './testing/progress-gateway.mjs';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const db = new PGlite();
let checks=0;
const check=(v,m)=>{assert.ok(v,m);checks++;};
const scalar=async(sql,params=[])=>(await db.query(sql,params)).rows[0].value;
const denied=async(sql,params=[],code='42501')=>{await assert.rejects(()=>db.query(sql,params),e=>e.code===code);checks++;};
const user=async(id)=>db.exec(`reset role; set request.jwt.claim.sub='${id}'; set role authenticated;`);
const mentor='00000000-0000-4000-8000-000000000001', other='00000000-0000-4000-8000-000000000002', learner='00000000-0000-4000-8000-000000000003';
try {
 await db.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}',is_anonymous boolean default false,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema public,auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`);
 for(const migration of ['202610210001_baya_cloud.sql','202610210002_learning_progress.sql','202611300003_kudlit_progress.sql']) await db.exec(await readFile(new URL('../supabase/migrations/'+migration,import.meta.url),'utf8'));
 // Load the evaluated manifest, including entries produced by characterForms.map.
 // This fixture uses the 202611300003 schema, which predates six local topics.
 const bundle = await build({
   entryPoints: [fileURLToPath(new URL('../apps/mobile/content/approvedCurriculum.ts',import.meta.url))],
   bundle: true, format: 'esm', platform: 'node', write: false,
 });
 const { approvedCurriculum } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
 const extensions = new Set(['topic-kudlit-intro','topic-pangkaltas-intro','topic-kudlit-virama','topic-3-3','topic-3-4','topic-3-5']);
 const manifest = approvedCurriculum.flatMap(module => [module, ...module.topics])
   .filter(entry => !extensions.has(entry.id)).map(({id, title}) => ({key:id, title}));
 // Verify both the current display names and the original names for the same keys.
 for (const [key, current, archived] of [
   ['module-3', 'Assessment', 'Pagsusulat ng Baybayin'],
   ['topic-kudlit-upper', 'Kudlit sa Itaas (E/I)', 'Kudlit sa Itaas'],
   ['topic-kudlit-lower', 'Kudlit sa Ibaba (O/U)', 'Kudlit sa Ibaba'],
 ]) {
   const entry = manifest.find(item => item.key === key);
   assert.equal(entry.title, current);
   entry.title = archived;
 }
 const actual=(await db.query(`select source_key as key,title from public.lessons union all select source_key as key,title from public.activities`)).rows;
 assert.deepEqual(actual.sort((a,b)=>a.key.localeCompare(b.key)),manifest.sort((a,b)=>a.key.localeCompare(b.key)));checks++;
 await db.exec(`insert into auth.users(id,is_anonymous,email_confirmed_at) values ('${mentor}',false,now()),('${other}',false,now()),('${learner}',true,null);`);
 await user(mentor);
 const w=await scalar(`select public.create_workspace('Progress class') as value`);
 await user(learner);
 await denied(`select public.sync_learning_progress('version-baya-modules-1-to-3-v1','Learner','[]')`,[],'P0001');
 const joined=await scalar(`select public.join_workspace('${w.workspace_code}') as value`);
 const profile=joined.membership.learner_profile_id;
 await user(mentor);
 const before=await scalar(`select public.get_progress_dashboard($1) as value`,[w.workspace_id]);
 check(before.learners[0].percentage===null,'Never synced is not zero percent');
 check(before.learnerCount===1 && before.learners[0].totalTopics===11,'Actual membership and canonical topic counts');
 await denied(`select public.sync_learning_progress('version-baya-modules-1-to-3-v1','Mentor','[]')`);
 await user(learner);
 const sync=completed=>scalar(`select public.sync_learning_progress('version-baya-modules-1-to-3-v1','Learner Name',$1::jsonb) as value`,[JSON.stringify(completed)]);
 await denied(`select public.sync_learning_progress('bad-version','Learner','[]')`,[],'22023');
 await denied(`select public.sync_learning_progress('version-baya-modules-1-to-3-v1','Learner','[{"topicKey":"fake","completedAt":"2026-01-01"}]')`,[],'22023');
 check(await scalar(`select last_synced_at as value from public.workspace_memberships where learner_profile_id='${profile}'`)===null,'Failed sync does not change receipt');
 const one={topicKey:'topic-1-1',completedAt:'2026-01-01T00:00:00Z'};
 await denied(`select public.sync_learning_progress('version-baya-modules-1-to-3-v1','Learner',$1::jsonb)`,[JSON.stringify([one,{...one,topicKey:'invalid-topic'}])],'22023');
 check(await scalar(`select count(*)::int as value from public.activity_attempts`)===0,'Invalid batch rolls back earlier inserts atomically');
 check(!!(await sync([one])).syncedAt,'Server returns a sync receipt');
 await sync([one]);
 check(await scalar(`select count(*)::int as value from public.activity_attempts`)===1,'Retry does not duplicate completion');
 await sync([]);
 check(await scalar(`select count(*)::int as value from public.activity_attempts`)===1,'Stale snapshot cannot remove completion');
 await verifyProgressGateway({ user, scalar, learner, mentor, workspace: w.workspace_id, topic: one });
 await user(learner);
 await denied(`insert into public.activity_attempts(learner_profile_id,activity_id,result_status) values('${profile}','30000000-0000-4000-8000-000000000102','completed')`);
 await user(mentor);
 const dashboard=await scalar(`select public.get_progress_dashboard($1) as value`,[w.workspace_id]);
 check(dashboard.learners[0].percentage===9,'Percentage is one of eleven topics');
 check(dashboard.learners[0].displayName==='Learner Name','Synced learner name used');
 check(dashboard.learners[0].currentTopic==='Baybayin: Isang Silabaryo (Pantigan)','Next canonical topic');
 const detail=await scalar(`select public.get_learner_progress($1,$2) as value`,[w.workspace_id,profile]);
 check(detail.topics.length===11 && !!detail.topics[0].completedAt && detail.topics[1].completedAt===null,'Detail shows actual completion per topic');
 await user(other);
 await denied(`select public.get_progress_dashboard($1)`,[w.workspace_id]);
 await denied(`select public.get_learner_progress($1,$2)`,[w.workspace_id,profile]);
 await user(learner);
 const all=manifest.filter(x=>x.key.startsWith('topic')).map(x=>({topicKey:x.key,completedAt:'2026-01-02T00:00:00Z'}));
 await sync(all);
 check(await scalar(`select count(*)::int as value from public.learner_progress where status='completed'`)===4,'All modules derived from completed topics');
 await user(mentor);
 check((await scalar(`select public.get_progress_dashboard($1) as value`,[w.workspace_id])).learners[0].percentage===100,'Full completion is 100 percent');
 check((await scalar(`select public.get_progress_dashboard($1,50) as value`,[w.workspace_id])).learners.length===0,'Pagination bounded');
 await db.exec(`reset role;
 insert into auth.users(id,is_anonymous) select ('99999999-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,true from generate_series(1,50) n;
 insert into public.workspace_memberships(learner_profile_id,workspace_id) select profile_id,'${w.workspace_id}' from public.profiles where auth_user_id::text like '99999999-%';`);
 await user(mentor);
 const page=await scalar(`select public.get_progress_dashboard($1) as value`,[w.workspace_id]);
 check(page.learners.length===50 && page.learnerCount===51 && page.nextOffset===50,'Large classes paginate at 50');
 const page2=await scalar(`select public.get_progress_dashboard($1,50) as value`,[w.workspace_id]);
 check(page2.learners.length===1 && page2.nextOffset===null && !page.learners.some(l=>l.profileId===page2.learners[0].profileId),'Pagination does not duplicate learners');
 await db.exec(`reset role; update public.workspaces set status='archived';`);
 await user(learner);
 await denied(`select public.sync_learning_progress('version-baya-modules-1-to-3-v1','Learner','[]')`,[],'P0001');
 await user(mentor);
 await denied(`select public.get_progress_dashboard($1)`,[w.workspace_id],'P0001');
 await db.exec(`reset role; update public.workspaces set status='active';`);
 await db.exec('reset role; update public.workspace_memberships set is_active=false;');
 await user(mentor);
 await denied(`select public.get_learner_progress($1,$2)`,[w.workspace_id,profile]);
 await user(learner);
 await denied(`select public.sync_learning_progress('version-baya-modules-1-to-3-v1','Learner','[]')`,[],'P0001');
 await db.exec('reset role; set role anon;');
 await denied(`select public.get_progress_dashboard($1)`,[w.workspace_id]);
 console.log(`PASS: ${checks} curriculum mapping, progress synchronization and dashboard access assertions.`);
} finally {await db.close();}
