"""Stop loopback server, close Chrome and relaunch the same test profile."""
import http.server
import json
import os
import sys
from pathlib import Path
import subprocess
import tempfile
import threading
from playwright.sync_api import sync_playwright

candidate=sys.argv[1] if len(sys.argv)>1 else 'v7a-standard'
assert candidate in ('v7a-standard','v8')
directory=Path('apps/mobile', '.v8-preview' if candidate=='v8' else '.v7a-preview').resolve()
tmp=Path('tmp/v7a-check')
tmp.mkdir(parents=True, exist_ok=True)
manifest=json.loads((directory/'offline-manifest.json').read_bytes())
assert len([a for a in manifest['assets'] if a['url'].endswith('.tflite')])==1
assert not any(p.suffix in ('.pt','.onnx','.zip','.ipynb') for p in directory.rglob('*'))
os.environ.update(BAYA_REPLAY_TAG='worker-check',BAYA_WORKER='1')
active=json.loads(Path('apps/mobile/ml/bayaActiveModel.json').read_bytes())
review=candidate=='v8' and active['profile']=='F-review-1' and active['cacheKey']==manifest['model']
subprocess.run(['node',Path(__file__).with_name('browser.mjs'),candidate]+(['F-review-1'] if review else []),check=True)
assert json.loads((tmp/'worker-check.json').read_bytes())['cacheKey']==manifest['model']
class Local(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw):super().__init__(*args,directory=directory,**kw)
    def log_message(self,*args):pass
    def end_headers(self):
        self.send_header('Cross-Origin-Opener-Policy','same-origin')
        self.send_header('Cross-Origin-Embedder-Policy','credentialless')
        super().end_headers()
    def do_GET(self):
        if self.path=='/setup':
            self.send_response(200)
            self.send_header('Content-Type','text/html')
            self.end_headers()
            self.wfile.write(b'<title>QA</title>')
        else:super().do_GET()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Local)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
def check(page):
    page.add_script_tag(path=tmp/'worker-check.js')
    results=page.evaluate("""async()=>{
      const input=await Promise.all(['ba','ta'].map(async label=>{
        const image=await app.reference('reference_templates/'+label+'/00.png');
        const prepared={ink:image,imageData:app.normalizedInkTensor(image)};
        const p=await app.recognizePrepared(prepared,1,{expectedCharacter:label});
        return app.assessRecognition(p,label).accepted;
      }));
      return input;
    }""")
    assert all(results),results
    return results
cases={}
labels=json.loads(Path('apps/mobile/model-bundles',candidate,'labels.json').read_bytes())['classes']
data=Path('tmp/v8-check') if candidate=='v8' else tmp
if review:
    data=Path('output/phone_debug/recheck')
for c in map(json.loads,open(data/'cases.jsonl')):
    if 'paths' in c and c['split']=='validation' and c.get('kind','primary')=='primary':
        index=labels.index(c['target']) if candidate=='v8' else c['y']
        if review and (index in cases or not c['eligible']):continue
        cases[index]=dict(strokes=[[dict(x=x,y=y) for x,y in line] for line in c['paths']],geometry=dict(width=c['w'],height=c['h']))
def log(page):
    page.on("pageerror",lambda e:print("page error",str(e)[:160]))
    page.on("worker",lambda w:print("worker",w.url.split('/')[-1]))
with tempfile.TemporaryDirectory(dir=tmp,ignore_cleanup_errors=True) as profile,sync_playwright() as pw:
    installed = os.environ.get('BAYA_INSTALL_TEST')=='1'
    def launch():
        view = dict(no_viewport=True) if installed else dict(viewport=dict(width=844,height=390),is_mobile=True,has_touch=True)
        return pw.chromium.launch_persistent_context(str(Path(profile).resolve()),channel=os.environ.get('BAYA_BROWSER','chrome'),**view)
    browser=launch()
    page=browser.pages[0]
    log(page)
    page.goto(url+'setup')
    page.evaluate("""async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready}""")
    def message(cmd):
        return page.evaluate("""async type=>{
          const {active}=await navigator.serviceWorker.ready, channel=new MessageChannel();
          const response=new Promise(resolve=>channel.port1.onmessage=e=>resolve(e.data));
          active.postMessage({type},[channel.port2]);
          const {phase,verifiedFiles,totalFiles,error}=await response;
          return {phase,verifiedFiles,totalFiles,error}
        }""",cmd)
    state=message('BAYA_PREPARE')
    print(state)
    assert state['verifiedFiles']==len(manifest['assets'])
    print("online",check(page))
    print(message('BAYA_CONFIRM_READY'))
    if installed:
        page.goto(url,wait_until='domcontentloaded')
        cdp=browser.new_cdp_session(page)
        info=cdp.send('Page.getAppManifest')
        assert not info['errors'],info['errors']
        assert info['url']==url+'manifest.json'
        assert not cdp.send('Page.getInstallabilityErrors')['installabilityErrors']
        cdp.send('PWA.install',dict(manifestId=url,installUrlOrBundleUrl=url))
        print('Installed in disposable profile',cdp.send('PWA.getOsAppState',dict(manifestId=url)))
    browser.close()
    server.shutdown()
    server.server_close()
    browser=launch()
    browser.set_offline(True)
    page=browser.pages[0]
    log(page)
    if installed:
        cdp=browser.new_cdp_session(page)
        try:
            cdp.send('PWA.changeAppUserSettings',dict(manifestId=url,displayMode='standalone'))
            with browser.expect_page(timeout=15000) as opened:
                cdp.send('PWA.launch',dict(manifestId=url))
            standalone=opened.value
            standalone.wait_for_url(url,wait_until='domcontentloaded')
            standalone.wait_for_function("!!navigator.serviceWorker.controller && document.body.innerText.includes('BAYA')",timeout=20000)
            assert standalone.evaluate("matchMedia('(display-mode: standalone)').matches")
            print('Offline installed launch in standalone mode',check(standalone))
            standalone.close()
        finally:
            cdp.send('PWA.uninstall',dict(manifestId=url))
            browser.close()
        sys.exit(0)
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_timeout(3000)
    assert page.evaluate('!!navigator.serviceWorker.controller')
    print('restarted',page.locator('body').inner_text()[:180])
    print('offline',check(page))
    word=page.evaluate("""async fields=>{
      const r=await app.recognizeWord({mode:'guided',fields});
      return [r.status,r.tokens,r.segments.map(s=>s.reason)]
    }""",[cases[2],cases[48]])
    print('word',word)
    assert word[1]==['ba','ta']
    if candidate=='v8':
        print('word and quiz evidence',page.evaluate("""async ([ba,ta])=>{
          const cache=new Map();
          const guided=fields=>app.recognizeWord({mode:'guided',fields},undefined,cache);
          const first=await guided([ba,ta]);
          const partial=await guided([ba,{...ta,strokes:[]}]);
          if(first.raw[0]!==partial.raw[0] || partial.segments[1].validatedToken!==null || partial.tokens.length)
            throw Error('Selective retry failed');
          const fixed=await guided([ba,ta]);
          if(fixed.tokens.join()!=='ba,ta')throw Error('Correction failed');
          const quiz=await app.recognizeQuizWriting(ba.strokes,ba.geometry,'ba');
          if(!app.assessRecognition(quiz,'ba').accepted)throw Error('Quiz failed');
          const field={geometry:{width:ba.geometry.width*2,height:ba.geometry.height},
            strokes:[ba,ta].flatMap((f,i)=>f.strokes.map(l=>l.map(p=>({x:(p.x+i)/2,y:p.y}))))};
          const free=await app.recognizeWord({mode:'freehand',field});
          if(free.tokens.join()!=='ba,ta')throw Error(JSON.stringify(free.segments));
          return [first.tokens,partial.segments.map(s=>s.validatedToken),fixed.tokens,free.tokens];
        }""",[cases[2],cases[48]]))
    for w,h in [(390,844),(844,390)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(1200)
        print(w,page.locator('body').inner_text()[:180])
        page.screenshot(path=data/f'layout-{w}.png')
    from practice import practice
    practice(page,url,cases,emulate=os.environ.get('BAYA_POINTER_TEST')=='1',audit=review)
    browser.close()
