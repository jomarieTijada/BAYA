import fs from 'node:fs';
import path from 'node:path';

async function classify({url,parity}) {
  const img=new Image();img.src=url;await img.decode();
  const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
  const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
  const pixels=ctx.getImageData(0,0,img.width,img.height);
  const start=performance.now();
  const input=__r(ids.preprocess).preprocessBayaImage(pixels);
  const prepared=performance.now();
  let delta=null;
  if(parity) {
    const ref=new Float32Array(Uint8Array.from(atob(parity),s=>s.charCodeAt(0)).buffer);
    if(input.length!==ref.length)throw Error('Reference tensor dimensions differ');
    let maximum=0,sum=0,different=0;
    for(let i=0;i<ref.length;i++){const d=Math.abs(ref[i]-input[i]);maximum=Math.max(d,maximum);sum+=d;if(d)different++;}
    delta={maximum,mean:sum/ref.length,different,count:ref.length};
  }
  const before=performance.now(),p=await __r(ids.model).runBayaSpatialInference(input);
  return {primary:p.primary,base:p.base,modifier:p.modifier,consistency:p.consistency,
    probabilities:Array.from(p.probabilities),preprocessMs:prepared-start,inferenceMs:performance.now()-before,delta};
}
export async function runStudy({folder,out,evaluate,dataUrl}) {
  if(fs.existsSync(path.join(folder,'guide.json'))) {
    const paths=JSON.parse(fs.readFileSync(path.join(folder,'guide.json')));
    const results=await evaluate('('+guideComparison.toString()+')('+JSON.stringify(paths)+')');
    fs.writeFileSync(path.join(out,'guide.json'),JSON.stringify(results,null,2));
    return;
  }
  if(fs.existsSync(path.join(folder,'words.json'))) {
    const rows=JSON.parse(fs.readFileSync(path.join(folder,'words.json')));
    const file=fs.openSync(path.join(out,'word-results.jsonl'),'w');
    try{
      for(const [i,row] of rows.entries()){
        const {strokes,...metadata}=row;
        const url=dataUrl(row.image);
        let result;
        try{result=await evaluate('('+readWord.toString()+')('+JSON.stringify({url,strokes})+')');}
        catch(e){result={status:'technical-error',error:String(e),tokens:[],raw:[]};}
        // The reference and prompt are visible only to scoring after the recognition call.
        const assessed=await evaluate('__r(ids.alignment).evaluateWord('+JSON.stringify({status:result.status,tokens:result.tokens})+',['+JSON.stringify(row.prompt)+'])');
        fs.writeSync(file,JSON.stringify({...metadata,...result,assessment:assessed.status})+'\n');
        if(i%100===0)console.log('Word cases',i+1,'/',rows.length);
      }
    }finally{fs.closeSync(file);}
    return;
  }
  const rows=JSON.parse(fs.readFileSync(path.join(folder,'characters.json')));
  const file=fs.openSync(path.join(out,'character-predictions.jsonl'),'w');
  try {
    for(const [index,row] of rows.entries()){
      for(const config of row.cases) {
        const url=dataUrl(row.id+(config==='P0'?'':'-'+config)+'.png');
        const parity=row.parity && config==='P0'?fs.readFileSync(path.join(folder,row.parity)).toString('base64'):null;
        let result;
        try {result=await evaluate('('+classify.toString()+')('+JSON.stringify({url,parity})+')');}
        catch(e){result={error:String(e)};}
        fs.writeSync(file,JSON.stringify({id:row.id,source:row.source,split:row.split,label:row.label,config,...result})+'\n');
      }
      if(index%200===0) console.log('Character cases',index+1,'/',rows.length);
    }
  } finally {fs.closeSync(file);}
}

async function guideComparison(paths){
  const svc=__r(ids.word),results=[];
  for(const label of ['be_bi','bo_bu']){
    const strokes=paths[label].map(line=>line.map(([x,y])=>({x:(20+120*x)/160,y:(20+120*y)/160})));
    const img=svc.rasterWord({geometry:{width:160,height:160},strokes});
    const isolated=await svc.recognizeCharacter(img);
    const grouped=await svc.recognizeSegmentedImage(img,'refined',strokes);
    results.push({label,isolated,grouped});
  }
  return results;
}

async function readWord({url,strokes}) {
  const img=new Image();img.src=url;await img.decode();
  const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
  const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
  return __r(ids.word).recognizeSegmentedImage(ctx.getImageData(0,0,c.width,c.height),'refined',strokes);
}
