// Run from the repository root after export:web. BAYA_ANDROID_SERIAL selects physical Chrome.
import { openTestBrowser } from '../testing/device-browser.mjs';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
// Use a fresh local origin, including on Android. Never clear an existing site's data.
const port = Number(process.env.BAYA_QA_PORT || 20000 + Math.floor(Math.random() * 20000));
const base = 'http://127.0.0.1:' + port;
const folder = process.env.BAYA_WEB_OUTPUT_DIR || 'apps/mobile/dist';
const manifest = JSON.parse(fs.readFileSync(folder + '/offline-manifest.json', 'utf8'));
const model = JSON.parse(fs.readFileSync('apps/mobile/ml/bayaActiveModel.json', 'utf8'));
const expected = manifest.assets.filter((item) => item.category === 'Pronunciation audio');
assert.equal(expected.length, 71);

const server = spawn(process.execPath, ['scripts/serve-dist.mjs'], {
  windowsHide: true,
  env: { ...process.env, BAYA_QA_PORT: String(port), BAYA_WEB_OUTPUT_DIR: folder },
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.once('exit', () => reject(Error('Test server exited before listening')));
  server.stdout.once('data', resolve);
});
let browser, socket, ev;
try {
  browser = await openTestBrowser(port);
  socket = new WebSocket(browser.target.webSocketDebuggerUrl);
  await new Promise((r) => (socket.onopen = r));
  let id = 0;
  const pending = new Map();
  socket.onmessage = (e) => {
    let m = JSON.parse(e.data);
    if (pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
  };
  const send = async (method, params = {}) => {
    const m = await new Promise((res) => {
      pending.set(++id, res);
      socket.send(JSON.stringify({ method, params, id }));
    });
    if (m.error) throw Error(JSON.stringify(m.error));
    return m.result;
  };
  ev = async (expression) => {
    let v = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    });
    if (v.exceptionDetails) throw Error(JSON.stringify(v.exceptionDetails).slice(0, 550));
    return v.result.value;
  };
  const wait = async (expr, seconds = 30) => {
    for (let i = 0; i < seconds * 4; i++) {
      if (await ev(expr)) return;
      await delay(250);
    }
    throw Error('Timeout ' + expr);
  };
  await send('Page.enable');
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  if (!browser.physical)
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
 Object.defineProperty(navigator,'standalone',{value:true});Object.defineProperty(navigator,'gpu',{get:()=>undefined});
 window.qa={audio:[]};const NativeAudio=Audio;window.Audio=function(...args){const a=new NativeAudio(...args);a.muted=true;qa.audio.push(a);return a;};
 let d;Object.defineProperty(window,'__d',{configurable:true,get(){return d},set(val){d=function(f,id,...args){const s=String(f);
 if(s.includes('Could not initialize the local LiteRT runtime'))qa.model=id;
 if(s.includes('Could not identify playback owner'))qa.player=id;
 if(s.includes('Voice_cropped/VOWELS/a-cut.mp3'))qa.clips=id;
 if(s.includes('active_learner_profile_id'))qa.learner=id;
 return val(f,id,...args)}}});`,
  });
  await send('Page.navigate', { url: base + '/' });
  await delay(1700);
  console.log(
    'Physical Android',
    browser.physical,
    await ev('[navigator.userAgent,innerWidth,innerHeight,document.visibilityState]'),
  );
  await wait(
    "!!navigator.serviceWorker.controller && new Promise(resolve=>{const ch=new MessageChannel();ch.port1.onmessage=e=>resolve(e.data.ready===true);navigator.serviceWorker.controller.postMessage({type:'BAYA_OFFLINE_STATUS'},[ch.port2])})",
    120,
  );
  console.log('Prepared', manifest.version);
  const offline = (offline) =>
    send('Network.emulateNetworkConditions', {
      offline,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
  await offline(true);
  server.kill();
  await delay(350);
  await wait('!navigator.onLine');
  // Exercise the exported registry through the same driver as the UI.
  // Mute the media elements so the device volume remains unchanged.
  const check =
    await ev(`(async()=>{const clips=__r(qa.clips).bayaAudio;const {playRecording,pronunciation}=__r(qa.player);const ctx=new AudioContext();const urls=[];
 const owner=Symbol();for(const entry of clips){
 playRecording(owner,entry);const a=qa.audio.at(-1),url=a.src;
 if(!url.includes('/'+entry.id+'.'))throw Error('Wrong URL '+entry.id+' '+url);
 const response=await fetch(url);const buffer=await ctx.decodeAudioData(await response.arrayBuffer());
 for(let i=0;i<100&&a.currentTime<=0&&!a.error;i++)await new Promise(r=>setTimeout(r,20));
 if(a.currentTime<=0||a.error||qa.audio.filter(e=>!e.paused).length>1)throw Error(entry.id+' '+a.error?.message);
 urls.push([entry.id,buffer.duration,response.headers.get('Content-Type')]);}
 for(let i=0;i<25;i++)playRecording(owner,clips[i]);await new Promise(r=>setTimeout(r,100));
 const count=qa.audio.filter(a=>!a.paused).length;pronunciation.stop();await ctx.close();
 return [urls.length,count,qa.audio.filter(a=>!a.paused).length,urls[0],urls.at(-1)]})()`);
  console.log('offline audio', check);
  assert.deepEqual(check.slice(0, 3), [71, 1, 0]);
  if (!browser.physical) {
    // Only modify the disposable desktop profile. Restore the exact response before retrying.
    await ev(`(async()=>{
   const {playRecording,pronunciation}=__r(qa.player);
   const clip=__r(qa.clips).bayaAudio[0];
   const url=${JSON.stringify(expected.find((a) => a.url.includes('baya-a-ba.')).url)};
   const cache=await caches.open(${JSON.stringify(manifest.version)});
   const saved=await cache.match(url);
   if(!saved)throw Error('No cached BA recording');
   async function expectPhase(phase){
     playRecording(Symbol(),clip);
     for(let i=0;i<150;i++){
       if(pronunciation.getSnapshot().phase===phase)return;
       await new Promise(r=>setTimeout(r,20));
     }
     throw Error('Expected '+phase);
   }
   try{
     await cache.delete(url);
     await expectPhase('error');
     await cache.put(url,new Response('invalid',{headers:{'Content-Type':'audio/mp4'}}));
     await expectPhase('error');
   }finally{await cache.put(url,saved)}
   await expectPhase('playing');
   pronunciation.stop();
 })()`);
    console.log('Missing and corrupt recording recovery passed');
  }
  let storyPlayed = false;
  for (let i = 0; i < 18; i++) {
    const action = await ev(
      `(()=>{const play=document.querySelector('[aria-label="Play Ba pronunciation"]');if(play){play.click();return 'play'}const next=document.querySelector('[aria-label="Next"]')??document.querySelector('[aria-label="Read the story"]');if(next){next.click();return 'next'}return 'none'})()`,
    );
    if (action === 'play') {
      await delay(180);
      const url = await ev('qa.audio.at(-1).src');
      console.log('story button', url);
      assert(url.includes('baya-a-ba.'));
      await ev('document.querySelector(\'[aria-label="Next"]\').click()');
      await delay(550);
      assert(await ev('qa.audio.at(-1).paused'));
      storyPlayed = true;
      break;
    }
    if (action === 'none') break;
    await delay(600);
  }
  if (!browser.physical) {
    assert(storyPlayed);
    await ev("__r(qa.learner).localLearnerService.saveProfile('Isolated QA')");
    await ev("__r(qa.learner).localLearnerService.completeTopic('topic-1-1')");
  }
  await send('Page.reload');
  await delay(1600);
  await wait('window.qa?.model!==undefined && !!navigator.serviceWorker.controller');
  const inference = await ev(
    `(async()=>{const m=__r(qa.model);const out=await m.runHybridInference(new Float32Array(3*160*160));return [(await m.getBayaModel()).backend,out.probabilities.length,navigator.onLine]})()`,
  );
  console.log('offline inference after reload', inference);
  assert.deepEqual(inference, ['wasm', model.classCount, false]);
  if (!browser.physical)
    assert(await ev('(async()=>!!(await __r(qa.learner).localLearnerService.getActiveLearner()))()'));
  console.log('PASS');
} catch (e) {
  console.error(String(e));
  process.exitCode = 1;
} finally {
  socket?.close();
  await browser?.close();
  server.kill();
}
