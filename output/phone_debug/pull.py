from read import *
import hashlib,sqlite3
data=json.loads((P/'inventory.json').read_text())
for name,size,stamp in data['files']:
 p=P/name;p.parent.mkdir(exist_ok=True)
 b=bytearray()
 for i in range(0,size,262144):
  b.extend(base64.b64decode(js(f"""let d=await (await navigator.storage.getDirectory()).getDirectoryHandle('expo-sqlite'), f=await (await d.getFileHandle('{p.name}')).getFile();if(f.lastModified!=={stamp})throw Error("changed");let a=new Uint8Array(await f.slice({i},{i+262144}).arrayBuffer()),s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.slice(i,i+8192));return btoa(s)""")))
 assert len(b)==size
 p.write_bytes(b);print(name,b[:45],b.find(b'SQLite format 3'))
 off=b.find(b'SQLite format 3')
 if off>=0:(P/'baya.db').write_bytes(b[off:])
data=js("""let c=await caches.open((await caches.keys())[0]),out={};for(let req of await c.keys()){let path=new URL(req.url).pathname;if(path.includes('/models/')||path.includes('inference-')||path.endsWith('offline-manifest.json')){let a=await (await c.match(req)).arrayBuffer();out[path]=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),v=>v.toString(16).padStart(2,'0')).join('')}}return out""")
(P/'cache.json').write_text(json.dumps(data,indent=2));print(len(data),[k for k in data if 'inference-' in k or k.endswith('tflite')])
