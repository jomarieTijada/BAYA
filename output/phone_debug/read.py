import websocket, json,urllib.request,subprocess,pathlib,base64
P=pathlib.Path('raw')
subprocess.run(['adb','forward','tcp:9227','localabstract:chrome_devtools_remote'],check=True,stdout=subprocess.PIPE)
tabs=json.load(urllib.request.urlopen('http://127.0.0.1:9227/json/list'))
tab=next(t for t in tabs if t['url'].startswith('http://127.0.0.1:8788/') and t['title']=='BAYA')
ws=websocket.create_connection(tab['webSocketDebuggerUrl'],suppress_origin=True,timeout=60)
def js(code):
 ws.send(json.dumps(dict(id=1,method='Runtime.evaluate',params=dict(expression='(async()=>{'+code+'})()',returnByValue=True,awaitPromise=True))))
 while True:
  x=json.loads(ws.recv())
  if x.get('id')==1: break
 r=x['result']['result']
 if 'value' not in r:raise ValueError(str(r)[:400])
 return r['value']
if __name__=='__main__':
 data=js("""let files=[];async function walk(dir,p){for await(const [k,v] of dir.entries()){if(v.kind==='directory')await walk(v,p+k+'/');else {try{let f=await v.getFile();files.push([p+k,f.size,f.lastModified])}catch(e){files.push([p+k,e.message])}}}}
 await walk(await navigator.storage.getDirectory(),'');return {files,db:await indexedDB.databases(),keys:Object.keys(localStorage),session:Object.keys(sessionStorage),cache:await caches.keys(),worker:navigator.serviceWorker.controller?.scriptURL,resources:performance.getEntriesByType('resource').filter(r=>r.name.includes('litert')||r.name.includes('inference-')||r.name.includes('tflite')).map(r=>r.name)}""")
 print(str(data)[:1500]);(P/'inventory.json').write_text(json.dumps(data,indent=2))
