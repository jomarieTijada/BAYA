import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';

test('paired ink stays within the canvas, keeps the dot and respects physical aspect',async()=>{
  const variants = existsSync(new URL('./variants.mjs',import.meta.url)) ?
    (await import('./variants.mjs')).variants : () => [];
  const cases = variants([[[0,0],[1,1]],[[.5,.1]]]);
  assert.ok(cases.length >= 14);
  for(const {lines} of cases){
    assert.deepEqual(lines.at(-1).length,1);
    assert.ok(lines.flat(2).every(x=>x>=0&&x<=1));
  }
  const {lines,width,height}=cases.find(x=>x.variant==='landscape');
  const [[x,y],[u,v]]=lines[0];
  assert.ok(Math.abs((u-x)*width-(v-y)*height)<1e-6);
});
test('deterministic stroke edits keep endpoints and preserve a pen lift without a gap',async()=>{
  const variants = existsSync(new URL('./variants.mjs',import.meta.url)) ?
    (await import('./variants.mjs')).variants : () => [];
  const lift=variants([[[.1,.1],[.3,.3],[.4,.1]],[[.5,.1]]]).find(x=>x.variant==='lift');
  assert.ok(lift);
  assert.deepEqual(lift.lines[0].at(-1),lift.lines[1][0]);
  assert.equal(lift.lines.length,3);
});
