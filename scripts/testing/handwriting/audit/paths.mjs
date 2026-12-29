// Run from repository root with Playwright on NODE_PATH. Only aggregate outcomes leave the browser.
import {createRequire} from 'node:module';
import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const {chromium} = createRequire(import.meta.url)('playwright');
const root = process.argv[2];
const out = 'docs/verification/handwriting-audit';
const post = process.argv.includes('--optimization');
const summary = JSON.parse(readFileSync(join(out, 'summary.json')));
const config = JSON.parse(readFileSync('apps/mobile/ml/bayaActiveModel.json'));
assert.equal(config.cacheKey, summary.bundle);
const bundle = await build({
  stdin: {resolveDir: process.cwd(), contents: `
    export {captureWritingRgba} from './apps/mobile/ml/writingRecognition';
    export {preprocessBayaImageWithTransform} from './apps/mobile/ml/bayaPreprocessing';
    export * from './apps/mobile/application/characterActivities/writingAssessment';
    export {recognizeQuizWriting, quizFrame} from './apps/mobile/application/characterActivities/quizWriting';
    export {validWritingCanvas} from './apps/mobile/content/writingCanvasValidation';
    export {getBayaModel} from './apps/mobile/ml/bayaModel';
    export {crossingMark} from './apps/mobile/application/wordRecognition/service';
    export {expectedAuxiliary} from './apps/mobile/ml/bayaClassLabels';`},
  resolveExtensions:['.web.ts','.ts','.js','.json'], target:'es2022', write:false,
  loader:{'.png':'empty'}, bundle:true, platform:'browser', format:'esm', define:{__DEV__:'false'},
});
const browser = await chromium.launch({channel:'chrome',headless:true});
try {
  const page = await browser.newPage(post ? {viewport:{width:390,height:844},deviceScaleFactor:3} : {});
  const origin = 'http://127.0.0.1:5199';
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    if (path === '/recognition.js') return route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text});
    if (path === '/') return route.fulfill({contentType:'text/html',body:'<!doctype html><title>BAYA path checks</title>',
      headers:{'Cross-Origin-Embedder-Policy':'require-corp','Cross-Origin-Opener-Policy':'same-origin'}});
    if (!/^\/(litert|assets\/models)\/[A-Za-z0-9_.\/-]+$/.test(path) || path.includes('..')) return route.abort();
    return route.fulfill({path:join('apps/mobile/public',path)});
  });
  await page.goto(origin);
  await page.evaluate(async () => {window.api = await import('/recognition.js');});
  if(post) await (await import('../optimization/viewports.mjs')).viewports(page);
  const result = await page.evaluate(async () => {
    // 15% of a short side and 7.5% of a long side, with enough travel.
    const geometry = {width:400,height:200};
    const strokes = [[{x:.1,y:.1},{x:.1,y:.18},{x:.1,y:.25}]];
    return {backend:(await api.getBayaModel()).backend, wide:{
      canvas:api.validWritingCanvas(strokes,geometry),practice:api.practiceInputIssue(strokes,geometry),
      quizFramed:!!api.quizFrame(strokes,geometry)}};
  });
  for (const [name,folder] of Object.entries({Validation:'frozen',Regression:'replay',External:'external'})) {
    const raw = readFileSync(join(root,folder,'common.jsonl'));
    const captured = JSON.parse(readFileSync(join(root,folder,'v6-final-topology.json')));
    const hash = createHash('sha256').update(raw).digest('hex');
    assert.equal(hash,summary.sets[name].input_sha256);
    assert.equal(hash,captured.sha256);
    assert.equal(captured.bundle,summary.bundle);
    const items = raw.toString().trim().split('\n').map(s=>JSON.parse(s));
    assert.equal(items.length,captured.rows.length);
    const negatives = new Set('bridge break cross extra loop truncate flatten bend omit multiple duplicate misplaced wrong-mark missing-above missing-below missing-virama'.split(' '));
    const cases = items.filter(({target,variant},i)=>{
      const r=captured.rows[i];
      assert.equal(r.target,target);
      assert.equal(r.variant,variant);
      return variant==='original' || (negatives.has(variant) && r.accepted);
    });
    const totals={};
    for(let i=0;i<cases.length;i+=20){
      await page.evaluate(async ({batch,counts,post})=>{
        const geometry={width:512,height:512};
        for(const {lines,target,variant} of batch){
          const s=lines.map(l=>l.map(([x,y])=>({x,y})));
          const group=variant==='original'?'original':'acceptedDefect';
          const t=counts[group]??={n:0,practice:0,quiz:0,practiceOnly:0,quizOnly:0,separate:0,canvasBlocked:0,alignedPractice:0};
          t.n++;
          if(!api.validWritingCanvas(s,geometry)){t.canvasBlocked++;continue;}
          const p=api.practiceInputIssue(s,geometry)?null:await api.assessPracticeWriting(s,geometry,target);
          const q=await api.recognizeQuizWriting(s,geometry,target);
          const practice=p?.attempt?.result==='valid';
          const quiz=typeof q!=='string' && !!api.assessQuizWriting(q,target).answer;
          if(practice)t.practice++;
          if(quiz)t.quiz++;
          if(practice && !quiz)t.practiceOnly++;
          if(!practice && quiz)t.quizOnly++;
          if(q==='separate-ink')t.separate++;
          if(post && q==='separate-ink'){
            const trial=await api.recognizeQuizWriting(s,geometry,target,'detached-cross-v1');
            if(typeof trial!=='string' && api.assessQuizWriting(trial,target).answer)
              t.recovered=(t.recovered??0)+1;
          }
          if(practice && p.ranked[0].shape?.alignment)t.alignedPractice++;
          if(group==='original' && api.expectedAuxiliary(target).modifier==='virama'){
            const v=counts.virama??={n:0,practice:0,quiz:0,lastTwoCross:0,indeterminate:0};
            v.n++;v.practice+=Number(practice);v.quiz+=Number(quiz);
            const cross=api.crossingMark(s.slice(-2),geometry);
            if(cross===true)v.lastTwoCross++;
            if(cross===undefined)v.indeterminate++;
          }
        }
        return counts;
      },{batch:cases.slice(i,i+20),counts:totals,post}).then(counts=>Object.assign(totals,counts));
    }
    assert.equal(totals.original.n,590);
    assert.equal(totals.acceptedDefect.n,summary.sets[name].groups.structure[0]);
    assert.equal(totals.virama.n,140);
    result[name]=totals;
    console.log(name,totals);
  }
  console.log(result.backend,result.wide);
  if(post)assert.ok(result.wide.canvas && !result.wide.practice && result.wide.quizFramed);
  writeFileSync(join(post?'docs/verification/handwriting-optimization':out,'paths.json'),JSON.stringify(result,null,2)+'\n');
} finally {
  await browser.close();
}
