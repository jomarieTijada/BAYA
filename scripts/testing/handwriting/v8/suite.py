"""Called by the shared private loopback harness (v7a/replay.py --v8-suite)."""
import json
from pathlib import Path

def replay(page, name, config, phone):
    folder=Path('tmp/v8-check')
    tag=name+('-phone' if phone else '')
    meta=page.evaluate("""async()=>{
      const start=performance.now();
      const {model,backend}=await app.getBayaModel();
      return {loadMs:performance.now()-start,backend,inputs:model.getInputDetails(),outputs:model.getOutputDetails(),agent:navigator.userAgent};
    }""")
    print(meta,flush=True)
    meta['cacheKey']=config['cacheKey']
    (folder/(tag+'.json')).write_text(json.dumps(meta,indent=2))
    page.add_script_tag(content=Path(__file__).with_name('sample.js').read_text())
    with (folder/(tag+'.jsonl')).open('w') as out:
        for i,line in enumerate((folder/'cases.jsonl').open()):
            case=json.loads(line)
            if phone and case['split']!='validation':
                continue
            result=page.evaluate('c=>window.sample(c)',case)
            print(json.dumps(dict(index=i,**result)),file=out,flush=True)
            if i%100==0:print(i,flush=True)
    page.evaluate('app.disposeBayaModel()')
