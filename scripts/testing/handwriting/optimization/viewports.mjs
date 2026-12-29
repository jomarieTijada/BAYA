import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {inputs} from './probe.mjs';

export async function viewports(page){
  const session=await page.context().newCDPSession(page);
  const samples=inputs('external','capture').filter(x=>x.variant==='medium').map(x=>x.lines);
  const results=[];
  for(const [width,height,deviceScaleFactor] of [[390,844,3],[844,390,3],[768,1024,2],[1024,768,2]]){
    await session.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile:false});
    const result=await page.evaluate(async samples=>{
      const g={width:innerWidth,height:innerHeight}, side=Math.min(innerWidth,innerHeight);
      const selected=[.075,.099,.1,.15,.88].map(extent=>{
        const points=[[0,.5,1].map(u=>({x:.1+u*extent*side/g.width,y:.3}))];
        return [extent,api.validWritingCanvas(points,g),!api.practiceInputIssue(points,g),!!api.quizFrame(points,g)];
      });
      const hashes=[];
      for(const lines of samples){
        const strokes=lines.map(line=>line.map(([x,y])=>({x:.5+(x-.5)*side/g.width,y:.5+(y-.5)*side/g.height})));
        const data=api.captureWritingRgba(strokes,g);
        const tensor=api.preprocessBayaImageWithTransform({width:512,height:512,data}).imageData;
        hashes.push(...new Uint8Array(await crypto.subtle.digest('SHA-256',tensor)));
      }
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(hashes))),x=>x.toString(16).padStart(2,'0')).join('');
      return {...g,dpr:devicePixelRatio,selected,digest,n:samples.length};
    },samples);
    assert.deepEqual([result.width,result.height,result.dpr,result.n],[width,height,deviceScaleFactor,59]);
    for(const [size,canvas,practice,quiz] of result.selected){
      assert.equal(quiz,size>=.1);
      assert.equal(practice,canvas && quiz);
    }
    results.push(result);
  }
  await session.send('Emulation.clearDeviceMetricsOverride');
  writeFileSync('docs/verification/handwriting-optimization/viewports.json',JSON.stringify(results,null,2)+'\n');
}
