// Reuse the previous 17 lesson sequences without writing into the source replay.
import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {inputs} from './probe.mjs';

const out=[];
const read=file=>JSON.parse(readFileSync(file));
for(const split of ['external','replay','frozen']){
  const seen=new Set();
  const original=inputs(split,'core').filter(r=>r.variant==='original'&&!seen.has(r.target)&&seen.add(r.target));
  assert.equal(original.length,59);
  const before=read('tmp/recognition-audit-20261227/'+split+'/v6-final-topology.json');
  const raw=original.map(r=>JSON.stringify(r)).join('\n')+'\n';
  for(const capture of ['collector-train-medians-v1','relative-pen-v2']){
    const dir='tmp/baya-opt/lessons/'+split+'/'+capture;
    mkdirSync(dir,{recursive:true});
    writeFileSync(dir+'/common.jsonl',raw);
    execFileSync(process.execPath,['scripts/testing/verify-v4.mjs','v6-final','ocr_validity_snn_ssim_spatial_topology',capture],
      {env:{...process.env,BAYA_COMMON_REPLAY:dir},stdio:'inherit'});
    const after=read(dir+'/v6-final-topology.json');
    assert.equal(after.sha256,createHash('sha256').update(raw).digest('hex'));
    assert.equal(after.words.length,before.words.length);
    const measured=readFileSync('tmp/baya-opt/'+(capture.startsWith('relative')?'trial':'desktop')+'/'+split+'-core.jsonl','utf8')
      .trim().split('\n').map(l=>JSON.parse(l));
    const byIndex=new Map(measured.map(r=>[r.id,r]));
    for(const [i,r] of after.rows.entries()){
      const base=byIndex.get(original[i].id);
      for(const k of ['predicted','target','accepted'])assert.equal(r[k],base[k]);
      assert(Math.abs(r.confidence-base.confidence)<.0002);
    }
    for(const mode of ['guided','freehand']){
      let n=0,baseline=0,credit=0,gained=0,lost=0,uncertain=0;
      for(const [i,row] of after.words.entries()){
        const old=before.words[i];
        assert.equal(row.mode,old.mode);
        assert.equal(row.length,old.length);
        if(row.mode!==mode)continue;
        assert.notEqual(row.status,'technical-error');
        const a=old.status==='correct',b=row.status==='correct';
        n++; baseline+=Number(a);credit+=Number(b);gained+=Number(b&&!a);lost+=Number(a&&!b);
        uncertain+=Number(row.status==='uncertain');
      }
      assert.equal(n,17);
      out.push({split,capture,mode,n,baseline,credit,gained,lost,uncertain,
        bundle:after.bundle,backend:after.device.backend,input:after.sha256});
    }
  }
}
writeFileSync('docs/verification/handwriting-optimization/lessons.json',JSON.stringify(out,null,2)+'\n');
