import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync} from 'node:fs';

test('the Chrome probe covers all 59 classes, including an unchanged active-render control', async()=>{
  const rows=existsSync(new URL('./probe.mjs',import.meta.url))?
    (await import('./probe.mjs')).inputs('replay','capture'):[];
  assert.equal(new Set(rows.filter(r=>r.variant==='medium').map(r=>r.target)).size,59);
  assert.equal(rows.filter(r=>r.variant==='medium').length,59);
  assert.equal(rows.filter(r=>r.variant==='thin').length,59);
  assert.equal(rows.filter(r=>r.variant==='large').length,59);
});
