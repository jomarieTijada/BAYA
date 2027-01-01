from db import *
import sys,os
from pathlib import Path
root=Path('../..').resolve()
tmp=root/'tmp/v7a-check'
sys.path.insert(0,str(tmp/'deps'))
from playwright.sync_api import sync_playwright
os.environ['TMP']=os.environ['TEMP']=str(Path.cwd())
rs=rows("select w.rowid as rid,* from writing_attempts w join activity_attempts using(attempt_id) where scoring_method='baya_v8' order by attempted_at")

with sync_playwright() as pw:
 browser=pw.chromium.launch(channel='chrome',args=['--disable-gpu'])
 for name in ['v8','v7a-standard']:
  page=browser.new_page()
  cfg=json.loads((tmp/f'suite-{name}.json').read_bytes())
  print(cfg['cacheKey'],flush=True)
  base=root/'apps/mobile'
  files={str(Path(cfg['modelUrl']).parent.as_posix())+'/'+file:base/'model-bundles'/name/file for file in cfg['sha256']}
  files.update({cfg['runtimeBaseUrl']+file:base/'public'/cfg['runtimeBaseUrl'][1:]/file for file in cfg['runtimeFiles']})
  def route(r):
   path=r.request.url.split('127.0.0.1')[-1]
   if path=='/':r.fulfill(body='<title>local</title>',content_type='text/html')
   elif path in files:r.fulfill(path=files[path])
   else:r.abort()
  page.route('**/*',route)
  page.goto('http://127.0.0.1/')
  page.add_script_tag(path=tmp/f'suite-{name}.js')
  with open('browser-'+name+'.jsonl','w') as f:
   for r in rs:
    j=page.evaluate("""async ([strokes,target])=>{
      let {ranked,decision,attempt}=await app.assessPracticeWriting(strokes,{width:379,height:200},target)
      let top=ranked[0]
      return {label:top?.label,raw:top?.probability,validity:top?.validityProbability,outcome:decision.reason??top?.shape?.v8?.outcome??decision.status,shape:top?.shape,accepted:!!decision.accepted}
    }""",[json.loads(r['stroke_json']),r['character_id']])
    print(json.dumps(dict(rid=r['rid'],**j)),file=f,flush=True)
  page.close()
 browser.close()
