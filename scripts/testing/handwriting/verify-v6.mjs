import fs from 'node:fs';
import assert from 'node:assert/strict';

export async function verifyV6({evaluate,directory}) {
  const oracle=process.env.BAYA_V6_ORACLE;
  const fixtures=oracle?JSON.parse(fs.readFileSync(oracle,'utf8')):[];
  const errors={};
  function close(key,a,b) {
    const error=Math.abs(a-b);
    assert(error<.0002,key+' error '+error);
    errors[key]=Math.max(errors[key]??0,error);
  }
  await evaluate(`(${install.toString()})(${JSON.stringify(directory)})`);
  const stats=await evaluate('checkReferences()');
  if(process.env.BAYA_FORCE_WASM) assert.equal(stats.backend,'wasm');
  assert.equal(stats.count,236);
  assert.equal(stats.classes,59);
  assert(stats.maxL2<.0002);
  console.log('Direct normalized reference checks',stats);
  const gap = await evaluate('rejectGap()');
  assert.deepEqual(gap, {status:'uncertain', tokens:[], candidates:[], positions:3, middle:null});
  console.log('Unresolved middle word unit preserved');
  for(const [i,f] of fixtures.entries()){
    const r=await evaluate('checkCase('+JSON.stringify(f)+')');
    assert.equal(r.ink,f.ink,'Normalized image '+i);
    assert.equal(r.tensor,f.tensor,'NCHW tensor '+i);
    assert.equal(r.top.label,f.label);
    assert.equal(r.pass,f.decision==='correct');
    for(const key of ['logits','embedding'])
      f[key].forEach((value,j)=>close(key,r[key][j],value));
    close('confidence',r.top.probability,f.confidence);
    close('validity',r.top.validityProbability,f.validity);
    close('validityLogit',r.validityLogit,f.validityLogit);
    if(f.metrics.reference_index!==undefined) {
      const m=r.top.shape;
      assert.equal(m.referenceIndex,f.metrics.reference_index);
      for(const key of ['extra_fraction','missing_fraction','extra_span','missing_span'])
        close(key,m[key],f.metrics[key]);
      close('fusion',m.fusion,f.metrics.fusion_similarity);
      close('snn',m.snn,f.metrics.snn_similarity);
      close('ssim',m.foregroundSSIM,f.metrics.foreground_ssim);
    } else assert(!r.top.shape);
  }
  if(oracle) {
    assert.equal(new Set(fixtures.map(f=>f.target)).size,59);
    console.log('Notebook parity',fixtures.length,'maximum absolute errors',errors);
  }
}

export async function install(directory){
  const {api}=window;
  const size=160*160;
  const hash=async values=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',values)),v=>v.toString(16).padStart(2,'0')).join('');
  window.checkCase=async f=>{
    const data=Uint8Array.from(atob(f.rgba),c=>c.charCodeAt(0));
    const raw=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const p=api.preprocessBayaImageWithTransform({width:f.width,height:f.height,data:new Uint8Array(raw)});
    const {embedding,logits,validityLogit}=await api.runHybridInference(p.imageData);
    const [top]=await api.recognizePrepared(p,1,{expectedCharacter:f.target});
    const decision=api.assessRecognition([top],f.target);
    return {ink:await hash(p.ink),tensor:await hash(p.imageData),embedding:[...embedding],logits:[...logits],
      validityLogit,top,pass:decision.status==='recognized'&&decision.accepted};
  };
  // The PNGs are already normalized. Only convert polarity and pack channels.
  async function prepared(entry) {
    const image=await window.readImage('/'+directory+'/'+entry.image);
    const ink=Uint8Array.from({length:size},(_,i)=>255-image.data[4*i]);
    return {ink,imageData:api.normalizedInkTensor(ink)};
  }
  window.gradeNormalized=async (label,i)=>{
    const p=await prepared(api.reference_embeddings[label][i]);
    return (await api.recognizePrepared(p,1,{expectedCharacter:label}))[0];
  };
  window.rejectGap=async ()=>{
    // Feed raw, newly drawn strokes. Reference images are never passed through preprocessing.
    const strokes=[[{x:.1,y:.2},{x:.8,y:.6},{x:.2,y:.7},{x:.9,y:.1},{x:.12,y:.9},{x:.4,y:.1},{x:.2,y:.8}]];
    const geometry={width:512,height:512};
    const sample={...geometry,data:api.captureWritingRgba(strokes,geometry)};
    const result=await api.recognizeImages([sample,new ImageData(64,64),sample]);
    return {status:result.status,tokens:result.tokens,candidates:result.candidates,
      positions:result.segments.length,middle:result.segments[1].validatedToken};
  };
  window.checkReferences=async ()=>{
    const {backend}=await api.getBayaModel();
    const times=[];
    let maxL2=0,count=0;
    for(const entries of Object.values(api.reference_embeddings)){
      if(entries.length!==4) throw Error('Reference count');
      for(const ref of entries){
        const p=await prepared(ref);
        const start=performance.now();
        const {embedding}=await api.runHybridInference(p.imageData);
        times.push(performance.now()-start);
        maxL2=Math.max(maxL2,Math.hypot(...embedding.map((v,i)=>v-ref.embedding[i])));
        count++;
      }
    }
    times.sort((a,b)=>a-b);
    return {backend,count,classes:Object.keys(api.reference_embeddings).length,maxL2,
      medianMs:times[Math.floor(count*.5)],p95Ms:times[Math.floor(count*.95)]};
  };
}
