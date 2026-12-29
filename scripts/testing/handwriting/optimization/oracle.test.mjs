import {test} from 'node:test';
import assert from 'node:assert/strict';
import {signature} from './oracle.mjs';
test('a winner cannot borrow another template’s topology',()=>{
  const shape={referenceIndex:1,passed:true,topology:[{referenceIndex:0,failures:[]}]};
  assert.throws(()=>signature({shape}));
  shape.topology.push({referenceIndex:1,failures:['forks']});
  assert.throws(()=>signature({shape}));
  shape.topology[1].failures=[];
  const saved=signature({shape});
  shape.referenceIndex=0;
  assert.notDeepEqual(saved,signature({shape}));
  shape.alignment={shearX:.1};
  assert.notDeepEqual(saved,signature({shape}));
});
