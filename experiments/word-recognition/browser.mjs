import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { openTestBrowser } from '../../scripts/testing/device-browser.mjs';

const folder = path.resolve(process.argv[2]);
const pilotFixture = process.argv[3]==='pilot-fixture';
const genuine = process.argv[3]==='genuine' || pilotFixture;
if(genuine && !process.env.BAYA_WORD_OUTPUT) throw Error('Specify a private BAYA_WORD_OUTPUT for real handwriting results');
const out = path.resolve(process.env.BAYA_WORD_OUTPUT ?? 'docs/verification/word-recognition');
fs.mkdirSync(out,{recursive:true});
const dist = path.resolve('apps/mobile/dist');
const mime = {'.html':'text/html','.js':'text/javascript','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.ttf':'font/ttf'};
const server = http.createServer((req,res) => {
  const url = new URL(req.url,'http://localhost').pathname;
  const file = path.resolve(dist,'.'+(path.extname(url) ? url : '/index.html'));
  if (!file.startsWith(dist+path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Cross-Origin-Opener-Policy','same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy','credentialless');
  res.setHeader('Content-Type',mime[path.extname(file)] ?? 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const port = server.address().port;
const browser = await openTestBrowser(port);
const ws = new WebSocket(browser.target.webSocketDebuggerUrl);
await new Promise(r=>ws.onopen=r);
let next=0;
const pending=new Map();
ws.onmessage=e=>{const r=JSON.parse(e.data);pending.get(r.id)?.(r);pending.delete(r.id);};
const send=(method,params={})=>new Promise(resolve=>{const id=++next;pending.set(id,resolve);ws.send(JSON.stringify({id,method,params}));});
async function evaluate(expression) {
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.error || r.result.exceptionDetails) throw Error(JSON.stringify(r.error ?? r.result.exceptionDetails));
  return r.result.result.value;
}
async function wait(check) {
  for(let n=0;n<180;n++) {if(await evaluate(check))return;await delay(500);}
  throw Error('Timeout '+check+' '+await evaluate('document.body.innerText.slice(-1300)'));
}
const navigate=async route=>{await send('Page.navigate',{url:'http://127.0.0.1:'+port+route});await delay(900);};
async function screenshot(name) {
  const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name),Buffer.from(r.result.data,'base64'));
}
function dataUrl(name) {
  if(path.basename(name)!==name)throw Error('Expected local sample basename');
  return 'data:image/png;base64,'+fs.readFileSync(path.join(folder,name)).toString('base64');
}
const markers={model:'Could not initialize the local LiteRT runtime',db:'resetReadyDatabase',learner:'Topic is locked until earlier approved topics are completed',
  word:'Word canvas unavailable',seg:'Invalid word image',alignment:'Missing expected sequence',language:'Unknown recognition token',
  practice:'INSERT INTO word_practice_attempts',entry:'baya.lastEntry',preprocess:'Invalid RGBA image dimensions.'};
async function runSample(row,mode) {
  const images=mode==='oracle'?row.units.map(u=>dataUrl(u.oracle)):[dataUrl(row.image)];
  return evaluate('('+benchmarkOne.toString()+')('+JSON.stringify({images,mode,strokes:row.strokes ?? []})+')');
}
// Executes the actual production implementations inside Chromium. No target or oracle boxes reach automatic modes.
async function benchmarkOne({images,mode,strokes}) {
  async function load(url) {
    const img=new Image(); img.src=url;await img.decode();
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0);return ctx.getImageData(0,0,c.width,c.height);
  }
  let crops=await Promise.all(images.map(load)),boxes=[],reasons=[];
  const start=performance.now();
  if(mode==='refined') {
    const r=await __r(ids.word).recognizeSegmentedImage(crops[0],mode,strokes);
    return {tokens:r.tokens,status:r.status,defaultReading:r.defaultReading,candidates:r.candidates,
      boxes:r.segments.map(s=>s.box),reasons:r.reasons,ms:r.processingTimeMs,predictions:r.raw.map(p=>p.primary)};
  }
  if(mode!=='oracle') {
    const {segment,cropGroup}=__r(ids.seg),image=crops[0];
    const segmentation=segment(image,mode,strokes);reasons=segmentation.reasons;
    boxes=segmentation.groups.map(g=>g.box);
    crops=boxes.map((_,i)=>cropGroup(image,segmentation,i));
  }
  const r=await __r(ids.word).recognizeImages(crops,reasons);
  return {tokens:r.tokens,status:r.status,defaultReading:r.defaultReading,candidates:r.candidates,boxes,reasons,
    ms:performance.now()-start, predictions:r.raw.map(p=>p.primary)};
}
function compatibleBoxes(actual,truth) {
  return actual.length===truth.length && actual.every((b,i)=>{
    const [x,y,r,t]=truth[i].box;
    const inter=Math.max(0,Math.min(r,b.right+1)-Math.max(x,b.left))*Math.max(0,Math.min(t,b.bottom+1)-Math.max(y,b.top));
    return inter/((r-x)*(t-y)+(b.right-b.left+1)*(b.bottom-b.top+1)-inter)>=0.5;
  });
}
async function benchmark() {
  const manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json')));
  const limit=Number(process.env.BAYA_WORD_CASES ?? 85);
  const results=[];
  for(const split of ['validation','test']) for(const row of manifest.filter(r=>r.split===split).slice(0,limit)) {
    const modes=['centroid','projection','hybrid'];
    if(genuine) modes.push('refined');
    if(row.units?.length && row.units.every(u=>u.oracle)) modes.unshift('oracle');
    for(const mode of modes) {
      let r;
      try {
        r=await runSample(row,mode);
      } catch(error) {
        r={tokens:[],status:'technical-error',defaultReading:'',candidates:[],boxes:[],reasons:[String(error)],ms:null,predictions:[]};
      }
      const distance=await evaluate('__r(ids.alignment).align('+JSON.stringify(row.tokens)+','+JSON.stringify(r.tokens)+').distance');
      const decision=genuine ? await evaluate('__r(ids.alignment).evaluateWord('+JSON.stringify({tokens:r.tokens,status:r.status})+',['+JSON.stringify(row.promptedTokens ?? row.tokens)+'])') : null;
      results.push({split,image:row.image,word:row.word,expected:row.tokens,mode,...r,distance,
        ...(decision ? {assessment:decision.status} : {}),
        promptedTokens:row.promptedTokens ?? row.tokens,
        segmented:mode==='oracle'||(row.units?.length ? compatibleBoxes(r.boxes,row.units) : null)});
    }
    if(results.length%32===0) console.log('Benchmarked',results.length,'configurations');
  }
  fs.writeFileSync(path.join(out,'benchmark.json'),JSON.stringify({source:genuine&&!pilotFixture?'genuine':'synthetic',hardware:os.cpus()[0].model,
    browser:await evaluate('navigator.userAgent'),backend:await evaluate('__r(ids.model).getBayaModel().then(m=>m.backend)'),results},null,2));
}
// These vector fixtures have synthetic stroke ownership. No boundaries or labels enter segment().
async function vectorEvidence(paths) {
  const service=__r(ids.word), seg=__r(ids.seg), evidence=[];
  for(const labels of [['be_bi','bo_bu'],['ba','ta'],['ba','ta','ta']]) {
    const w=160*labels.length,h=160;
    const strokes=labels.flatMap((label,i)=>paths[label].map(line=>line.map(([x,y])=>({x:(i*160+20+120*x)/w,y:(20+120*y)/h}))));
    const image=service.rasterWord({geometry:{width:w,height:h},strokes});
    for(const method of ['centroid','projection','hybrid']) {
      const t=performance.now(),s=seg.segment(image,method,strokes);
      const crops=s.groups.map((_,i)=>seg.cropGroup(image,s,i));
      const result=await service.recognizeImages(crops,s.reasons);
      const ms=performance.now()-t;
      const row={expected:labels,method,groups:s.groups,components:s.components,result,ms};
      if(evidence.length===0) {
        const panel=document.createElement('canvas');panel.width=w*2;panel.height=h*2;
        const ctx=panel.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,panel.width,panel.height);
        ctx.putImageData(image,0,0);const mask=ctx.createImageData(w,h);
        for(let i=0;i<s.labels.length;i++) {
          const id=s.labels[i],p=i*4;
          mask.data.set(id ? [0,0,0,255] : [255,255,255,255],p);
        }
        ctx.putImageData(mask,w,0);ctx.putImageData(image,0,h);
        for(const [i,g] of s.groups.entries()) {
          const b=g.box;ctx.strokeStyle=['#007581','#bb431b'][i%2];ctx.lineWidth=2;
          ctx.strokeRect(b.left,b.top+h,b.right-b.left+1,b.bottom-b.top+1);
          for(const c of s.components.filter(c=>g.members.includes(c.id))) {
            ctx.beginPath();ctx.moveTo(g.body.cx,g.body.cy+h);ctx.lineTo(c.cx,c.cy+h);ctx.stroke();
            ctx.fillStyle=ctx.strokeStyle;ctx.fillRect(c.cx-2,c.cy+h-2,5,5);
          }
          const crop=crops[i];ctx.putImageData(new ImageData(crop.data,crop.width,crop.height),w+i*160,h);
        }
        row.panels=panel.toDataURL('image/png').split(',')[1];
      }
      evidence.push(row);
    }
  }
  return evidence;
}
try {
  await send('Page.enable');
  if(process.env.BAYA_FORCE_WASM==='1') await send('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(navigator,'gpu',{get:()=>undefined})"});
  await send('Emulation.setDeviceMetricsOverride',{width:1152,height:768,deviceScaleFactor:1,mobile:false});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.ids={};const markers=${JSON.stringify(markers)};let def;
    Object.defineProperty(window,'__d',{configurable:true,get(){return def},set(v){def=function(f,id,...rest){
    const src=String(f);for(const [k,m] of Object.entries(markers))if(src.includes(m))ids[k]=id;return v(f,id,...rest)}}});`});
  await send('Network.enable');await navigate('/learner/setup');
  await wait('window.ids && ids.word!==undefined && ids.db!==undefined');
  await evaluate("(async()=>{sessionStorage.setItem('baya.browser.continue','1');const p=await __r(ids.learner).localLearnerService.saveProfile('Word QA');await __r(ids.entry).rememberEntry('learner',p.profile_id)})()");
  await wait('!!navigator.serviceWorker.controller');
  const runtime=await evaluate(`(async()=>{const t=performance.now(),m=await __r(ids.model).getBayaModel();
    return {backend:m.backend,modelInitializationMs:performance.now()-t,runtimeInitializationMs:m.runtimeInitializationMs,
      inputs:m.model.getInputDetails().map(d=>({name:d.name,dtype:d.dtype,shape:Array.from(d.shape)})),
      outputs:m.model.getOutputDetails().map(d=>({name:d.name,dtype:d.dtype,shape:Array.from(d.shape)}))}})()`);
  fs.writeFileSync(path.join(out,'runtime.json'),JSON.stringify(runtime,null,2));
  if(process.argv[3]==='optimization') {
    const { runStudy } = await import('./optimization/browser-study.mjs');
    await runStudy({folder,out,evaluate,dataUrl});
  }
  else if(process.argv[3]==='release') {
    assert.equal(await evaluate('__r(ids.practice).canPractice([{status:"completed"}])'),false);
    await navigate('/learner/word-practice');
    await wait('location.pathname==="/learner/lessons"');
    assert.equal(await evaluate('!!document.querySelector(\'[data-testid="writing-canvas"]\')'),false);
    fs.writeFileSync(path.join(out,'release.json'),JSON.stringify({previewDisabled:true,directRoute:'redirected to lessons'}));
  }
  else if(genuine) await benchmark();
  else if(process.argv[3]!=='ui') {
    if(process.argv[3]!=='diagnostics') await benchmark();
    const paths=JSON.parse(fs.readFileSync(path.join(folder,'qa-strokes.json')));
    const vectors=await evaluate('('+vectorEvidence.toString()+')('+JSON.stringify(paths)+')');
    fs.writeFileSync(path.join(out,'segmentation-panels.png'),Buffer.from(vectors[0].panels,'base64'));
    delete vectors[0].panels;
    fs.writeFileSync(path.join(out,'vector-cases.json'),JSON.stringify(vectors,null,2));
    const nlp=await evaluate('('+compareLookup.toString()+')()');
    fs.writeFileSync(path.join(out,'lookup.json'),JSON.stringify(nlp,null,2));
  }
  if(!['benchmark','diagnostics','genuine','pilot-fixture','release','optimization'].includes(process.argv[3])) {
    const topics=['topic-1-1','topic-1-2','topic-1-3','topic-1-4','topic-1-5','topic-2-1','topic-2-2','topic-kudlit-upper','topic-kudlit-lower','topic-3-1','topic-3-2'];
    await evaluate('(async()=>{for(const t of '+JSON.stringify(topics)+')await __r(ids.learner).localLearnerService.completeTopic(t)})()');
    await navigate('/learner/word-practice');
    const canvas='[data-testid="writing-canvas"]';
    await wait('document.querySelectorAll('+JSON.stringify(canvas)+').length===2');
    const paths=JSON.parse(fs.readFileSync(path.join(folder,'qa-strokes.json')));
    const click=async label=>evaluate('(()=>{const e=[...document.querySelectorAll("[role=button],button")].find(e=>e.textContent.trim().toLowerCase()==='+JSON.stringify(label.toLowerCase())+');if(!e)throw Error(document.body.innerText);e.click()})()');
    const count=()=>evaluate("__r(ids.db).getReadyDatabase().then(db=>db.getFirstAsync('SELECT count(*) AS n FROM word_practice_attempts')).then(r=>r.n)");
    const last=()=>evaluate("__r(ids.db).getReadyDatabase().then(db=>db.getFirstAsync('SELECT evidence FROM word_practice_attempts ORDER BY rowid DESC LIMIT 1')).then(r=>JSON.parse(r.evidence))");
    async function draw(index,parts) {
      const box=await evaluate('document.querySelectorAll('+JSON.stringify(canvas)+')['+index+'].getBoundingClientRect().toJSON()');
      for(const part of parts) for(const line of paths[part.label]) {
        const span=Math.min(part.w*box.width,box.height*.65);
        const origin=box.x+box.width*(part.x+part.w/2)-span/2;
        for(let j=0;j<line.length;j++){
          const [px,py]=line[j],x=origin+px*span,y=box.y+box.height/2+(py-.5)*span;
          await send('Input.dispatchMouseEvent',{type:j?'mouseMoved':'mousePressed',x,y,buttons:1,button:'left',clickCount:1});
        }
        const [px,py]=line.at(-1);
        await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',x:origin+px*span,y:box.y+box.height/2+(py-.5)*span});
      }
    }
    const evidence=[];
    async function check(name) {
      const before=await count();await click('Check my word');
      for(let i=0;i<160 && await count()===before;i++)await delay(250);
      assert.equal(await count(),before+1);
      const result=await last();evidence.push({name,...result});await screenshot(name+'.png');
    }
    await draw(0,[{label:'ba',x:.15,w:.7}]);await draw(1,[{label:'ta',x:.15,w:.7}]);await check('guided-bata');
    await click('Try again');await click('Try freehand (experimental)');
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    assert.equal(await evaluate('navigator.onLine'),false);
    for(const [name,labels] of [['offline-bata',['ba','ta']],['different-mata',['ma','ta']],['missing-ta',['ba']],['extra-ta',['ba','ta','ta']]]) {
      await draw(0,labels.map((label,i)=>({label,x:.1+i*.8/labels.length,w:.6/labels.length})));await check(name);await click('Try again');
    }
    await send('Page.reload',{ignoreCache:false});await delay(500);
    await wait('document.querySelectorAll('+JSON.stringify(canvas)+').length===1');
    assert.equal(await count(),5);assert.equal(await evaluate('navigator.onLine'),false);
    assert.deepEqual((await last()).result.tokens,evidence.at(-1).result.tokens);
    assert.equal(evidence[0].assessment.status,'correct');
    for(const row of evidence.slice(2)) assert.notEqual(row.assessment.status,'correct');
    fs.writeFileSync(path.join(out,'ui.json'),JSON.stringify({offlineRestart:true,attempts:evidence},null,2));
  }
} finally {ws.close();await browser.close();server.close();}

function compareLookup() {
  const {lessonWords,token,indexWords}=__r(ids.language);
  const byKey=indexWords(lessonWords), words=new Set(lessonWords.map(w=>w.word));
  const exact=tokens=>byKey.get(tokens.join('|')) ?? [];
  function enumerate(tokens) {
    let values=[''];
    for(const id of tokens) values=values.flatMap(prefix=>token(id).readings.map(s=>prefix+s));
    return values.filter(w=>words.has(w));
  }
  for(const w of lessonWords) if(JSON.stringify(exact(w.tokens).sort())!==JSON.stringify(enumerate(w.tokens).sort())) throw Error('Lookup mismatch');
  function time(fn) {
    const samples=[];
    for(let repeat=0;repeat<11;repeat++) {
      const start=performance.now();let matches=0;
      for(let i=0;i<1000;i++) for(const w of lessonWords) matches+=fn(w.tokens).length;
      if(!matches) throw Error('No dictionary matches');
      if(repeat) samples.push(performance.now()-start);
    }
    return samples;
  }
  return {queriesPerSample:1000*lessonWords.length,indexedMs:time(exact),enumeratedMs:time(enumerate)};
}
