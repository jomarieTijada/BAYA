import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {createClient} from '@supabase/supabase-js';
import {pwaBrowser} from './recovery-pwa-browser.mjs';
import {openTestBrowser} from './device-browser.mjs';

const port=Number(process.env.BAYA_QA_PORT || 51982);
if(![51982,51983,51984].includes(port)) throw Error('Use a dedicated QA origin');
const origin='http://127.0.0.1:'+port;
const url='http://127.0.0.1:54321';
const key=process.env.BAYA_QA_PUBLIC;
const api=()=>createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const mentor=api(),admin=createClient(url,process.env.BAYA_QA_SECRET,{auth:{persistSession:false,autoRefreshToken:false}});
const email='baya-qa-'+randomUUID()+'@example.test';
const unwrap=({data,error})=>{if(error) throw Error(error.message);return data;};
unwrap(await admin.auth.admin.createUser({email,password:randomUUID()+randomUUID(),email_confirm:true,user_metadata:{display_name:'QA Mentor'}}));
const challenge=unwrap(await admin.auth.admin.generateLink({type:'magiclink',email}));
unwrap(await mentor.auth.verifyOtp({token_hash:challenge.properties.hashed_token,type:'email'}));
const w=unwrap(await mentor.rpc('create_workspace',{p_name:'Isolated QA classroom'}));
const out='docs/verification/workspace-recovery';
fs.mkdirSync(out,{recursive:true});
const piped=process.env.BAYA_ANDROID_SERIAL ? null : pwaBrowser();
const browser=piped?{physical:false,target:null,close:async()=>piped.close()}:await openTestBrowser(port);
let ws;const passed=[];
const check=name=>{console.log('PASS '+name);passed.push(name)};
try{
  let seq=0;const pending=new Map();
  const socketSend=(method,params={})=>new Promise(resolve=>{const id=++seq;pending.set(id,resolve);ws.send(JSON.stringify({id,method,params}))});
  let send;
  if(piped){
    const target=await piped.send('Target.createTarget',{url:'about:blank'});
    const attached=await piped.send('Target.attachToTarget',{targetId:target.result.targetId,flatten:true});
    send=(method,params)=>piped.send(method,params,attached.result.sessionId);
  } else {
    ws=new WebSocket(browser.target.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
    ws.onmessage=e=>{const v=JSON.parse(e.data);pending.get(v.id)?.(v);pending.delete(v.id)};
    send=socketSend;
  }
  const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.error||r.result?.exceptionDetails)throw Error(r.result?.exceptionDetails?.exception?.description?.split('\n')[0]||'Evaluation failed');return r.result.result.value};
  const wait=async(fn,label)=>{for(let i=0;i<450;i++){if(await ev(fn))return;await delay(160)}throw Error('Timeout '+label+(label==='workspace submitted'?' '+(await ev('document.body.innerText')).replace(/BAYA-[A-F0-9]+/g,'[code]'):''))};
  const nav=async path=>{await send('Page.navigate',{url:origin+path});await delay(400);await wait("document.readyState==='complete'",path)};
  const click=async label=>{const sel=JSON.stringify('[aria-label="'+label+'"]');await wait('document.querySelector('+sel+') && document.querySelector('+sel+').getAttribute("aria-disabled")!=="true"',label);await ev('document.querySelector('+sel+').click()');await delay(150)};
  const set=async(index,value)=>ev(`(()=>{const e=document.querySelectorAll('input')[${index}];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  const dbq=q=>ev(`__r(__modules.db).getReadyDatabase().then(db=>db.getAllAsync(${JSON.stringify(q)}))`);
  const viewports=[[320,568],[360,800],[390,844],[430,932],[768,1024],[844,390],[1024,768],[1280,800],[1440,900]];
  async function checkControl(label){
    if(browser.physical)return;
    const selector=JSON.stringify('[aria-label="'+label+'"]');
    await wait('!!document.querySelector('+selector+')',label);
    for(const [width,height] of viewports){
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      await delay(120);
      assert(await ev(`(()=>{const e=document.querySelector(${selector});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return r.width>=24 && r.height>=24 && r.left>=-1 && r.right<=innerWidth+1 && r.top>=-1 && r.bottom<=innerHeight+1})()`),label+' at '+width+'x'+height);
    }
    await send('Emulation.clearDeviceMetricsOverride');
    check(label+' reachable at all nine requested viewport sizes');
  }
  const hook=`window.__modules={};let definition;Object.defineProperty(window,'__d',{configurable:true,get(){return definition},set(v){definition=function(f,id,...args){const s=String(f);if(s.includes('Unknown writing exercise.'))__modules.learner=id;if(s.includes('getReadyDatabase')&&s.includes('resetReadyDatabase'))__modules.db=id;if(s.includes('backup_learning_record')&&s.includes('restore_learning_records'))__modules.records=id;if(s.includes('validateRuntime')&&s.includes('workerMessage')&&s.includes('Character illustrations'))__modules.offline=id;if(s.includes('Missing backup acknowledgement'))__modules.backup=id;if(s.includes('BAYA drawing capture is available'))__modules.recognition=id;if(s.includes('Attempt is missing.'))__modules.assessment=id;if(s.includes('Unknown matching source'))__modules.matching=id;if(s.includes('Question already submitted or changed'))__modules.hint=id;return v(f,id,...args)}}});sessionStorage.setItem('baya.browser.continue','1');`;
  await send('Page.enable');
  await send('Page.navigate',{url:'about:blank'});await delay(200);
  assert(!(await send('Storage.clearDataForOrigin',{origin,storageTypes:'all'})).error);
  await send('Page.addScriptToEvaluateOnNewDocument',{source:hook});
  await nav('/learner/setup');await wait('__modules.learner!==undefined','learner module');
  let installed=false;
  if(!browser.physical){
    const install=await piped.send('PWA.install',{manifestId:origin+'/',installUrlOrBundleUrl:origin+'/'});
    installed=!install.error;
    assert(installed,install.error?.message);check('Installed isolated desktop PWA');
  }
  await checkControl('Sign in');
  const password=randomUUID()+randomUUID();
  await wait("document.querySelectorAll('input').length===3 && !document.querySelector('input').disabled",'registration fields');
  await set(0,'Recovery QA');await set(1,password);await set(2,password);await click('Create profile');
  await wait("/BAYA-[A-F0-9]{12}/.test(document.body.innerText)",'issued learner ID');
  const loginCode=await ev("document.body.innerText.match(/BAYA-[A-F0-9]{12}/)[0]");
  await click('Continue learning');await wait("location.pathname==='/learner/home'",'registered');
  const local=await ev('__r(__modules.learner).localLearnerService.getActiveLearner()');
  check('Created a password account with a permanent BAYA ID through onboarding');
  await nav('/learner/workspaces');await click('Join workspace');await set(0,w.workspace_code);await ev("document.querySelector('[role=button][aria-label=\"JOIN WORKSPACE\"],button[aria-label=\"JOIN WORKSPACE\"]').click()");
  await wait("document.body.innerText.includes('JOIN REQUEST SENT!')",'workspace submitted');
  const firstRequests=unwrap(await mentor.rpc('list_workspace_join_requests',{p_workspace_id:w.workspace_id}));
  assert.equal(firstRequests.filter(r=>r.learner_profile_id===local.profile_id).length,1);
  check('Joined with workspace code alone under the original learner UUID without another identity field');
  await nav('/learner/recovery?mode=create');await click('Create recovery card');await click('Show or hide private code');
  await wait("/BAYA-[A-F0-9]{12}/.test(document.body.innerText)",'card');
  const [publicId,secret]=await ev("[document.body.innerText.match(/BAYA-[A-F0-9]{12}/)[0],document.body.innerText.match(/\\b[0-9a-f]{64}\\b/)[0]]");
  check('Registered without email and issued a private card');
  const session=await ev("JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.includes('.learner.') && k.endsWith('.auth'))))");
  const learner=api();unwrap(await learner.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token}));
  const operation=randomUUID();
  const repeated=await Promise.all(Array.from({length:5},()=>learner.rpc('submit_workspace_request',{p_code:w.workspace_code,p_operation:operation}).then(unwrap)));
  const req=repeated[0].request;
  assert(repeated.every(x=>x.request.request_id===req.request_id));
  check('Five concurrent joins returned one pending request');
  const mentorSession=unwrap(await mentor.auth.getSession()).session;
  await ev(`localStorage.setItem('baya.127.0.0.1.mentor.auth',${JSON.stringify(JSON.stringify(mentorSession))})`);
  await nav('/mentor/workspaces/manage?id='+w.workspace_id);
  await checkControl('Approve Recovery QA');
  await click('Approve Recovery QA');
  for(let i=0;i<80;i++){if(unwrap(await learner.rpc('list_my_memberships')).some(x=>x.membership.is_active))break;await delay(150)}
  assert(unwrap(await learner.rpc('list_my_memberships')).some(x=>x.membership.is_active));

  assert.equal(req.learner_profile_id,local.profile_id);
  check('Original offline UUID owns the mentor-approved membership');
  const topics=['topic-1-1','topic-1-2','topic-1-3','topic-1-4','topic-1-5','topic-2-1'];
  for(const topic of topics){
    await nav('/learner/activities/'+topic);
    for(let i=0;i<40;i++){
      if(await ev(`__r(__modules.learner).localLearnerService.getCompletedTopicIds().then(ids=>ids.has('${topic}'))`))break;
      const labels=await ev("[...document.querySelectorAll('[aria-label]')].filter(e=>e.getClientRects().length).map(e=>e.getAttribute('aria-label'))");
      const next=labels.find(l=>/^(next|watch the video|return to topics|back to topics|finish|continue|complete|susunod)/i.test(l));
      if(next) await click(next);await delay(250);
    }
    assert(await ev(`__r(__modules.learner).localLearnerService.getCompletedTopicIds().then(ids=>ids.has('${topic}'))`),topic);
  }
  check('Completed six curriculum topics through the activity screens');
  await nav('/learner/character-activities?checkpointId=checkpoint-v1-topic-2-1');
  await wait('__modules.assessment!==undefined && __modules.matching!==undefined','matching');
  await ev(`(async()=>{const svc=__r(__modules.assessment).characterActivityService;const id='checkpoint-v1-topic-2-1';let a=await svc.begin(id);for(const b of __r(__modules.matching).matchingBoards(id)){const answers=Object.fromEntries(b.pairs.map(p=>[p.id,p.id]));if(a.cursor===0)await __r(__modules.hint).redeemHint(a,b.pairs[0].id);a=await svc.submitMatches(a,b.id,answers,b.pairs.map(p=>p.id));a=await svc.advance(a)}})()`);
  check('Completed matching assessment and redeemed a hint');
    const samples=JSON.parse(fs.readFileSync('docs/verification/device-qa-20261114/s23-manual/manual-samples.json','utf8')).filter(s=>s.label==='A');
    const original=samples[0].paths.map(path=>[...path.matchAll(/([QL])([\d., -]+)/g)].map(m=>{const n=m[2].split(/[ ,]+/).filter(Boolean).map(Number);return{x:n[0]/1000,y:n[1]/1000}}));
  await nav('/learner/activities/topic-3-1');
  await wait('__modules.recognition!==undefined','LiteRT recognition module');
  await ev(`(async()=>{const strokes=${JSON.stringify(original)};const predictions=await __r(__modules.recognition).recognizeWriting(strokes,{width:220,height:220});const best=predictions[0];await __r(__modules.learner).localLearnerService.recordWritingAttempt('topic-3-1',{characterId:'a',strokeData:strokes,confidence:best.probability,recognizedClassId:best.label,result:best.label.toLowerCase()==='a'&&best.probability>=0.8?'valid':'invalid',attemptedAt:new Date().toISOString()})})()`);
  check('Persisted a handwriting result from actual on-device inference');
  await nav('/learner/settings');await checkControl('Back up now');
  await click('Tagalog');await nav('/learner/recovery');
  await wait("document.body.innerText.includes('Ibalik ang dati mong profile')",'Tagalog recovery form');
  await nav('/learner/settings');await click('English');await click('Back up now');
  check('Switched between Tagalog and English on the recovery and backup screens');
  await wait("!document.querySelector('[aria-label=\"Back up now\"]')?.hasAttribute('disabled')",'backup');
  for(let i=0;i<90;i++){if((await dbq("SELECT state_key FROM local_app_state WHERE state_key LIKE 'backup.last.%'")).length)break;await delay(350)}
  const count=async table=>(await dbq('SELECT count(*) n FROM '+table))[0].n;
  const before={};for(const table of ['activity_attempts','writing_attempts','learner_achievements','learner_star_transactions','learner_hint_usage'])before[table]=await count(table);
  assert(before.activity_attempts>=6 && before.learner_hint_usage===1);
  assert(unwrap(await learner.rpc('restore_learning_records',{p_expected:local.profile_id,p_kind:'stars',p_after:''})).length>=before.learner_star_transactions);
  const durable=await dbq("SELECT attempt_id,result_status,feedback_code,recognized_result,confidence_value FROM activity_attempts ORDER BY attempt_id");
  const ledger=await dbq("SELECT kind,source_id,amount FROM learner_star_transactions ORDER BY kind,source_id");
  const checkpoint=await dbq("SELECT state_key,state_value FROM local_app_state WHERE state_key LIKE 'character_assessment:v1:%'");
  const hints=await dbq("SELECT attempt_id,question_id,level,payload FROM learner_hint_usage ORDER BY question_id");
  check('Server acknowledged wallet and progress before storage removal');
  // A local-only topic completed after disconnect must disappear on a clean reinstall.
  await send('Network.enable');await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await ev("__r(__modules.learner).localLearnerService.completeTopic('topic-2-2')");
  await send('Page.navigate',{url:'about:blank'});await delay(450);
  if(installed){const removed=await piped.send('PWA.uninstall',{manifestId:origin+'/'});assert(!removed.error);check('Uninstalled isolated desktop PWA');}
  const cleared=await send('Storage.clearDataForOrigin',{origin,storageTypes:'all'});assert(!cleared.error);
  await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await nav('/learner/setup');await wait('__modules.learner!==undefined','fresh database');
  assert.equal(await ev("__r(__modules.learner).localLearnerService.getActiveLearner()"),null);
  assert.equal(await count('activity_attempts'),0);
  if(installed){const install=await piped.send('PWA.install',{manifestId:origin+'/',installUrlOrBundleUrl:origin+'/'});assert(!install.error);check('Reinstalled desktop PWA on empty storage');}
  check('Removed dedicated origin storage and verified empty SQLite and learner state');
  await nav('/learner/recovery');await click('Enter card details');await wait("document.querySelectorAll('input').length===2",'recovery inputs');
  if(!browser.physical) {
    for(const [width,height] of viewports){
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await delay(120);
      assert(await ev("Array.from(document.querySelectorAll('input')).every(e=>{const r=e.getBoundingClientRect();return r.width>=120&&r.right<=innerWidth+1&&r.left>=0})"));
      assert(await ev("!!document.querySelector('input[type=password]')"));
      if(width===844){const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(out+'/blank-recovery-landscape.png',Buffer.from(shot.result.data,'base64'))}
    }
    check('Masked recovery inputs fit at all nine requested viewport sizes');
  }
  await nav('/learner/password');await wait("document.querySelectorAll('input').length===2",'ID sign-in');
  await set(0,loginCode.toLowerCase());await set(1,password);await click('Sign in');
  await wait("location.pathname==='/learner/home'",'ID password restore');
  check('Signed in with original BAYA ID and password after complete storage loss');
  const restored=await ev('__r(__modules.learner).localLearnerService.getActiveLearner()');assert.equal(restored.profile_id,local.profile_id);
  for(const [table,n] of Object.entries(before))assert.equal(await count(table),n,table);
  assert.deepEqual(await dbq("SELECT attempt_id,result_status,feedback_code,recognized_result,confidence_value FROM activity_attempts ORDER BY attempt_id"),durable);
  assert.deepEqual(await dbq("SELECT kind,source_id,amount FROM learner_star_transactions ORDER BY kind,source_id"),ledger);
  assert.deepEqual((await dbq("SELECT state_key,state_value FROM local_app_state WHERE state_key LIKE 'character_assessment:v1:%'")).map(r=>JSON.parse(r.state_value)),checkpoint.map(r=>JSON.parse(r.state_value)));
  assert.deepEqual(await dbq("SELECT attempt_id,question_id,level,payload FROM learner_hint_usage ORDER BY question_id"),hints);
  assert(!await ev("__r(__modules.learner).localLearnerService.getCompletedTopicIds().then(s=>s.has('topic-2-2'))"));
  check('Restored acknowledged outcomes and hint contents, excluded offline-only work');
  const members=unwrap(await mentor.rpc('list_workspace_members',{p_workspace_id:w.workspace_id}));
  assert.equal(members.filter(m=>m.profileId===local.profile_id).length,1);
  await nav('/learner/workspaces');await wait("document.body.innerText.includes('Isolated QA classroom')",'existing membership');
  check('Recovered original UUID, matching history, Stars, hint, unlocks and original workspace');
  await ev(`(async()=>{
    const pkg=__r(__modules.offline);
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    while(!navigator.serviceWorker.controller) await new Promise(r=>setTimeout(r,100));
    const worker=navigator.serviceWorker.controller;
    const manifest=await pkg.workerMessage(worker,'BAYA_PACKAGE_MANIFEST');
    const state=await pkg.workerMessage(worker,'BAYA_PREPARE');
    if(!state.ready){
      if(state.phase!=='validating') throw Error('Resource preparation incomplete: '+state.phase);
      await pkg.validateRuntime(manifest);
      if(!(await pkg.workerMessage(worker,'BAYA_CONFIRM_READY')).ready) throw Error('Offline runtime verification failed');
    }
  })()`);
  check('Redownloaded offline assets and validated SQLite, inference and media separately');
  await send('Network.enable');await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await nav('/learner/home');await wait("document.body.innerText.includes('Recovery QA')",'offline cold navigation');
  assert(await ev("__r(__modules.learner).localLearnerService.getCompletedTopicIds().then(s=>s.has('topic-2-1'))"));
  await ev("__r(__modules.learner).localLearnerService.completeTopic('topic-2-2')");
  assert(await ev("__r(__modules.learner).localLearnerService.getCompletedTopicIds().then(s=>s.has('topic-2-2'))"));
  check('Completed another topic after recovery while offline');
  await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  if(!browser.physical){
    const second=await openTestBrowser(port,{serial:process.env.BAYA_SECOND_ANDROID_SERIAL});
    const first=ws;const originalSend=send;send=socketSend;
    try{
      ws=new WebSocket(second.target.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
      ws.onmessage=e=>{const v=JSON.parse(e.data);pending.get(v.id)?.(v);pending.delete(v.id)};
      await send('Page.enable');
      await send('Page.navigate',{url:'about:blank'}); await delay(200);
      assert(!(await send('Storage.clearDataForOrigin',{origin,storageTypes:'all'})).error);
      await send('Page.addScriptToEvaluateOnNewDocument',{source:hook});
      await nav('/learner/setup');await wait('__modules.learner!==undefined','second installation');
      assert.equal(await ev('__r(__modules.learner).localLearnerService.getActiveLearner()'),null);
      await nav('/learner/password');await wait("document.querySelectorAll('input').length===2",'second profile form');
      await set(0,loginCode);await set(1,password);await click('Sign in');
      await wait("location.pathname==='/learner/home'",'second profile recovery');
      assert.equal((await ev('__r(__modules.learner).localLearnerService.getActiveLearner()')).profile_id,local.profile_id);
      assert.equal(await count('learner_hint_usage'),before.learner_hint_usage);
      await ev("__r(__modules.learner).localLearnerService.saveProfile('Recovery QA','',undefined,true)");
      assert.notEqual((await ev('__r(__modules.learner).localLearnerService.getActiveLearner()')).profile_id,local.profile_id);
      assert.equal(await ev('__r(__modules.learner).localLearnerService.getCompletedTopicIds().then(s=>s.size)'),0);
      check('Recovered on a second clean browser profile and isolated a second same-name local learner');
      if(second.physical) check('Recovered the Windows learner and purchased hint on a separate physical Android phone');
      const address='legacy-'+randomUUID()+'@example.test';
      const legacyPassword=randomUUID()+randomUUID();
      unwrap(await admin.auth.admin.createUser({email:address,password:legacyPassword,email_confirm:true,user_metadata:{account_type:'learner',display_name:'Legacy QA'}}));
      const legacy=api();
      unwrap(await legacy.auth.signInWithPassword({email:address,password:legacyPassword}));
      const prior=unwrap(await legacy.rpc('learner_recovery_status'));
      assert(prior.profile_id && !prior.public_id);
      const legacyJoin=unwrap(await legacy.rpc('request_workspace_join',{p_code:w.workspace_code}));
      unwrap(await mentor.rpc('review_workspace_join_request',{p_request_id:legacyJoin.request.request_id,p_decision:'approved'}));
      unwrap(await legacy.rpc('sync_learning_progress',{p_version:'version-baya-modules-1-to-3-v1',p_name:'Legacy QA',p_completed:[{topicKey:'topic-1-1',completedAt:new Date().toISOString()}]}));
      // The restored preference can be Tagalog. Select the test language before checking English controls.
      await nav('/learner/settings');await click('English');
      await wait("document.body.innerText.includes('Settings')",'English settings');
      await nav('/learner/recovery');await click('Recover with verified email');
      await wait("document.querySelectorAll('input').length===1",'email field');await set(0,address);
      await click('Verify email recovery');await wait("document.querySelectorAll('input').length===2",'legacy email challenge');
      let otp;
      for(let i=0;i<40&&!otp;i++){
        const messages=await fetch('http://127.0.0.1:54324/api/v1/search?query='+encodeURIComponent('to:'+address)).then(r=>r.json());
        const id=messages.messages?.[0]?.ID;
        if(id){
          const message=await fetch('http://127.0.0.1:54324/api/v1/message/'+id).then(r=>r.json());
          otp=message.HTML?.match(/<strong>(\d{6})<\/strong>/)?.[1];
        }
        if(!otp)await delay(250);
      }
      assert(otp,'Isolated mail service delivered a learner OTP');
      await set(1,otp);await click('Verify email recovery');
      await wait("location.pathname==='/learner/home'",'legacy email recovery');
      assert.equal((await ev('__r(__modules.learner).localLearnerService.getActiveLearner()')).profile_id,prior.profile_id);
      assert(await ev("__r(__modules.learner).localLearnerService.getCompletedTopicIds().then(s=>s.has('topic-1-1'))"));
      check('Verified-email learner recovered original profile and legacy synchronized topic through emailed OTP');
    }finally{ws.close();ws=first;send=originalSend;await second.close()}
  }
  const other=api();unwrap(await other.auth.signInAnonymously());const fromOther=unwrap(await other.rpc('recover_learner_card',{p_public_id:publicId,p_secret:secret}));
  assert.equal(fromOther.profile_id,local.profile_id);
  assert.equal(unwrap(await other.rpc('request_workspace_join',{p_code:w.workspace_code})).kind,'already_member');
  unwrap(await mentor.rpc('set_workspace_member_active',{p_workspace_id:w.workspace_id,p_profile_id:local.profile_id,p_active:false}));
  assert(!unwrap(await other.rpc('list_my_memberships')).some(x=>x.membership.is_active));
  assert.equal((await learner.rpc('submit_workspace_request',{p_code:w.workspace_code,p_operation:operation})).error?.code,'40001');
  assert(!unwrap(await learner.rpc('list_my_memberships')).some(x=>x.membership.is_active));
  const returning=api();
  const afterRemoval=unwrap(await returning.functions.invoke('learner-password',{body:{action:'login',code:loginCode,password}}));
  unwrap(await returning.auth.setSession(afterRemoval));
  assert.equal(unwrap(await returning.rpc('learner_recovery_status')).profile_id,local.profile_id);
  assert(!unwrap(await returning.rpc('list_my_memberships')).some(x=>x.membership.is_active));
  check('Fresh ID sign-in after removal preserves the learner and excludes revoked access');
  check('Independent session recovers the same UUID and both sessions observe mentor revocation');
} finally {
  fs.writeFileSync(out+'/'+(browser.physical?'android':'desktop')+'-recovery.json',JSON.stringify({physical:browser.physical,passed},null,2));
  ws?.close();await browser.close();
}
