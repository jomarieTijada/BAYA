import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

export async function replay({evaluate,active}) {
  const root = process.env.BAYA_COMMON_REPLAY;
  const raw = fs.readFileSync(path.join(root,'common.jsonl'),'utf8');
  const inputs = raw.trim().split('\n').map(line=>JSON.parse(line)).map(({target,variant,lines})=>({target,variant,lines}));
  const rows = [];
  const device = await evaluate('(async()=>{const l=await api.getBayaModel();return {backend:l.backend,userAgent:navigator.userAgent}})()');
  for(let i=0;i<inputs.length;i+=12) {
    rows.push(...await evaluate('('+measure.toString()+')('+JSON.stringify(inputs.slice(i,i+12))+')'));
    if(i%240===0) console.log(active.id,i,inputs.length);
  }
  const words = await evaluate('('+wordChecks.toString()+')()');
  const result = {device, bundle:active.cacheKey, sha256:createHash('sha256').update(raw).digest('hex'), rows, words};
  const name = active.profile.endsWith('_topology') ? active.id+'-topology' : active.id;
  fs.writeFileSync(path.join(root,name+'.json'),JSON.stringify(result));
  console.log(active.id,rows.length,device,words.length);
}

async function measure(inputs) {
  const {api} = window;
  const geometry={width:512,height:512};
  const rows=[];
  window.samples ??= {};
  for (const {target,variant,lines} of inputs) {
    const strokes=lines.map(line=>line.map(([x,y])=>({x,y})));
    if(variant==='original') window.samples[target] ??= {strokes,geometry};
    const start=performance.now();
    // Removing the body can leave a single dot. Keep it in the denominator
    // as insufficient input, without trying to scale a zero-width drawing.
    if (api.strokeExtent(strokes,geometry) === 0) {
      rows.push({target,variant,accepted:false,reason:'insufficient-input',ms:performance.now()-start});
      continue;
    }
    const image=api.captureWritingRgba(strokes,geometry);
    const data=image.slice();
    if(variant==='thin'||variant==='bold') {
      const op=variant==='thin'?Math.max:Math.min;
      for(let i=4*513;i<image.length-4*513;i+=4)
        data[i]=data[i+1]=data[i+2]=op(image[i],image[i-4],image[i+4],image[i-2048],image[i+2048]);
    }
    const prepared=api.preprocessBayaImageWithTransform({...geometry,data});
    const ranked=await api.recognizePrepared(prepared,1);
    const ms=performance.now()-start;
    const top=ranked[0];
    const decision=api.assessRecognition(ranked,target==='no_class'?undefined:target);
    const accepted=decision.status==='recognized' && decision.accepted;
    const wrong=api.assessRecognition(ranked,top.label==='a'?'ba':'a');
    if (wrong.status==='recognized'&&wrong.accepted) throw Error('Wrong prompt accepted');
    rows.push({target,variant,predicted:top.label,confidence:top.probability,validity:top.validityProbability,
      reason:accepted?'pass':decision.reason??top.shape?.reason??decision.status,accepted,ms,
      topology:top.shape?.topology});
  }
  return rows;
}

async function wordChecks(){
  const {api,samples}=window;
  const rows=[];
  for(const {tokens} of api.lessonWords) {
    const fields=tokens.map(t=>samples[t]);
    if(fields.some(f=>!f)) throw Error('Missing word unit');
    const strokes=fields.flatMap((f,i)=>f.strokes.map(l=>l.map(({x,y})=>({x:(i+.1+.8*x)/fields.length,y:.1+.8*y}))));
    const field={geometry:{width:512*fields.length,height:512},strokes};
    for(const input of [{mode:'guided',fields},{mode:'freehand',field}]){
      const result=await api.recognizeWord(input);
      const grade=api.evaluateWord(result,[tokens]);
      rows.push({mode:input.mode,length:tokens.length,status:grade.status,errors:grade.alignment?.distance??tokens.length});
    }
  }
  return rows;
}
