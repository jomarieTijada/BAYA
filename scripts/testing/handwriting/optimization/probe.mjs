import {readFileSync,writeFileSync,appendFileSync,existsSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {variants} from './variants.mjs';

const work='tmp/baya-opt';
const archive=process.env.BAYA_OPT_INPUTS || 'tmp/recognition-audit-20261227';
const sha=data=>createHash('sha256').update(data).digest('hex');
export function inputs(split, mode) {
  if(mode==='png')return JSON.parse(readFileSync(work+'/'+split+'-pairs.json'));
  const data=readFileSync(archive+'/'+split+'/common.jsonl');
  const sets=JSON.parse(readFileSync('docs/verification/handwriting-audit/summary.json')).sets;
  if(sha(data)!==sets[({replay:'Regression',frozen:'Validation',external:'External'})[split]].input_sha256)
    throw Error('Unexpected dataset');
  const rows=data.toString().trim().split('\n').map((l,i)=>({...JSON.parse(l),id:i}));
  if(mode==='core')return rows.filter(r=>!['pose','gentle','thin','bold','reverse','retrace','small-offset','spacing','angular','touch-gap'].includes(r.variant));
  const groups=Object.groupBy(rows.filter(r=>r.variant==='original'),r=>r.target);
  return Object.values(groups).flatMap(([{id,target,lines}])=>variants(lines).map(v=>({...v,target,id})));
}

export async function probe(evaluate,active) {
  const meta=await evaluate('(async()=>({backend:(await api.getBayaModel()).backend,dpr:devicePixelRatio,viewport:[innerWidth,innerHeight]}))()');
  console.log(meta);
  const folder=work+'/'+(process.env.BAYA_OPT_RUN||'desktop');
  mkdirSync(folder,{recursive:true});
  for(const spec of process.env.BAYA_OPTIMIZATION.split(',')){
    const [split,mode]=spec.split('-');
    const cases=inputs(split,mode);
    const dest=folder+'/'+spec;
    const source=JSON.parse(readFileSync('docs/verification/handwriting-optimization/baseline.json'));
    const key={bundle:active.cacheKey,model:active.modelIntegrity,policy:active.profile,reference:source.bank,
      revision:source.revision,probe:sha(readFileSync(new URL(import.meta.url))),input:sha(JSON.stringify(cases)),...meta};
    const header=JSON.stringify(key);
    let n=0;
    if(existsSync(dest+'.jsonl')){
      if(readFileSync(dest+'.json','utf8')!==header)throw Error('Changed inputs, run in a new folder');
      n=readFileSync(dest+'.jsonl','utf8').trim().split('\n').filter(Boolean).length;
    } else writeFileSync(dest+'.json',header);
    for(;n<cases.length;){
      const batch=cases.slice(n,n+(mode==='capture'?18:10));
      if(mode!=='core')while(batch.at(-1).id===cases[n+batch.length]?.id)batch.push(cases[n+batch.length]);
      const rows=await evaluate('('+measure.toString()+')('+JSON.stringify(batch)+',"'+mode+'")');
      appendFileSync(dest+'.jsonl',rows.map(x=>JSON.stringify(x)+'\n').join(''));
      n+=rows.length;
      if(n%180===0||n===cases.length)console.log(spec,n,cases.length);
    }
  }
}

// Runs in an isolated browser page with the application modules and real LiteRT model.
async function measure(batch,mode){
  const {api}=window, {classes}=api.labels;
  const rows=[];
  const hash=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),b=>b.toString(16).padStart(2,'0')).join('');
  const stats=(ink,w,h)=>{
    let x0=w,x1=-1,y0=h,y1=-1,n=0,edge=0;
    for(let i=0;i<ink.length;i++)if(ink[i]>127){
      const x=i%w,y=Math.floor(i/w);
      n++; x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      edge+=Number(!x||ink[i-1]<=127)+Number(x===w-1||ink[i+1]<=127)+Number(!y||ink[i-w]<=127)+Number(y===h-1||ink[i+w]<=127);
    }
    const width=x1-x0+1,height=y1-y0+1;
    return {width,height,coverage:n/(w*h),aspect:width/height,widthProxy:2*n/edge,relativeWidth:2*n/edge/Math.max(width,height)};
  };
  function render(strokes,g,width,extent){
    const canvas=document.createElement('canvas');
    canvas.width=extent?512:Math.round(g.width);canvas.height=extent?512:Math.round(g.height);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    const x=strokes.flat().map(p=>p.x*g.width),y=strokes.flat().map(p=>p.y*g.height);
    const factor=extent?extent/Math.max(Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y)):1;
    const dx=extent?256-(Math.max(...x)+Math.min(...x))*factor/2:0;
    const dy=extent?256-(Math.max(...y)+Math.min(...y))*factor/2:0;
    ctx.fillStyle='black';ctx.lineWidth=width;ctx.lineCap=ctx.lineJoin='round';
    for(const l of strokes){
      const pts=l.map(p=>[p.x*g.width*factor+dx,p.y*g.height*factor+dy]);
      ctx.beginPath();
      if(pts.every(([u,v])=>u===pts[0][0]&&v===pts[0][1])){
        ctx.arc(...pts[0],width/2,0,Math.PI*2);ctx.fill();
      }else{
        ctx.moveTo(...pts[0]);for(const p of pts.slice(1))ctx.lineTo(...p);ctx.stroke();
      }
    }
    return ctx.getImageData(0,0,canvas.width,canvas.height);
  }
  let baseline;
  for(const item of batch){
    const {target,variant,id,lines,width=512,height=512,pen}=item;
    const g={width,height};
    const strokes=lines.map(l=>l.map(([x,y])=>({x,y})));
    const row={id,target,variant,width,height,pen:pen??null};
    rows.push(row);
    if(!api.strokeExtent(strokes,g)){
      Object.assign(row,{accepted:false,reason:'insufficient-input'});continue;
    }
    const start=performance.now();
    let image;
    if(item.png)image=await window.readImage('data:image/png;base64,'+item.png);
    else if(pen)image=render(strokes,g,pen,variant==='recorded'?0:variant==='supersample'?246.8:123.4);
    else image={width:512,height:512,data:api.captureWritingRgba(strokes,g)};
    const p=api.preprocessBayaImageWithTransform(image);
    const t=performance.now();
    const {probabilities,embedding,validityProbability}=await api.runHybridInference(p.imageData);
    const inferred=performance.now();
    const top3=Array.from(probabilities.keys()).sort((a,b)=>probabilities[b]-probabilities[a]||a-b).slice(0,3);
    const first=top3[0],predicted=classes[first],confidence=probabilities[first];
    const expected=target==='no_class'?undefined:target;
    const ocr=predicted!=='no_class'&&confidence>=.8&&(!expected||predicted===expected);
    const validity=validityProbability>=.85;
    const shape=ocr&&validity?await api.validateShape(p.ink,embedding,predicted):undefined;
    const decision=api.assessRecognition([{label:predicted,classIndex:first,probability:confidence,validityProbability,
      rejection:ocr&&!validity?'invalid-handwriting':undefined,shape:shape&&{...shape,validityProbability}}],expected);
    const accepted=decision.status==='recognized'&&decision.accepted;
    Object.assign(row,{predicted,confidence,top3:top3.map(i=>classes[i]),validity:validityProbability,embedding:[...embedding],
      ocr,valid:validity,shape,accepted,reason:accepted?'pass':decision.reason??shape?.reason??decision.status,
      inferenceMs:inferred-t,ms:performance.now()-start,hash:await hash(p.ink),tensor:await hash(p.imageData)});
    if(mode==='core'&&ocr){
      const fields=api.learnerFields(p.ink,false);
      row.refs=await Promise.all(api.reference_embeddings[predicted].map(async(entry,i)=>
        api.compareReference(fields,embedding,await api.reference(entry.image),entry.embedding,i,'ocr_validity_snn_ssim_spatial')));
    }
    if(mode!=='core'){
      const raw=Uint8Array.from({length:image.width*image.height},(_,i)=>(255-image.data[i*4])*image.data[i*4+3]/255);
      const d=api.describeTopology(p.ink);
      const desc={parts:d.parts,holes:d.skeleton.holes,ends:d.skeleton.ends,forks:d.skeleton.forks};
      Object.assign(row,{raw:stats(raw,image.width,image.height),ink:stats(p.ink,160,160),...desc});
      if(!baseline||baseline.id!==id)baseline={id,p,embedding};
      const mae=(a,b)=>a.reduce((x,v,i)=>x+Math.abs(v-b[i]),0)/a.length;
      row.inkMAE=mae(p.ink,baseline.p.ink);
      row.tensorMAE=mae(p.imageData,baseline.p.imageData);
      row.embeddingL2=Math.hypot(...embedding.map((v,i)=>v-baseline.embedding[i]));
      if(!shape){
        const fields=api.learnerFields(p.ink,false);
        row.refs=await Promise.all(api.reference_embeddings[target].map(async(entry,i)=>
          api.compareReference(fields,embedding,await api.reference(entry.image),entry.embedding,i,'ocr_validity_snn_ssim_spatial')));
      }
    }
  }
  return rows;
}
