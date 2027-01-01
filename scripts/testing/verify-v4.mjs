import { build } from 'esbuild';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { openTestBrowser } from './device-browser.mjs';

const publicRoot = path.resolve('apps/mobile/public');
// Historical Python fixtures are for the exported spatial profile only.
const selected = process.env.BAYA_V6_ORACLE ? ['v6-final'] :
  (process.env.BAYA_COMMON_REPLAY || process.env.BAYA_OPTIMIZATION || process.env.BAYA_WORD_PROBE)
    && process.argv[2] && process.argv.slice(2);
const snapshot = selected && JSON.parse(execFileSync(process.execPath,
  ['apps/mobile/scripts/select-model.mjs', '--snapshot', ...selected]));
const active = JSON.parse(snapshot ? snapshot['ml/bayaActiveModel.json'] : fs.readFileSync('apps/mobile/ml/bayaActiveModel.json'));
const directory = path.posix.dirname(active.model);
const fixtures = path.resolve('scripts/testing/handwriting/fixtures');
const cases = JSON.parse(
  fs.readFileSync(path.join(fixtures, 'notebook-results.json'))
);
const privateBundle = active.id==='v7a-standard' ? path.resolve('apps/mobile/model-bundles/v7a-standard') : null;
const classes = JSON.parse(
  fs.readFileSync(path.join(privateBundle ?? path.join(publicRoot,directory), 'labels.json'))
).classes;
const bundle = await build({
  plugins: snapshot ? [{name:'verified-selection',setup(builder) {
    builder.onLoad({filter:/baya(Bundle\.ts|ActiveModel\.json)$/}, ({path:file})=>({
      contents:snapshot['ml/'+path.basename(file)],loader:file.endsWith('.ts')?'ts':'json',
    }));
  }}] : [],
  stdin: {
    contents: `export * from './apps/mobile/ml/writingRecognition';
export {assessPracticeWriting,assessQuizWriting} from './apps/mobile/application/characterActivities/writingAssessment';
export {recognizeQuizWriting} from './apps/mobile/application/characterActivities/quizWriting';
export {validateShape} from './apps/mobile/ml/referenceBank';
export {reference} from './apps/mobile/ml/modelAssets';
export {describeTopology} from './apps/mobile/ml/v6Topology';
export {validWritingCanvas} from './apps/mobile/content/writingCanvasValidation';
export {labels} from './apps/mobile/ml/bayaBundle';
export {compareReference, learnerFields, eiStructure} from './apps/mobile/ml/handwritingShape';
export {reference_embeddings, similarity_policy} from './apps/mobile/ml/bayaBundle';
export {assessRecognition, canAwardWritingMastery} from './apps/mobile/ml/recognitionReliability';
export * from './apps/mobile/ml/bayaPreprocessing';
export {disposeBayaModel,runHybridInference,getBayaModel} from './apps/mobile/ml/bayaModel';
export {lessonWords} from './apps/mobile/application/wordRecognition/language';
export {evaluateWord} from './apps/mobile/application/wordRecognition/alignment';
export {recognizeImages,recognizeWord} from './apps/mobile/application/wordRecognition/service';`,
    resolveDir: process.cwd(),
  },
  resolveExtensions: ['.web.ts', '.ts', '.js', '.json'],
  bundle: true,
  write: false,
  format: 'esm',
  loader: { '.png': 'empty' },
  platform: 'browser',
  target: 'es2022',
  define: { 'process.env.EXPO_PUBLIC_BAYA_INFERENCE_WORKER':'"0"', __DEV__: process.env.BAYA_VERIFY_DIAGNOSTICS ? 'true' : 'false' },
});
const dist = path.resolve(process.env.BAYA_WEB_OUTPUT_DIR || 'apps/mobile/dist');
let preparing = false, disconnected = false;
let modelFailure = true,
  referenceFailure = false;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost').pathname;
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  if (disconnected) return res.writeHead(503).end();
  if (url === '/' && !preparing)
    return res.end('<!doctype html><title>BAYA verification</title>');
  if (modelFailure === 'corrupt' && url.endsWith('.tflite')) return res.end('damaged');
  if (referenceFailure === 'corrupt' && url.includes('reference_templates/')) return res.end('damaged');
  if (url === '/assessment.js') {
    res.setHeader('Content-Type', 'text/javascript');
    return res.end(bundle.outputFiles[0].contents);
  }
  const privatePath=privateBundle && url.startsWith('/'+directory+'/') && url.slice(directory.length+2);
  const file = privatePath && Object.hasOwn(active.sha256,privatePath) ? path.join(privateBundle,privatePath) : url.startsWith('/fixture/')
    ? path.join(fixtures, path.basename(url))
    : path.resolve(preparing || url === '/sw.js' ? dist : publicRoot, url==='/'?'index.html':'.'+url);
  if (
    !(privateBundle && file.startsWith(privateBundle+path.sep)) && !file.startsWith(fixtures + path.sep) &&
    !file.startsWith(dist + path.sep) && !file.startsWith(publicRoot + path.sep)
  )
    return res.writeHead(403).end();
  if (
    !fs.existsSync(file) ||
    (modelFailure && url.endsWith('.tflite')) ||
    (referenceFailure && url.includes('reference_templates/'))
  )
    return res.writeHead(503).end();
  res.setHeader(
    'Content-Type',
    file.endsWith('.html') ? 'text/html' : file.endsWith('.js')
      ? 'text/javascript'
      : file.endsWith('.wasm')
        ? 'application/wasm'
        : file.endsWith('.png')
          ? 'image/png'
          : 'application/octet-stream'
  );
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
let browser, ws;
try {
  const port = server.address().port;
  browser = await openTestBrowser(port);
  ws = new WebSocket(browser.target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const r = JSON.parse(e.data);
    pending.get(r.id)?.(r);
    pending.delete(r.id);
  };
  const call = (method, params) =>
    new Promise((resolve) => {
      const n = ++id;
      pending.set(n, resolve);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  await call('Page.navigate', { url: 'http://127.0.0.1:' + port });
  await delay(350);
  const evaluate = async (expression) => {
    const { result, error } = await call('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (error || result.exceptionDetails)
      throw Error(JSON.stringify(error ?? result.exceptionDetails));
    return result.result.value;
  };
  if (process.env.BAYA_FORCE_WASM) await evaluate("Object.defineProperty(navigator,'gpu',{value:undefined}) && true");
  const memory = async stage => {
    if(process.env.BAYA_REPORT_MEMORY)
      console.log(stage,JSON.stringify((await call('Runtime.getHeapUsage')).result));
  };
  await memory('Before module');
  await evaluate(`(async()=>{
    const originalInfo = console.info;
    console.info = (message, ...args) => {
      if (message === '[BAYA V4] Reference comparison') window.lastComparison = JSON.parse(args[0]);
      else originalInfo.call(console, message, ...args);
    };
    window.api=await import('/assessment.js');
    window.readImage=async url=>{
      const src=await fetch(url);
      const bitmap=await createImageBitmap(await src.blob());
      const canvas=new OffscreenCanvas(bitmap.width,bitmap.height);
      const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();
      return ctx.getImageData(0,0,canvas.width,canvas.height);
    };

    window.prepare=async url=>api.preprocessBayaImageWithTransform(await readImage(url));
    window.grade=async (url,target,legacyParity=false)=>{
      const p=await prepare(url);
      const [top]=await api.recognizePrepared(p,1,{expectedCharacter:target});
      if (legacyParity) {
        // Compare the historical numerical result even for samples that now
        // stop at the OCR gate. Keep this entirely outside the app decision.
        const decision=api.assessRecognition([top],target);
        if ((top.probability<.8||top.label!==target) && (decision.status!=='rejected'||top.shape))
          throw Error('Expected early OCR rejection');
        const {embedding}=await api.runHybridInference(p.imageData);
        const diagnostic={expected:target,predicted:top.label,confidence:top.probability};
        top.shape=await api.validateShape(p.ink,embedding,target,diagnostic);
      }
      return {...top,inkHash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',p.ink)),v=>v.toString(16).padStart(2,'0')).join('')};
    };
    window.probeReference=async()=>{
      const p=await prepare('/fixture/valid-vowel.png');
      const {embedding}=await api.runHybridInference(p.imageData);
      await api.validateShape(p.ink,embedding,'a');
    };
    try{await grade('/fixture/valid-vowel.png','a');}catch{return;}
    throw Error('Model failure did not prevent recognition');
  })()`);
  modelFailure = 'corrupt';
  await evaluate(`(async()=>{try{await grade('/fixture/valid-vowel.png','a');}catch{return;}throw Error('Corrupt model passed');})()`);
  modelFailure = false;
  referenceFailure = true;
  await evaluate(
    `(async()=>{try{await probeReference();}catch(e){return;}throw Error('Missing reference passed');})()`
  );
  referenceFailure = 'corrupt';
  await evaluate(`(async()=>{try{await probeReference();}catch{return;}throw Error('Corrupt reference passed');})()`);
  await evaluate(`(async()=>{try{api.preprocessBayaImageWithTransform(new ImageData(32,32));}catch(e){if(e.code==='INSUFFICIENT_INPUT')return;throw e;}throw Error('Blank passed');})()`);
  referenceFailure = false;
  if (process.env.BAYA_TOPOLOGY_ORACLE) {
    const {verifyTopology} = await import('./handwriting/optimization/oracle.mjs');
    await verifyTopology({evaluate,active,directory});
  } else if (process.env.BAYA_WORD_PROBE) {
    const {words} = await import('./handwriting/optimization/words.mjs');
    await words(evaluate, active);
  } else if (process.env.BAYA_OPTIMIZATION) {
    const { probe } = await import('./handwriting/optimization/probe.mjs');
    await probe(evaluate, active);
  } else if (process.env.BAYA_CHARACTER_FORMS) {
    const { verifyForms } = await import('./handwriting/character-forms.mjs');
    await verifyForms(evaluate);
  } else if (process.env.BAYA_COMMON_REPLAY) {
    const { replay } = await import('./handwriting/v6-replay.mjs');
    await replay({evaluate, active});
  } else if (privateBundle) {
    await evaluate('probeReference()');
    console.log('V7A model and reference integrity controls passed');
  } else if (active.id === 'v6-final') {
    const { verifyV6 } = await import('./handwriting/verify-v6.mjs');
    await verifyV6({evaluate,directory});
  } else if (process.env.BAYA_GENERAL_AUDIT) {
    const { replay } = await import('./handwriting/general/replay.mjs');
    await replay({evaluate, active, directory, classes});
  } else if (process.env.BAYA_VALIDATION_REPORT) {
    const { audit } = await import('./handwriting/validation-audit.mjs');
    await audit({evaluate, active, directory, classes});
  } else {
  // Approximate centrelines from the landscape phone report. The model
  // identified E/I confidently despite a single kink in the lower stroke.
  const incompleteEI = [
    [[1017,565],[1013,576],[1011,593],[1011,611],[1015,624],[1021,632],[1032,636],[1048,636],[1070,634],[1090,630],[1124,620],[1165,610],[1208,601],[1242,598],[1276,597],[1312,600],[1340,606],[1360,612],[1380,619]],
    [[1055,754],[1078,753],[1103,751],[1137,746],[1163,743],[1182,742],[1192,744],[1190,750],[1186,770],[1191,773],[1200,772],[1216,768],[1233,762],[1254,754],[1267,751],[1273,751]],
  ];
  if (active.id === 'v5-hybrid') {
    const {verifyV5} = await import('./v5-cases.mjs');
    await verifyV5({evaluate,active,cases,fixtures,directory,classes});
    const sketch=await evaluate(`(async()=>{
      const strokes=${JSON.stringify(incompleteEI)}.map(line=>line.map(([x,y])=>({x:(x-580)/1140,y:(y-384)/613})));
      const [top]=await api.recognizeWriting(strokes,{width:1140,height:613},1,{expectedCharacter:'e_i'});
      return {label:top.label,accepted:!!top.shape?.passed};
    })()`);
    if (['ocr_snn_ssim_structure','ocr_snn_ssim_local','ocr_snn_ssim_generalized'].includes(active.profile) && sketch.accepted) throw Error('Incomplete E/I was accepted');
    console.log('Incomplete E/I sketch',sketch);
  } else {
  const {verifyStrokes} = await import('./v5-cases.mjs');
  const edits=await verifyStrokes(evaluate);
  console.log('Stroke replay',edits.filter(row=>row.variant==='original'&&row.accepted).length,'originals accepted, edits accepted',edits.filter(row=>row.variant!=='original'&&row.accepted).map(row=>row.variant));
  await evaluate(`(async()=>{
    const geometry = { width: 1140, height: 613 };
    const strokes = ${JSON.stringify(incompleteEI)}.map(line => line.map(([x,y]) =>
      ({ x: (x-580)/geometry.width, y: (y-384)/geometry.height })));
    const predictions = await api.recognizeWriting(strokes, geometry, 3, {expectedCharacter:'e_i'});
    const decision = api.assessRecognition(predictions);
    const top = predictions[0];
    if (decision.status !== 'recognized' || top.label !== 'e_i' || top.shape.passed ||
        top.shape.vowelIssue !== 'lower-wave' ||
        api.canAwardWritingMastery({ strokes, geometry, target:'e_i', decision }))
      throw Error('Incomplete E/I should require a retry: ' + JSON.stringify(top));
    for (let i = 0; i < 4; i++) {
      const example = await grade('/${directory}/reference_templates/e_i/0'+i+'.png', 'e_i');
      if (example.label !== 'e_i' || !example.shape.passed)
        throw Error('E/I reference ' + i + ' failed: ' + JSON.stringify(example));
    }
  })()`);
  console.log('Incomplete E/I blocked from mastery and all four E/I references accepted.');
  for (const item of cases) {
    const top = await evaluate(
      `grade('/fixture/${item.name}.png','${item.target}',true)`
    );
    if (
      top.inkHash !== item.inkHash ||
      top.label !== item.label ||
      Math.abs(top.probability - item.confidence) > 0.0002 ||
      top.shape.passed !== item.metrics.passed
    )
      throw Error('Parity: ' + item.name + ' ' + JSON.stringify(top));
    if (process.env.BAYA_VERIFY_DIAGNOSTICS && item.references) {
      const {references} = await evaluate('window.lastComparison');
      if (references.length !== item.references.length) throw Error('Incomplete reference diagnostics');
      for (const [i, expected] of item.references.entries()) {
        for (const [key,value] of Object.entries(expected)) {
          if (typeof value === 'number' && Math.abs(references[i][key]-value) > 0.0002)
            throw Error('Per-reference parity: '+item.name+' '+i+' '+key);
        }
        if (references[i].failed.join(',') !== 'fusion') throw Error('Incorrect A rejection diagnostic');
      }
    }
    for (const [key, value] of Object.entries(item.metrics))
      if (
        typeof value === 'number' &&
        Math.abs(top.shape[key] - value) > 0.0002
      )
        throw Error('Metric parity: ' + item.name + ' ' + key);
    console.log(
      item.name,
      top.label,
      top.label === item.target && top.shape.passed ? 'accepted' : 'retry'
    );
  }
  let accepted = 0;
  for (const label of classes) {
    const top = await evaluate(
      `grade('/${directory}/reference_templates/${label}/00.png','${label}')`
    );
    accepted += Number(top.label === label && top.shape.passed);
  }
  const checks = await evaluate(`(async()=>{
    const a=await readImage('/fixture/historical-ba.png'),b=await readImage('/${directory}/reference_templates/ta/00.png'),x=await readImage('/fixture/phone-1.png');
    const [good,bad]=await Promise.all([api.recognizeImages([a,b]),api.recognizeImages([a,x])]);
    return [api.evaluateWord(good,[['ba','ta']]).status,good.tokens,api.evaluateWord(bad,[['ba','ta']]).status];
  })()`);
  console.log(
    JSON.stringify({
      accepted,
      referenceClasses: classes.length,
      wordChecks: checks,
    })
  );
  if (
    checks[0] !== 'correct' ||
    checks[2] !== 'uncertain' ||
    accepted !== classes.length
  )
    throw Error('Reference or word checks failed');
  }
  }
  // Exercise the generated release worker with the host unreachable and the compiled model discarded.
  if (process.env.BAYA_VERIFY_OFFLINE) {
    await memory('After checks');
    const manifest=JSON.parse(fs.readFileSync(path.join(dist,'offline-manifest.json')));
    if (manifest.model !== active.cacheKey) throw Error('Rebuild web export before testing offline.');
    preparing=true;
    const state=await evaluate(`(async()=>{
      await navigator.serviceWorker.register('/sw.js');
      const {active}=await navigator.serviceWorker.ready;
      const channel=new MessageChannel();
      const result=new Promise(resolve=>channel.port1.onmessage=e=>resolve(e.data));
      active.postMessage({type:'BAYA_PREPARE'},[channel.port2]);
      const report=await result;
      await api.disposeBayaModel();
      return [report.phase,report.verifiedFiles,report.totalFiles,report.error];
    })()`);
    if(state[0]!=='validating'||state[1]!==state[2])throw Error(JSON.stringify(state));
    disconnected=true;
    try {
      const top=await evaluate(`window.gradeNormalized ? window.gradeNormalized('ta',0) : grade('/${directory}/reference_templates/ta/00.png','ta')`);
      if(top.label!=='ta'||!top.shape.passed)throw Error('Offline assessment failed');
      await memory('After offline reload');
      console.log('Cold offline inference passed with '+state[1]+' verified release assets.');
    } finally {disconnected=false;}
  }
} finally {
  ws?.close();
  await browser?.close();
  server.close();
}
