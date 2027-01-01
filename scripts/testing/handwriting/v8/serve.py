"""Serve a verified private BAYA preview over loopback, including via adb reverse."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse
import hashlib
import json
import subprocess

parser=argparse.ArgumentParser()
parser.add_argument('--port',type=int,default=8788)
options=parser.parse_args()
mobile=Path(__file__).resolve().parents[4]/'apps/mobile'
subprocess.run(['node',mobile/'scripts/select-model.mjs','--check'],check=True)
selection=json.loads((mobile/'ml/bayaActiveModel.json').read_bytes())
candidate=selection['id']
if candidate not in ('v8','v7a-standard'):
    raise ValueError('Select a private preview first.')
folder=mobile/('.v8-preview' if candidate=='v8' else '.v7a-preview')
manifest=json.loads((folder/'offline-manifest.json').read_bytes())
if manifest['model']!=selection['cacheKey']:
    raise ValueError('Rebuild the selected preview.')
for entry in manifest['assets']:
    path=folder/(entry['url'].lstrip('/') or 'index.html')
    if not path.resolve().is_relative_to(folder.resolve()) or hashlib.sha256(path.read_bytes()).hexdigest()!=entry['revision']:
        raise ValueError('Invalid preview file: '+str(path))


class Preview(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw):
        super().__init__(*args,directory=str(folder),**kw)

    def list_directory(self,path):
        self.send_error(404)

    def send_head(self):
        if self.headers.get('Host','').split(':')[0] not in ('localhost','127.0.0.1'):
            self.send_error(403)
            return
        if not Path(self.path.split('?')[0]).suffix and 'text/html' in self.headers.get('Accept',''):
            self.path='/index.html'
        return super().send_head()

    def end_headers(self):
        self.send_header('Cross-Origin-Opener-Policy','same-origin')
        self.send_header('Cross-Origin-Embedder-Policy','credentialless')
        self.send_header('Cache-Control','no-cache')
        super().end_headers()


with ThreadingHTTPServer(('127.0.0.1',options.port),Preview) as server:
    print(f"Serving {selection['cacheKey']} at http://127.0.0.1:{options.port}",flush=True)
    server.serve_forever()
