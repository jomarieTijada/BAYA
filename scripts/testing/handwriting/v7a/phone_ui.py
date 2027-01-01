"""Android practice test. Only the new loopback QA tab receives fixture settings."""
import http.server
import json
import os
from pathlib import Path
import subprocess
import threading
from playwright.sync_api import sync_playwright
from practice import practice

directory=Path('apps/mobile/.v7a-preview').resolve()
active=json.loads(Path('apps/mobile/ml/bayaActiveModel.json').read_bytes())
assert active['id']=='v7a-standard' and json.loads((directory/'offline-manifest.json').read_bytes())['model']==active['cacheKey']
class Preview(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw):super().__init__(*args,directory=directory,**kw)
    def log_message(self,*args):pass
    def end_headers(self):
        self.send_header('Cross-Origin-Opener-Policy','same-origin')
        self.send_header('Cross-Origin-Embedder-Policy','credentialless')
        self.send_header('Content-Security-Policy',"connect-src 'self' blob: data:")
        super().end_headers()
    def do_GET(self):
        if self.path.startswith('/learner/'): self.path='/index.html'
        super().do_GET()

def adb(*args):
    return subprocess.check_output(['adb','-s',os.environ['BAYA_ANDROID_SERIAL'],*args],text=True).strip()

cases={}
for c in map(json.loads,open('tmp/v7a-check/cases.jsonl')):
    if 'paths' in c and c['split']=='validation':
        cases[c['y']]=dict(strokes=[[dict(x=x,y=y) for x,y in line] for line in c['paths']],geometry=dict(width=c['w'],height=c['h']))
assert adb('get-state')=='device' and adb('shell','getprop','ro.kernel.qemu')!='1'
print(adb('shell','getprop','ro.product.model'))
with http.server.ThreadingHTTPServer(('127.0.0.1',0),Preview) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    port=server.server_port
    url=f'http://127.0.0.1:{port}/'
    fwd=adb('forward','tcp:0','localabstract:chrome_devtools_remote')
    try:
        adb('reverse','--no-rebind',f'tcp:{port}',f'tcp:{port}')
        try:
            browser=pw.chromium.connect_over_cdp('http://127.0.0.1:'+fwd)
            context=browser.contexts[0]
            page=context.new_page()
            try:
                page.on('pageerror',lambda e:print('page error',str(e)[:130]))
                page.on('worker',lambda w:print('worker',w.url.split('/')[-1]))
                page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
                cdp=context.new_cdp_session(page)
                cdp.send('Emulation.setDeviceMetricsOverride',dict(width=844,height=390,deviceScaleFactor=2,mobile=True))
                practice(page,url,cases)
            finally:
                page.close()
        finally:
            adb('reverse','--remove',f'tcp:{port}')
    finally:
        adb('forward','--remove','tcp:'+fwd)
        server.shutdown()
