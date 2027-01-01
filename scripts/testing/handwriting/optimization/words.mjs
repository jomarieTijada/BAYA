import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {inputs} from './probe.mjs';

// Compose isolated originals, preserving aspect, pen paths, taps and source IDs.
export function compose(sources, variant) {
  const expected = sources.map(s => s.target);
  const drawn = sources.slice();
  if (variant === 'missing') drawn.splice(1,1);
  if (variant === 'extra') drawn.splice(1,0,sources[0]);
  const guided = variant === 'guided';
  const step = variant === 'tight' ? 132 : variant === 'wide' ? 260 : 180;
  const geometry = {width: guided ? 200 : 200 + step * (drawn.length - 1), height:200};
  const fields = drawn.map(({lines}, i) => {
    const x = lines.flat().map(p => p[0]), y = lines.flat().map(p => p[1]);
    const cx = (Math.min(...x)+Math.max(...x))/2, cy = (Math.min(...y)+Math.max(...y))/2;
    const extent = Math.max(Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y));
    const scale = (variant === 'mixed' && i === 1 ? 76 : 130) / extent;
    const dx = variant === 'offscreen' && !i ? -1 : 100 + (guided ? 0 : i*step);
    return {geometry,strokes:lines.map(l=>l.map(([u,v])=>({
      x:(dx+(u-cx)*scale)/geometry.width, y:(100+(v-cy)*scale)/geometry.height,
    })))};
  });
  const ordered = fields.flatMap(({strokes},i) => strokes.map((line,j) => ({line,i,j})));
  if (variant === 'late') ordered.sort((a,b)=>a.j-b.j);
  const owners = fields.map((_,i)=>ordered.flatMap((item,k)=>item.i===i ? [k] : []));
  const input = guided ? {mode:'guided', fields}
    : {mode:'freehand', field:{geometry, strokes:ordered.map(item=>item.line)}};
  return {variant,expected,owners,input};
}

function distance(expected, actual) {
  let row = Array.from({length:actual.length+1},(_,i)=>i);
  for (const token of expected) {
    const next = [row[0]+1];
    actual.forEach((id,j)=>next.push(Math.min(next[j]+1,row[j+1]+1,row[j]+Number(token!==id))));
    row = next;
  }
  return row.at(-1);
}

export function score({expected,owners}, {segments,grade}) {
  const same = (a,b)=>a.length===b.length && a.every((n,i)=>n===b[i]);
  const ids = segments.map(s=>[...s.strokeIds].sort((a,b)=>a-b));
  const actual = segments.map(s=>s.validatedToken ?? '?');
  const edits = distance(expected,actual);
  return {n:1, characters:expected.length, edits,
    segmented:Number(ids.length===owners.length && ids.every((v,i)=>same(v,owners[i]))),
    covered:Number(same(ids.flat().sort((a,b)=>a-b),owners.flat().sort((a,b)=>a-b))),
    unresolved:actual.filter(t=>t==='?').length, exact:Number(!edits),
    correct:Number(grade==='correct'),abstained:Number(grade==='uncertain'),technical:Number(grade==='technical-error')};
}

async function run(batch) {
  const results=[];
  for (const {input,expected} of batch) {
    const r = await window.api.recognizeWord(input);
    if(r.status==='technical-error'){
      throw Error(JSON.stringify({mode:input.mode,reasons:r.reasons,segments:r.segments.map(s=>s.reason)}));
    }
    const grade = window.api.evaluateWord(r,[expected]).status;
    if (grade !== 'correct' && r.status !== 'recognized' && (r.tokens.length || r.candidates.length))
      throw Error('Unexpected output on incomplete word');
    results.push({grade,segments:r.segments.map(({validatedToken,strokeIds})=>({validatedToken,strokeIds}))});
  }
  return results;
}

export async function words(evaluate, active) {
  const backend = await evaluate('(async()=> (await api.getBayaModel()).backend)()');
  const report = {bundle:active.cacheKey,capture:active.capture,profile:active.profile,backend,sets:{}};
  const digest=createHash('sha256');
  for (const split of ['frozen','replay','external']) {
    const originals = new Map();
    for (const r of inputs(split,'core'))
      if (r.variant==='original' && !originals.has(r.target)) originals.set(r.target,r);
    assert.equal(originals.size,59);
    const sorted = [...originals.keys()].sort();
    const cases = [];
    for (let i=0;i<59;i+=3) {
      const sources = [0,1,2].filter(j=>i+j<59).map(j=>originals.get(sorted[(i+j)*19%59]));
      const modes=['guided','freehand'];
      if (i%15===0) modes.push('late','tight','wide','mixed','missing','extra','offscreen');
      cases.push(...modes.map(mode=>compose(sources,mode)));
    }
    if (active.id==='v7a-standard' && split==='frozen') {
      const lessons=await evaluate('api.lessonWords.map(w=>w.tokens)');
      const more = [...lessons,lessons.flat().slice(0,10)];
      for (const [i,tokens] of more.entries()) {
        const sources=tokens.map(id=>originals.get(id));
        assert(sources.every(Boolean));
        for(const mode of ['guided','freehand']){
          const prefix=i===lessons.length?'long':'lesson';
          cases.push({...compose(sources,mode),variant:prefix+'-'+mode});
        }
      }
      const wrong=compose(['be_bi','ta'].map(id=>originals.get(id)),'guided');
      cases.push({...wrong,variant:'wrongModifier',expected:['bo_bu','ta']});
      const gap=compose(['ba','a','ta'].map(id=>originals.get(id)),'guided');
      gap.input.fields[1].strokes=[[{x:.1,y:.1},{x:.9,y:.9}]];
      cases.push({...gap,variant:'unresolvedGap',expected:['ba','ta']});
    }
    digest.update(JSON.stringify(cases));
    const totals = report.sets[split]={};
    for(let i=0;i<cases.length;i+=6){
      const batch=cases.slice(i,i+6);
      const rows=await evaluate('('+run.toString()+')('+JSON.stringify(batch)+')');
      assert.equal(rows.length,batch.length);
      rows.forEach((r,j)=>{
        const c=batch[j], t=totals[c.variant] ??= {};
        for(const [k,n] of Object.entries(score(c,r))) t[k]=(t[k]??0)+n;
      });
    }
    for (const [v,t] of Object.entries(totals)) {
      assert.equal(t.technical,0);
      if (['missing','extra','offscreen','wrongModifier','unresolvedGap'].includes(v)) assert.equal(t.correct,0);
      t.cer=t.edits/t.characters;
      t.wer=1-t.exact/t.n;
    }
    console.log(active.capture??active.id,split,totals.freehand);
  }
  report.inputSha256=digest.digest('hex');
  writeFileSync('docs/verification/handwriting-optimization/words-'+(active.capture??active.id)+'.json',JSON.stringify(report,null,2)+'\n');
}
