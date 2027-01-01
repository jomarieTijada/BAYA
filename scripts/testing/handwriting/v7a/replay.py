"""Real Chrome, private loopback only. Optional physical Chrome via adb."""
from pathlib import Path
import argparse
import functools
import http.server
import json
import os
import subprocess
import threading
import time
from playwright.sync_api import sync_playwright

tmp=Path('tmp/v7a-check')
here=Path(__file__).parent
parser=argparse.ArgumentParser()
parser.add_argument('id',nargs='?',default='v7a-standard')
parser.add_argument('--v8-suite',action='store_true')
parser.add_argument('--external',action='store_true')
parser.add_argument('--phone',action='store_true')
parser.add_argument('--stress',action='store_true')
parser.add_argument('--probes',action='store_true')
parser.add_argument('--topology',action='store_true')
args=parser.parse_args()
name=args.id
tag=name+('-external' if args.external else '')+('-topology' if args.topology else '')+('-phone' if args.phone else '')+('-probes' if args.probes else '')
if args.v8_suite:
    tag='suite-'+tag
tmp.mkdir(parents=True,exist_ok=True)
os.environ['BAYA_REPLAY_TAG']=tag
subprocess.run(['node',here/'browser.mjs',name]+(['ocr_validity_snn_ssim_spatial_topology'] if args.topology else []),check=True)
config=json.loads((tmp/(tag+'.json')).read_bytes())
web=Path('apps/mobile/public')
base=Path('apps/mobile/model-bundles')/name if name in ('v7a-standard','v8') else web/Path(config['model']).parent
files={str(Path(config['modelUrl']).parent.as_posix())+'/'+file:base/file for file in config['sha256']}
files.update({config['runtimeBaseUrl']+file:web/config['runtimeBaseUrl'][1:]/file for file in config['runtimeFiles']})
files['/app.js']=tmp/(tag+'.js')
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        if self.path=='/':
            self.send_response(200)
            self.send_header('Content-Type','text/html')
            self.end_headers()
            self.wfile.write(b'<meta name="viewport" content="width=device-width"><script src="/app.js"></script><body>BAYA local verification</body>')
        elif self.path in files:super().do_GET()
        else:self.send_error(404)
    def translate_path(self,path):return str(files[path])
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
port=server.server_port
url=f'http://127.0.0.1:{port}/'
def adb(*cmd):
    return subprocess.check_output(['adb','-s',os.environ['BAYA_ANDROID_SERIAL'],*cmd],text=True).strip()
def run(page):
    page.on('pageerror',lambda e: print('page error',e))
    page.wait_for_function('typeof app!=="undefined"')
    if args.v8_suite:
        import sys
        sys.path.insert(0,str(here.parent/'v8'))
        from suite import replay
        replay(page, name, config, args.phone)
        return
    print(page.evaluate("""async()=>{const {model,backend}=await app.getBayaModel();return [backend,model.getInputDetails(),model.getOutputDetails()]}"""))
    page.add_script_tag(content=(here/'sample.js').read_text())
    if args.stress:
        if name=='v8':
            import sys
            sys.path.insert(0,str(here.parent/'v8'))
            from controls import exercise
            exercise(page, config)
            page.evaluate('app.disposeBayaModel()')
            return
        assert not args.phone and name=='v7a-standard'
        from stress import exercise
        exercise(page,tmp)
        page.evaluate('app.disposeBayaModel()')
        return
    count=0
    with open(tmp/(tag+'.jsonl'),'w') as out:
        for i,line in enumerate(open(tmp/('external.jsonl' if args.external else 'cases.jsonl'))):
            c=json.loads(line)
            oracle=c.pop('oracle',None)
            if args.probes and not oracle:continue
            if args.phone and not (oracle and 'paths' in c):continue
            if name!='v7a-standard' and 'paths' not in c:continue
            result=page.evaluate('async row=>window.sample(row).catch(e=>{throw Error([e,e.cause,e.cause?.stack].join())})',dict(**c,probe=bool(oracle and not args.phone and name=='v7a-standard')))
            print(json.dumps(dict(index=i,**result)),file=out,flush=True)
            count+=1
            if count%100==0:print(count,flush=True)
    print('Done',count,page.evaluate('performance.memory?.usedJSHeapSize'))
    page.evaluate('app.disposeBayaModel()')
with sync_playwright() as pw:
    if args.phone:
        assert adb('get-state')=='device' and adb('shell','getprop','ro.kernel.qemu')!='1'
        print(adb('shell','getprop','ro.product.model'))
        fwd=adb('forward','tcp:0','localabstract:chrome_devtools_remote')
        try:
            adb('reverse',f'tcp:{port}',f'tcp:{port}')
            adb('shell','am','start','-a','android.intent.action.VIEW','-d',url,'-p','com.android.chrome')
            time.sleep(2)
            browser=pw.chromium.connect_over_cdp('http://127.0.0.1:'+fwd)
            page=next((p for p in browser.contexts[0].pages if p.url==url),None)
            if page is None:
                page=browser.contexts[0].new_page()
                page.goto(url)
            try:run(page)
            finally:page.close()
        finally:
            adb('forward','--remove','tcp:'+fwd)
            adb('reverse','--remove',f'tcp:{port}')
    else:
        browser=pw.chromium.launch(channel='chrome',args=['--disable-gpu','--enable-precise-memory-info'])
        page=browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True)
        page.goto(url)
        run(page)
        browser.close()
server.shutdown()
