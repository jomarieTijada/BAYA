import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {install} from '../verify-v6.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
export function signature({shape,rejection}){
  if(!shape)return [rejection];
  const {referenceIndex,passed,reason,topology=[],alignment}=shape;
  if(passed)assert(topology.some(t=>t.referenceIndex===referenceIndex&&!t.failures.length));
  return [referenceIndex,passed,reason,topology.map(t=>[t.referenceIndex,t.failures]),
    alignment?[alignment.aspect,alignment.shearX,alignment.shearY]:null];
}

export async function verifyTopology({evaluate,active,directory}){
  const path='docs/verification/handwriting-optimization/topology-v1.json';
  const original=readFileSync(process.env.BAYA_TOPOLOGY_ORACLE);
  const external=readFileSync('tmp/recognition-audit-20261227/external/common.jsonl');
  const cases=JSON.parse(original);
  assert.equal(cases.length,118);
  assert.equal(active.cacheKey,'v6-final-306fae950ecb018e');
  await evaluate('('+install.toString()+')('+JSON.stringify(directory)+')');
  const results=[], aligned=[];
  let changed=0;
  for(const f of cases){
    const r=await evaluate('checkCase('+JSON.stringify(f)+')');
    assert.equal(r.ink,f.ink);
    assert.equal(r.tensor,f.tensor);
    assert.equal(r.top.label,f.label);
    assert.equal(r.pass,f.decision==='correct');
    if(r.top.shape?.referenceIndex!==f.metrics.reference_index)changed++;
    results.push(signature(r.top));
  }
  assert.equal(changed,3);
  // Five active-only gains on the prior, locked diagnostic replay, in file order.
  const rows=external.toString().trim().split('\n');
  for(const i of [4,204,1223,1225,1451]){
    const {target,lines,variant}=JSON.parse(rows[i]);
    assert.equal(variant,'original');
    const strokes=lines.map(line=>line.map(([x,y])=>({x,y})));
    const [top]=await evaluate('api.recognizeWriting('+JSON.stringify(strokes)+',{width:512,height:512},1,'+
      JSON.stringify({expectedCharacter:target})+')');
    assert.equal(top.label,target);
    assert(top.shape.passed && top.shape.alignment);
    aligned.push(signature(top));
  }
  const actual={version:1,profile:active.profile,bundle:active.cacheKey,model:active.modelIntegrity,
    spatialInput:sha(original),strokeInput:sha(external),cases:results.length,changed,aligned:aligned.length,
    topology:sha(JSON.stringify(results)),alignment:sha(JSON.stringify(aligned))};
  if(process.env.BAYA_FREEZE_NEW==='1')writeFileSync(path,JSON.stringify(actual,null,2)+'\n',{flag:'wx'});
  assert.deepEqual(actual,JSON.parse(readFileSync(path)));
  console.log('Topology and alignment regression signatures matched',actual.cases,actual.aligned);
}
