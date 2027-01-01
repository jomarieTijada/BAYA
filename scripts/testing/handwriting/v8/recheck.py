"""Local read-only paired browser replay. Controls require oracle.py --development."""
import argparse
import csv
import http.server
import json
import os
import sqlite3
import subprocess
import sys
import threading
from collections import Counter
from pathlib import Path

tmp = Path('tmp/v7a-check')
tmp.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(tmp / 'deps'))
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--controls', action='store_true')
controls = parser.parse_args().controls
base = Path('apps/mobile')
out = Path('output/phone_debug/recheck')
out.mkdir(parents=True, exist_ok=True)
files = {}


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path == '/':
            self.send_response(200)
            self.send_header('Content-Type','text/html')
            self.end_headers()
            self.wfile.write(b'<title>Private V8 replay</title><script src="/app.js"></script>')
        elif self.path in files:
            super().do_GET()
        else:
            self.send_error(404)

    def translate_path(self, path):
        return str(files[path])


def inputs():
    if controls:
        with (out/'cases.jsonl').open() as cases, (out/'golden.jsonl').open() as gold:
            for i,(line, result) in enumerate(zip(cases,gold,strict=True)):
                item = json.loads(line)
                assert item['split'] in ('validation','synthetic','raster','reference')
                yield i, item, json.loads(result)
    else:
        db = sqlite3.connect('file:output/phone_debug/raw/baya.db?mode=ro&immutable=1',uri=True)
        try:
            for i, target, ink, pred, raw, status in db.execute("""
                SELECT w.rowid, character_id, stroke_json, recognized_result, confidence_value, result_status
                FROM writing_attempts w JOIN activity_attempts USING(attempt_id)
                WHERE scoring_method='baya_v8' ORDER BY attempted_at"""):
                yield i, dict(strokes=json.loads(ink),target=target,w=379,h=200,kind='practice'), dict(
                    observed=pred,raw=raw,credit=status=='valid')
        finally:
            db.close()


sample = """async c => {
    const geometry = {width:c.w,height:c.h};
    const decode = s => Uint8Array.from(atob(s),x=>x.charCodeAt(0));
    let ranked,decision,prepared;
    if (c.strokes || c.paths) {
        const strokes = c.strokes ?? c.paths.map(l=>l.map(([x,y])=>({x,y})));
        ({ranked,decision}=await app.assessPracticeWriting(strokes,geometry,c.target));
        if (ranked.length) prepared=app.prepareBayaInputs(strokes,geometry);
    } else {
        const ink = c.ink && decode(c.ink);
        prepared = ink ? {ink,imageData:app.normalizedInkTensor(ink)}
          : app.preprocessBayaImageWithTransform({width:160,height:160,data:decode(c.rgba)});
        ranked=await app.recognizePrepared(prepared,3,{expectedCharacter:c.target});
        decision=app.assessRecognition(ranked,c.target);
    }
    const top=ranked[0], shape=top?.shape;
    const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),
        v=>v.toString(16).padStart(2,'0')).join('');
    return {mask:prepared && await digest(prepared.ink),tensor:prepared && await digest(prepared.imageData),
        pred:top?.label,raw:top?.probability,validity:top?.validityProbability,
        outcome:decision.reason??shape?.v8?.outcome??decision.status,
        accepted:decision.status==='recognized' && decision.accepted,
        graph:shape?.v8?.graphDeltas?.[shape.referenceIndex]?.join('/'),
        reference:shape?.referenceIndex, fusion:shape?.passed ? shape.fusion : undefined};
}"""


def run(browser, profile):
    tag = ('controls-' if controls else 'phone-')+profile
    subprocess.run(['node','scripts/testing/handwriting/v7a/browser.mjs','v8',profile],
                   env={**os.environ,'BAYA_REPLAY_TAG':tag,'BAYA_WORKER':'0'},check=True)
    cfg = json.loads((tmp/(tag+'.json')).read_bytes())
    assert cfg['profile']==profile
    files.clear()
    for name in cfg['sha256']:
        files[Path(cfg['modelUrl']).parent.as_posix()+'/'+name] = base/'model-bundles/v8'/name
    for name in cfg['runtimeFiles']:
        files[cfg['runtimeBaseUrl']+name] = base/'public'/cfg['runtimeBaseUrl'][1:]/name
    files['/app.js'] = tmp/(tag+'.js')
    page = browser.new_page()
    page.goto('http://127.0.0.1:%s/' % server.server_port)
    records = []
    for i,item,gold in inputs():
        j = page.evaluate(sample,item)
        if 'raw' in gold:
            assert gold['observed']==j['pred'] and abs(gold['raw']-j['raw'])<1e-6, (i,j)
        else:
            assert not j['accepted'] and not j.get('pred') and gold['outcome']=='incomplete drawing'
        if controls:
            assert all(gold.get(k)==j.get(k) for k in ('tensor','mask')), (i,'input parity')
        if profile=='F':
            assert gold.get('credit',False)==j['accepted'],i
        row=dict(id=i,target=item['target'],kind=item['kind'],before=gold.get('credit',False),**j)
        records.append(row)
        if len(records)%200==0:
            print(profile,len(records),flush=True)
    page.close()
    return records


with http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(channel='chrome',args=['--disable-gpu'])
    if not controls:
        original=run(browser,'F')
        assert len(original)==247
    results=run(browser,'F-review-1')
    browser.close()
    server.shutdown()
if not controls:
    for row,before in zip(results,original,strict=True):
        assert row['id']==before['id'] and row['raw']==before['raw'] and row['validity']==before['validity']
        row['before_reason']=before['outcome']
        if row['before']:
            assert before['reference']==row['reference']
with (out/('controls.csv' if controls else 'phone.csv')).open('w',newline='') as f:
    writer=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for row in results for k in row)))
    writer.writeheader()
    writer.writerows(results)
negative={'incorrect','branch','extra_stroke','broken','missing','loop','hook','curves','scribble',
          'wrong_target','missing_mark','duplicate_mark','misplaced_mark','wrong_mark'}
if controls:
    assert {x['kind'] for x in results} >= negative
    assert len({x['target'] for x in results if x['kind']=='incorrect'})==59
print(Counter((x['kind'],x['before'],x['accepted']) for x in results))
for row in results:
    if row['before']!=row['accepted']:
        assert row['accepted'] and row['raw']>=.99 and row['validity']>=.95 and .71<=row['fusion']<.72 and row['graph']=='0/0/0/0/0'
        assert row['kind'] not in negative, row
