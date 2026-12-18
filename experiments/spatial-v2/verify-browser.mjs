import {build} from 'esbuild';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {openTestBrowser} from '../../scripts/testing/device-browser.mjs';

const directory='ml/models/resnet18-spatial-v2';
const classes=JSON.parse(fs.readFileSync(directory+'/labels.json')).classes;
const files=new Map();
const refs={};
const heldoutDir=process.env.BAYA_V2_HELDOUT;
const heldout=heldoutDir ? JSON.parse(fs.readFileSync(path.join(heldoutDir,'targets.json'))) : [];
heldout.forEach((_,i)=>files.set('/heldout/'+i+'.png',path.join(heldoutDir,i+'.png')));
for(const label of classes){
  const folder=directory+'/reference_templates/'+label;
  refs[label]=fs.readdirSync(folder).filter(f=>f.endsWith('.png')).sort();
  for(const name of refs[label]) files.set('/candidate/reference_templates/'+label+'/'+name,path.join(folder,name));
}
for(const model of ['spatial','validity']){
  const name='BAYA_ResNet18_'+model+'.tflite';
  files.set('/candidate/'+name,path.join(directory,name));
}
for(const name of fs.readdirSync('apps/mobile/public/litert/2.6.0')){
  files.set('/litert/2.6.0/'+name,'apps/mobile/public/litert/2.6.0/'+name);
}
const bundle=await build({entryPoints:['experiments/spatial-v2/assessment.ts'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'});
let simulateFailure=true;
const requests={};
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost').pathname;
  res.setHeader('Cross-Origin-Opener-Policy','same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy','require-corp');
  if(url==='/') return res.end('<!doctype html><title>BAYA V2 verification</title>');
  if(url==='/assessment.js'){res.setHeader('Content-Type','text/javascript');return res.end(bundle.outputFiles[0].contents);}
  if(url==='/candidate/references.json') return res.end(JSON.stringify(refs));
  const file=files.get(url);
  if(!file) return res.writeHead(404).end();
  if(simulateFailure && url.endsWith('validity.tflite')){simulateFailure=false;return res.writeHead(503).end();}
  requests[url]=(requests[url]??0)+1;
  res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.wasm')?'application/wasm':file.endsWith('.png')?'image/png':'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser,ws;
try{
  const port=server.address().port;
  browser=await openTestBrowser(port);
  ws=new WebSocket(browser.target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  let id=0;const pending=new Map();
  ws.onmessage=e=>{const r=JSON.parse(e.data);pending.get(r.id)?.(r);pending.delete(r.id);};
  const call=(method,params)=>new Promise(resolve=>{const n=++id;pending.set(n,resolve);ws.send(JSON.stringify({id:n,method,params}));});
  await call('Page.navigate',{url:'http://127.0.0.1:'+port});await delay(350);
  const evaluate=async expression=>{
    const {result,error}=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    if(error||result.exceptionDetails) throw Error(JSON.stringify(error??result.exceptionDetails));
    return result.result.value;
  };
  await evaluate(`(async()=>{
    window.api=await import('/assessment.js');
    window.readImage=async url=>{
      const src=await fetch(url);
      const bitmap=await createImageBitmap(await src.blob());
      const canvas=new OffscreenCanvas(bitmap.width,bitmap.height);
      const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();
      return ctx.getImageData(0,0,canvas.width,canvas.height);
    };
    window.sample=label=>readImage('/candidate/reference_templates/'+label+'/00.png');
    window.testImage=await sample('a');
    try{await api.assessImage(testImage,'a');}catch(e){return String(e);}
    throw Error('Missing model did not fail');
  })()`);
  const results=[];
  for(const label of classes){
    results.push(await evaluate(`(async()=>{
      const input=await sample(${JSON.stringify(label)});
      const r=await api.assessImage(input,${JSON.stringify(label)});
      return {target:${JSON.stringify(label)},label:r.prediction.primary.label,confidence:r.prediction.primary.probability,
        base:r.prediction.base.label,modifier:r.prediction.modifier.label,xy:r.prediction.kudlit,box:r.prediction.bodyBbox,
        validity:r.validityScore,geometry:r.geometry,decision:r.decision};
    })()`));
  }
  let heldoutAccepted=0,heldoutCorrect=0;
  for(let i=0;i<heldout.length;i++){
    const label=JSON.stringify(heldout[i]);
    const result=await evaluate(`(async()=>{
      const r=await api.assessImage(await readImage('/heldout/${i}.png'),${label});
      return [r.prediction.primary.label===${label},r.decision==='accepted'];
    })()`);
    heldoutCorrect+=Number(result[0]);heldoutAccepted+=Number(result[1]);
  }
  if(heldout.length===630 && (heldoutCorrect!==628 || heldoutAccepted!==165))throw Error('Held-out results differ from the notebook export');
  if(heldout.length) console.log(JSON.stringify({heldout:heldout.length,heldoutCorrect,heldoutAccepted}));
  const incomplete=await evaluate(`(async()=>{
    const source=await sample('be_bi');
    const ctx=new OffscreenCanvas(source.width,source.height).getContext('2d');
    ctx.putImageData(source,0,0);
    ctx.fillStyle='white';ctx.fillRect(0,0,source.width,Math.floor(source.height/2));
    const r=await api.assessImage(ctx.getImageData(0,0,source.width,source.height),'be_bi');
    return r.decision;
  })()`);
  if(incomplete==='accepted') throw Error('Accepted half-erased test character');
  if(simulateFailure || requests['/candidate/BAYA_ResNet18_spatial.tflite']!==2 ||
      requests['/candidate/BAYA_ResNet18_validity.tflite']!==1) throw Error('Unexpected model load count');
  const word=await evaluate(`(async()=>{
    const a=await sample('a'),ma=await sample('ma');
    const ctx=new OffscreenCanvas(2*a.width,a.height).getContext('2d');
    ctx.putImageData(a,0,0);ctx.putImageData(ma,a.width,0);
    return api.recognizeWordImage(ctx.getImageData(0,0,2*a.width,a.height));
  })()`);
  if(String(word.tokens)!=='a,ma')throw Error('Synthetic word mismatch: '+JSON.stringify(word));
  await evaluate(`(async()=>{
    const white=new Uint8ClampedArray(160*160*4).fill(255);
    try{await api.assessImage({width:160,height:160,data:white},'a');throw Error('Blank accepted');}catch(e){if(!String(e).includes('visible character'))throw e;}
    const pair=await Promise.all([api.assessImage(testImage,'a'),api.assessImage(testImage,'ba')]);
    if(pair[0].prediction.primary.label!==pair[1].prediction.primary.label||pair[1].decision!=='different-character')throw Error('Target influenced prediction');
  })()`);
  // With sessions and the current reference class in memory, repeat without network.
  await call('Network.enable',{});
  await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  const repeat=await evaluate("api.assessImage(testImage,'a').then(r=>r.decision)");
  if(repeat!==results[0].decision)throw Error('Offline result changed');
  console.log(JSON.stringify({classes:results.length,correct:results.filter(r=>r.target===r.label).length,accepted:results.filter(r=>r.decision==='accepted').length,word,incomplete,repeat}));
  if(process.argv[2]) fs.writeFileSync(process.argv[2],JSON.stringify(results,null,2));
}finally{ws?.close();await browser?.close();server.close();}
