// Isolated PostgreSQL/WASM security tests; no hosted data or credentials.
// Uses the repository's existing PGlite development dependency.
import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const db = new PGlite();
let checks = 0;
const check = (value, message) => { assert.ok(value, message); checks++; console.log(`PASS ${message}`); };
await db.exec(`create role service_role; create role anon; create role authenticated; create schema auth;
create table auth.users(id uuid primary key,is_anonymous boolean,email_confirmed_at timestamptz,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select '{"amr":[{"method":"otp"}]}'::jsonb$$;
grant usage on schema public,auth to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;`);
const migration = '202610250005_workspace_join_requests.sql';
const migrations = (await readdir('supabase/migrations')).filter(f => f.endsWith('.sql')).sort();
for (const file of migrations.filter(f => f < migration)) {
  await db.exec(await readFile(`supabase/migrations/${file}`, 'utf8'));
}
const ids = ['10000000-1111-4111-8111-000000000001','10000000-1111-4111-8111-000000000002','10000000-1111-4111-8111-000000000003','10000000-1111-4111-8111-000000000004'];
for (let i = 0; i < ids.length; i++) await db.query('insert into auth.users values($1,$2,$3,$4)', [ids[i], i >= 2, (() => {
  if (i < 2) {
    return new Date().toISOString();
  } else {
    return null;
  }
})(), JSON.stringify({ display_name: `Test ${i}` })]);
const profiles = (await db.query('select auth_user_id,profile_id from public.profiles')).rows;
const profile = i => profiles.find(p => p.auth_user_id === ids[i]).profile_id;
async function as(i, sql, args = []) {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [(() => {
    if (i === null) {
      return '';
    } else {
      return ids[i];
    }
  })()]);
  await db.exec(`set role ${(() => {
    if (i === null) {
      return 'anon';
    } else {
      return 'authenticated';
    }
  })()}`);
  try { return (await db.query(sql, args)).rows; } finally { await db.exec('reset role'); }
}
async function denied(i, sql, args, label, code = '42501') {
  let error; try { await as(i, sql, args); } catch (e) { error = e; }
  check(error?.code === code, `${label} (${error?.code})`);
}
const scalar = rows => rows[0].result;
const legacyWorkspace = scalar(await as(0, "select public.create_workspace('Existing approved workspace') as result"));
const legacyMember = scalar(await as(2, 'select public.join_workspace($1) as result', [legacyWorkspace.workspace_code])).membership;
for (const file of migrations.filter(f => f >= migration)) {
  await db.exec(await readFile(`supabase/migrations/${file}`, 'utf8'));
}
await db.exec("alter table auth.users add column raw_app_meta_data jsonb, add column email text, add column encrypted_password text;");
await db.query('update auth.users set is_anonymous=false,email_confirmed_at=now() where id in ($1,$2)', ids.slice(2));
check((await db.query('select membership_id from public.workspace_memberships where membership_id=$1', [legacyMember.membership_id])).rows.length === 1, 'Migration preserves existing approved membership');
check(scalar(await as(0, 'select public.get_workspace_details($1) result',
  [legacyWorkspace.workspace_id])).visibility === 'private', 'Legacy workspace migrated privately');
// Keep this legacy workspace archived so it does not authorize pending-only sync tests.
await as(0, 'select public.update_workspace($1,$2,$3)', [legacyWorkspace.workspace_id, 'Existing approved workspace', 'archived']);
const w = scalar(await as(0, "select public.create_workspace('Approval test') as result"));
const code = w.workspace_code;
await denied(null, 'select public.request_workspace_join($1)', [code], 'Unauthenticated join denied');
await denied(0, 'select public.request_workspace_join($1)', [code], 'Mentor cannot join as learner');
await denied(2, 'select public.request_workspace_join($1)', ['BAYA-000000000000'], 'Unknown code rejected', '22023');
const pending = scalar(await as(2, 'select public.request_workspace_join($1) as result', [` ${code.toLowerCase()} `]));
check(pending.kind === 'request_submitted' && pending.request.status === 'pending', 'Normalized code creates pending request');
const request = pending.request.request_id;
check((await db.query('select * from public.workspace_memberships where workspace_id=$1', [w.workspace_id])).rows.length === 0, 'Pending request creates no membership');
check(scalar(await as(2, 'select public.request_workspace_join($1) as result', [code])).kind === 'already_pending', 'Retry deduplicates pending request');
check((await db.query('select * from public.workspace_join_requests')).rows.length === 1, 'Exactly one pending row');
await denied(2, 'update public.workspace_join_requests set status=$1 where request_id=$2', ['approved', request], 'Learner cannot self-approve');
await denied(2, 'insert into public.workspace_join_requests(workspace_id,learner_profile_id) values($1,$2)', [w.workspace_id, profile(3)], 'Learner cannot impersonate another profile');
await denied(2, 'insert into public.workspace_memberships(workspace_id,learner_profile_id) values($1,$2)', [w.workspace_id, profile(2)], 'Direct active membership insert denied');
await denied(2, 'select public.review_workspace_join_request($1,$2)', [request, 'approved'], 'Learner approval RPC denied');
await denied(1, 'select public.review_workspace_join_request($1,$2)', [request, 'approved'], 'Unrelated mentor approval denied');
await denied(1, 'select public.list_workspace_join_requests($1)', [w.workspace_id], 'Unrelated mentor listing denied');
check((await as(1, 'select * from public.workspace_join_requests')).length === 0, 'Unrelated mentor RLS hides requests');
check((await as(3, 'select * from public.workspace_join_requests')).length === 0, 'Other learner RLS hides requests');
check((await as(3, 'select * from public.profiles where profile_id=$1', [profile(2)])).length === 0, 'Other learner cannot resolve another cloud profile by UUID');
await denied(2, 'update public.profiles set role=$1 where profile_id=$2', ['mentor', profile(2)], 'Learner cannot promote own role');
check((await as(2, 'select * from public.workspaces where workspace_id=$1', [w.workspace_id])).length === 0, 'Pending learner cannot read private workspace');
await denied(2, 'select public.sync_learning_progress($1,$2,$3)', ['version-baya-modules-1-to-3-v1', 'Test learner', '[]'], 'Pending learner cannot sync', 'P0001');
const counts = scalar(await as(0, 'select public.list_owned_workspaces() as result')).find(row => row.workspace_id === w.workspace_id);
check(counts.pendingCount === 1 && counts.learnerCount === 0, 'Pending and active counts separate');
check(scalar(await as(0, 'select public.get_progress_dashboard($1) as result', [w.workspace_id])).learners.length === 0, 'Results exclude pending learners');
await denied(1, 'select public.get_progress_dashboard($1)', [w.workspace_id], 'Unrelated mentor cannot retrieve results');
await denied(null, 'select public.get_progress_dashboard($1)', [w.workspace_id], 'Signed-out user cannot retrieve results');
const approved = scalar(await as(0, 'select public.review_workspace_join_request($1,$2) as result', [request, 'approved']));
check(approved.request.status === 'approved' && approved.membership.is_active, 'Owner approval atomically activates membership');
const missingResults = scalar(await as(0, 'select public.get_progress_dashboard($1) as result', [w.workspace_id]));
check(missingResults.learners.length === 1 && missingResults.learners[0].percentage === null, 'Newly approved learner has missing results, not confirmed zero');
await as(0, 'select public.review_workspace_join_request($1,$2)', [request, 'approved']);
check((await db.query('select * from public.workspace_memberships where workspace_id=$1', [w.workspace_id])).rows.length === 1, 'Approval retry is idempotent');
await denied(0, 'select public.review_workspace_join_request($1,$2)', [request, 'rejected'], 'Conflicting review rejected', '40001');
check(scalar(await as(2, 'select public.request_workspace_join($1) as result', [code])).kind === 'already_member', 'Approved learner receives active receipt');
check(scalar(await as(2, 'select public.list_my_join_requests() as result'))[0].status === 'approved', 'Learner reads authoritative approval');
check(scalar(await as(0, 'select public.list_workspace_members($1) as result', [w.workspace_id])).length === 1, 'Approved member appears in mentor list');
await as(2, 'select public.sync_learning_progress($1,$2,$3)', ['version-baya-modules-1-to-3-v1', 'Test learner', '[]']);
check((await as(1, 'select * from public.profiles where profile_id=$1', [profile(2)])).length === 0, 'Unrelated mentor cannot read approved learner profile');
checks++; console.log('PASS Approved learner sync authorized');
const zeroResults = scalar(await as(0, 'select public.get_progress_dashboard($1) as result', [w.workspace_id]));
check(zeroResults.learners[0].percentage === 0 && zeroResults.learners[0].completedTopics === 0 && zeroResults.learners[0].totalTopics === 11, 'Empty synchronized snapshot includes both kudlit topics and starts at zero of eleven');
// Visibility changes must also preserve an existing synchronized membership.
const discover = async i => scalar(await as(i, 'select public.discover_workspaces() result'));
const setVisibility = 'select public.update_workspace($1,$2,$3,$4,$5) result';
const lobbyRequest = 'select public.request_public_workspace($1,$2) result';
const change = (room, visibility, status = 'active') =>
  [room.workspace_id, room.workspace_name, status, room.learner_capacity, visibility];
check(w.visibility === 'private' && !(await discover(2)).length, 'Default private and archived rooms excluded');
await denied(null, 'select public.discover_workspaces()', [], 'Signed-out discovery denied');
await denied(0, 'select public.discover_workspaces()', [], 'Discovery limited to learners');
await denied(1, setVisibility, change(w, 'public'), 'Another mentor cannot publish');
await denied(2, setVisibility, change(w, 'public'), 'An active member cannot publish');
await denied(2, "update public.workspaces set visibility='public'", [], 'Direct visibility writes denied');
await denied(0, setVisibility, change(w, 'secret'), 'Invalid visibility rejected', '23514');
const published = scalar(await as(0, setVisibility, change(w, 'public')));
check(published.visibility === 'public' && published.workspace_code === code &&
  published.mentor_profile_id === w.mentor_profile_id, 'Publishing preserves ownership and code');
check((await discover(2))[0].membership === 'joined', 'Active membership recognized after publication');
assert.deepEqual(await discover(3), [{workspace_id:w.workspace_id, workspace_name:w.workspace_name,
  visibility:'public', membership:'none'}]);
check(!(await as(3,'select * from public.workspaces')).length, 'Public listing gives no base table access');
await denied(3,'select public.get_workspace_details($1)',[w.workspace_id],'Listing does not grant owner details');
await denied(3,'select public.get_progress_dashboard($1)',[w.workspace_id],'Listing does not grant learner results');
await denied(3,'select public.list_workspace_members($1)',[w.workspace_id],'Listing does not grant roster access');
await as(0, setVisibility, change(w, 'private'));
check(!(await discover(3)).length, 'Hidden immediately on refresh');
await denied(3, lobbyRequest, [w.workspace_id,crypto.randomUUID()], 'Stale public request refused', 'P0002');
check(!(await as(3,'select * from public.workspace_join_requests')).length, 'Stale request creates no rows');
assert.deepEqual(scalar(await as(0, 'select public.get_progress_dashboard($1) result', [w.workspace_id])), zeroResults);
check(scalar(await as(2, 'select public.list_my_memberships() result')).some(row =>
  row.membership.membership_id === approved.membership.membership_id && row.membership.is_active),
  'Unpublishing keeps the same active membership and progress');
// The existing code path below must still work on this private workspace.
const second = scalar(await as(3, 'select public.request_workspace_join($1) as result', [code])).request;
await as(0, 'select public.review_workspace_join_request($1,$2)', [second.request_id, 'rejected']);
check((await db.query('select * from public.workspace_memberships where learner_profile_id=$1', [profile(3)])).rows.length === 0, 'Rejection creates no membership');
await denied(3,'select public.request_workspace_join($1)',[code],'Unversioned legacy replay cannot recreate rejected request','40001');
const reapply = scalar(await as(3, 'select public.submit_workspace_request($1,gen_random_uuid()) as result', [code]));
check(reapply.request.request_id !== second.request_id, 'Reapplication preserves rejected history');
await db.exec(`create function public.fail_test_membership() returns trigger language plpgsql as $$begin raise exception 'injected failure' using errcode='23514'; end$$;
create trigger fail_membership before insert on public.workspace_memberships for each row execute function public.fail_test_membership();`);
await denied(0, 'select public.review_workspace_join_request($1,$2)', [reapply.request.request_id, 'approved'], 'Membership failure aborts approval', '23514');
check((await db.query('select status from public.workspace_join_requests where request_id=$1', [reapply.request.request_id])).rows[0].status === 'pending', 'Approval transaction rolls back request status');
await db.exec('drop trigger fail_membership on public.workspace_memberships; drop function public.fail_test_membership();');
await denied(3, 'select public.join_workspace($1)', [code], 'Legacy instant-join path denied');
await as(0, 'select public.update_workspace($1,$2,$3)', [w.workspace_id, 'Approval test', 'archived']);
await denied(0, 'select public.review_workspace_join_request($1,$2)', [reapply.request.request_id, 'approved'], 'Archived workspace cannot approve', 'P0001');
check((await db.query('select status from public.workspace_join_requests where request_id=$1', [reapply.request.request_id])).rows[0].status === 'pending', 'Failed approval leaves request pending');
// A separate verified Supabase session starts with a genuinely different profile.
ids.push('10000000-1111-4111-8111-000000000005');
await db.query('insert into auth.users values($1,true,null,$2)',[ids[4],JSON.stringify({display_name:'Returning learner'})]);
const room = scalar(await as(0, "select public.create_workspace('Baybayin Workshop',15,'public') result"));
const hidden = scalar(await as(0, "select public.create_workspace('Private Workshop',10,'private') result"));
check(hidden.visibility === 'private' && (await discover(3)).length === 1 &&
  (await discover(3))[0].workspace_id === room.workspace_id, 'Only explicitly public active workspace is listed');
const noResize = scalar(await as(0, setVisibility, [hidden.workspace_id,hidden.workspace_name,'active',null,'public']));
check(noResize.learner_capacity === 10 && noResize.visibility === 'public', 'Visibility-only change preserves capacity');
await as(0, setVisibility, change(hidden, 'private'));
const op = crypto.randomUUID();
await denied(null, lobbyRequest, [room.workspace_id,op], 'Signed-out public request refused');
await denied(1, lobbyRequest, [room.workspace_id,op], 'Mentor public request refused');
await denied(4, lobbyRequest, [room.workspace_id,op], 'Unverified request refused by existing eligibility trigger','P0001');
check(scalar(await as(3, lobbyRequest, [room.workspace_id,op])) === 'request_submitted' &&
  (await discover(3))[0].membership === 'pending', 'Lobby submission awaits approval');
for (const key of [op,crypto.randomUUID()]) {
  check(scalar(await as(3,lobbyRequest,[room.workspace_id,key])) === 'already_pending', 'Replay deduplicated');
}
check((await discover(2))[0].membership === 'none', 'Pending status visible only to requester');
const pendingLobby = scalar(await as(0,'select public.list_workspace_join_requests($1) result',[room.workspace_id]));
check(pendingLobby.length === 1 && !(await as(3,'select * from public.workspace_memberships')).length,
  'Exactly one pending row and no automatic membership');
await as(0,setVisibility,change(room,'private'));
await as(0,'select public.review_workspace_join_request($1,$2)',[pendingLobby[0].request_id,'rejected']);
await as(0,setVisibility,change(room,'public'));
check((await discover(3))[0].membership === 'rejected','Mentor can reject preserved pending request while private');
await denied(3,lobbyRequest,[room.workspace_id,op],'Replayed operation cannot reapply after rejection','40001');
await as(3,lobbyRequest,[room.workspace_id,crypto.randomUUID()]);
const fresh = scalar(await as(0,'select public.list_workspace_join_requests($1) result',[room.workspace_id]))[0];
await as(0,'select public.review_workspace_join_request($1,$2)',[fresh.request_id,'approved']);
check((await discover(3))[0].membership === 'joined' &&
  scalar(await as(3,lobbyRequest,[room.workspace_id,crypto.randomUUID()])) === 'already_member',
  'Owner approval is reflected in discovery and repeat submission');
await as(0,setVisibility,change(room,'public','archived'));
check(!(await discover(3)).length, 'Archived public workspace excluded');
await denied(2,lobbyRequest,[room.workspace_id,crypto.randomUUID()],'Archived public request denied','P0002');
const card = scalar(await as(2,'select public.issue_learner_recovery_card() result'));
const record = {attempt_id:'qa-attempt',activity_id:'qa-lesson',result_status:'completed',attempted_at:'2026-01-01T00:00:00Z'};
await as(2,'select public.backup_learner_attempts($1,$2)',[profile(2),JSON.stringify([record])]);
await as(2,'select public.backup_learner_attempts($1,$2)',[profile(2),JSON.stringify([record])]);
check(!scalar(await as(4,'select public.recover_learner_card($1,$2) result',[card.public_id,'incorrect'])),'Public identifier cannot recover a learner');
check(!scalar(await as(4,"select public.restore_learner_attempts($1,'') result",[profile(2)])).length,'Personal backup isolated from other sessions');
const restored=scalar(await as(4,'select public.recover_learner_card($1,$2) result',[card.public_id,card.secret]));
check(restored.profile_id===profile(2),'Fresh anonymous session resolves original profile');
const permit = '50000000-1111-4111-8111-000000000001';
check(scalar(await as(2,'select public.claim_spending_installation($1) result',[permit])), 'Original installation claims spending');
check(!scalar(await as(4,'select public.claim_spending_installation($1) result',[permit])), 'Recovered device cannot claim spending');
const saveStars = 'select public.backup_learning_record($1,\'stars\',$2,$3)';
const credit = {kind:'topic',source_id:'topic-1-1:0',checkpoint_id:'topic-1-1',amount:10,policy_version:2};
const debit = {kind:'hint',source_id:'qa-hint',level:'answer-revealed',amount:-10,policy_version:2};
await as(2,saveStars,[profile(2),credit,permit]);
await as(4,saveStars,[profile(2),credit,'']);
await denied(4,saveStars,[profile(2),debit,''],'Recovered device cannot spend offline');
await as(2,saveStars,[profile(2),debit,permit]);
await as(2,saveStars,[profile(2),debit,permit]);
const wallet = scalar(await as(4,"select public.restore_learning_records($1,'stars','') result",[profile(2)]));
check(wallet.length===2,'Two devices and repeated spending preserve one credit and one debit');
await denied(2,saveStars,[profile(2),{...debit,source_id:'another-hint'},permit],'Overspending prevented','P0001');
check(!scalar(await as(0,"select public.restore_learning_records($1,'stars','') result",[profile(2)])).length,'Mentor cannot read a private wallet');
check(scalar(await as(4,"select public.restore_learner_attempts($1,'') result",[profile(2)])).length===1,'Two submissions restore one attempt');
await denied(4,'select public.backup_learner_attempts($1,$2)',[profile(3),JSON.stringify([record])],'Cannot write another learner backup');
await denied(4,'select verifier from baya_private.learner_recovery',[],'Secret verifiers inaccessible');
const helperWorkspace=scalar(await as(0,"select public.create_workspace('Recovery helper QA') result"));
const helperReq=scalar(await as(2,'select public.request_workspace_join($1) result',[helperWorkspace.workspace_code]));
await as(0,'select public.review_workspace_join_request($1,$2)',[helperReq.request.request_id,'approved']);
await denied(0,'select public.mentor_recovery_code($1,$2,false)',[helperWorkspace.workspace_id,profile(2)],'Recovery requires explicit learner authorization');
await as(2,'select public.set_learner_recovery_helper($1)',[helperWorkspace.workspace_id]);
await denied(1,'select public.mentor_recovery_code($1,$2,false)',[helperWorkspace.workspace_id,profile(2)],'Unrelated mentor cannot issue recovery codes');
const temporary=scalar(await as(0,'select public.mentor_recovery_code($1,$2,false) result',[helperWorkspace.workspace_id,profile(2)]));
for(let i=5;i<=6;i++){
  ids.push('10000000-1111-4111-8111-00000000000'+(i+1));
  await db.query('insert into auth.users values($1,true,null,$2)',[ids[i],JSON.stringify({display_name:'Independent device'})]);
}
check(scalar(await as(5,'select public.recover_learner_card($1,$2) result',[temporary.public_id,temporary.secret])).profile_id===profile(2),'Designated mentor temporary code recovers the original profile');
check(!scalar(await as(6,'select public.recover_learner_card($1,$2) result',[temporary.public_id,temporary.secret])),'Temporary recovery code is single-use');
const replacement=scalar(await as(0,'select public.mentor_recovery_code($1,$2,false) result',[helperWorkspace.workspace_id,profile(2)]));
await as(0,'select public.set_workspace_member_active($1,$2,false)',[helperWorkspace.workspace_id,profile(2)]);
check(!scalar(await as(6,'select public.recover_learner_card($1,$2) result',[replacement.public_id,replacement.secret])),'Removal revokes unconsumed mentor codes');
await denied(0,'select public.mentor_recovery_code($1,$2,false)',[helperWorkspace.workspace_id,profile(2)],'Removed membership prevents new recovery codes');
const enrollment=scalar(await as(0,'select public.issue_enrollment_code($1,$2) result',[helperWorkspace.workspace_id,card.public_id]));
await denied(3,'select public.redeem_enrollment_code($1)',[enrollment],'Enrollment ticket restricted to intended identity','22023');
const claim=scalar(await as(2,'select public.redeem_enrollment_code($1) result',[enrollment]));
const retry=scalar(await as(4,'select public.redeem_enrollment_code($1) result',[enrollment]));
check(claim.request.status==='pending' && claim.request.request_id===retry.request.request_id,'Enrollment from two bound devices requires one mentor approval');
// One learner may have independent requests and memberships with different mentors.
const alpha = scalar(await as(0,"select public.create_workspace('Alpha',10,'public') result"));
const beta = scalar(await as(1,"select public.create_workspace('Beta',10,'private') result"));
const alphaOp = crypto.randomUUID();
await as(3,lobbyRequest,[alpha.workspace_id,alphaOp]);
await as(3,'select public.submit_workspace_request($1,gen_random_uuid())',[beta.workspace_code]);
const myRequests = async () => scalar(await as(3,'select public.list_my_join_requests() result'));
const myRooms = async () => scalar(await as(3,'select public.list_my_memberships() result'));
const findRoom = async room => (await myRooms()).find(x => x.workspace.workspace_id===room.workspace_id);
const requests = await myRequests();
for (const [mentor,room] of [alpha,beta].entries()) {
  const request = requests.find(r=>r.workspace_id===room.workspace_id);
  check(request?.status==='pending','Independent pending approval for '+room.workspace_name);
  await as(mentor,"select public.review_workspace_join_request($1,'approved')",[request.request_id]);
}
const syncBoth = () => as(3,'select public.sync_learning_progress($1,$2,$3)', ['version-baya-modules-1-to-3-v1','Multi learner','[]']);
await syncBoth();
const alphaMember = (await findRoom(alpha)).membership;
const betaMember = (await findRoom(beta)).membership;
check(alphaMember.is_active && betaMember.is_active && alphaMember.last_synced_at && betaMember.last_synced_at,
  'Both approved memberships are active and synchronized');
check(scalar(await as(0,'select baya_private.can_read_learner($1) result',[profile(3)])),'Active mentor has learner access');
await as(3,'select public.issue_learner_recovery_card()');
await as(3,'select public.backup_learner_attempts($1,$2)',[profile(3),JSON.stringify([record])]);
const leave = 'select public.leave_workspace($1,$2) result';
const enrollmentKey = [alphaMember.membership_id,alphaMember.joined_at];
for (const actor of [null,0,2]) await denied(actor,leave,enrollmentKey,'Only the enrolled learner can leave');
const departure = scalar(await as(3,leave,enrollmentKey));
check(departure.is_active===false && departure.workspace_id===alpha.workspace_id && departure.left_at &&
  scalar(await as(3,leave,enrollmentKey)).left_at===departure.left_at,'Leaving one workspace is retry-safe');
check(!await findRoom(alpha) && !(await myRequests()).some(r=>r.workspace_id===alpha.workspace_id)
  && !scalar(await as(0,'select public.list_workspace_members($1) result',[alpha.workspace_id])).length,
  'Departure clears current membership, approval notice and mentor roster');
check(!scalar(await as(0,'select baya_private.can_read_learner($1) result',[profile(3)])) &&
  scalar(await as(1,'select baya_private.can_read_learner($1) result',[profile(3)])),
  'Former mentor cannot read progress through a departed workspace');
await syncBoth();
check((await findRoom(beta)).membership.is_active && (await findRoom(beta)).membership.membership_id===betaMember.membership_id &&
  scalar(await as(3,"select public.restore_learner_attempts($1,'') result",[profile(3)])).length===1,
  'Leaving preserves personal progress and other workspace sync');
await denied(3,lobbyRequest,[alpha.workspace_id,alphaOp],'Old request cannot rejoin after leaving','40001');
await as(3,lobbyRequest,[alpha.workspace_id,crypto.randomUUID()]);
await denied(0,'select public.set_workspace_member_active($1,$2,true)',[alpha.workspace_id,profile(3)],
  'Mentor cannot restore a voluntary departure even while approval is pending','P0002');
const alphaReapply=(await myRequests()).find(r=>r.workspace_id===alpha.workspace_id);
check(alphaReapply?.status==='pending' && !await findRoom(alpha),'Fresh request required before rejoining');
await as(0,"select public.review_workspace_join_request($1,'approved')",[alphaReapply.request_id]);
await denied(3,leave,enrollmentKey,'Delayed leave cannot remove a new enrollment');
check((await findRoom(alpha)).membership.is_active && (await findRoom(beta)).membership.is_active,
  'Fresh approval restores the selected workspace alongside the other membership');
// Operational rollback only disables the new entry points.
await db.exec(await readFile('docs/verification/workspace-discovery/disable-discovery.sql', 'utf8'));
await denied(3,leave,[betaMember.membership_id,betaMember.joined_at],'Rollback disables voluntary leave');
await denied(2,'select public.discover_workspaces()',[],'Rollback disables discovery');
await denied(2,lobbyRequest,[room.workspace_id,op],'Rollback disables lobby submissions');
await denied(0,setVisibility,change(room,'public'),'Rollback disables publishing');
await denied(0,"select public.create_workspace('New',20,'public')",[],'Rollback disables public creation');
check(scalar(await as(2,'select public.submit_workspace_request($1,gen_random_uuid()) result',
  [helperWorkspace.workspace_code])).request.request_id === claim.request.request_id,
  'Rollback leaves the code path and pending request intact');
console.log(`${checks} database/security checks passed. PGlite serializes calls; concurrent multi-connection race testing remains separate.`);
await db.close();
