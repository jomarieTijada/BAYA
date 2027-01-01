"""Read-only stress test. Each view must pass the original F independently."""
exec(open('replay.py').read().split("with open('replay")[0])
import base64,io
from collections import Counter
out=pathlib.Path('recheck')
def data():
 for r in rs:
  paths=[[[p['x'],p['y']] for p in l] for l in json.loads(r['stroke_json'])]
  yield 'phone',r['rid'],r['character_id'],rt.capture(B,paths=paths,w=379,h=200,target=r['character_id'])
 for i,line in enumerate((out/'cases.jsonl').open()):
  a=json.loads(line)
  assert a['split'] in ('validation','synthetic','reference','raster')
  if a['kind'] in ('template','alpha','width_5.5','width_8.5','size_0.86','size_1.14','shift'):continue
  t=a['target']
  if 'paths' in a:c=rt.capture(B,paths=a['paths'],w=a['w'],h=a['h'],target=t)
  else:
   ink=np.frombuffer(base64.b64decode(a['ink']),np.uint8).reshape(160,160)
   c=dict(ink=ink,mark=rt.modifier(ink),usable=True,y=-100,t=labels.index(t))
  yield a['kind'],i,t,c

def check(c):
 net.set_tensor(0,rt.tensor_for(c['ink']));net.invoke()
 h=[net.get_tensor(t)[0] for t in [87,91,94]]
 prob=rt.softmax(h[0]); pred=int(prob.argmax())
 if pred!=c['t']:return 'wrong'
 if prob[pred]<.8:return 'ocr'
 if rt.expit(h[2].item())<.35:return 'validity'
 if rt.modifier_gate(c['mark'],marks[pred]):return 'mark'
 return rt.decision(c,rt.measure_case(c,h,bank,stats,marks,{}),rule)

phone={int(r['id']):r for r in csv.DictReader((out/'phone.csv').open())}
dev={int(r['id']):r for r in csv.DictReader((out/'controls.csv').open())}
with (out/'stability.csv').open('w',newline='') as f:
 w=csv.writer(f);w.writerow(['kind','id','target','accepted','base','left','right','up','down'])
 for n,(kind,i,t,c) in enumerate(data()):
  r=(phone if kind=='phone' else dev)[i]
  if not c['usable']:
   assert r['accepted']=='False'
   continue
  a=c['ink']
  assert hashlib.sha256(a.tobytes()).hexdigest()==r['mask'],(kind,i)
  orig=check(c)
  assert (orig=='accepted')==(r['before']=='True')
  row=[kind,i,t,r['accepted'],orig]
  for axis,d in [(1,-1),(1,1),(0,-1),(0,1)]:
   b=np.roll(a,d,axis)
   if np.any(np.take(a,0 if d<0 else -1,axis)):row.append('edge')
   else:row.append(check(dict(c,ink=b)))
  w.writerow(row)
  if n%100==0:print(n,flush=True);f.flush()
