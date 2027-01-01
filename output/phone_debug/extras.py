"""Offline diagnostic only. Never submit an edited drawing to award credit."""
exec(open('replay.py').read().split("with open('replay")[0])
from collections import Counter
out=pathlib.Path('recheck')
p={int(r['id']):r for r in csv.DictReader((out/'phone.csv').open())}
extra=[]
for r in rs:
 i=r['rid'];t=r['character_id']
 expect=marks[labels.index(t)]['expected']
 if expect not in ('above','below','virama'):continue
 paths=[[[q['x'],q['y']] for q in l] for l in json.loads(r['stroke_json'])]
 c=rt.capture(B,paths=paths,w=379,h=200,target=t)
 n,im,s,xy=cv2.connectedComponentsWithStats((c['ink']>30).astype('uint8'))
 if n!=4:continue
 ids=np.argsort(-s[1:,4])+1
 main=ids[0]
 desc=[]
 for j in ids[1:]:
  dx,dy=xy[j]-xy[main]
  desc.append(('above' if dy<0 else 'below')+str(round(dx)))
 # Look only at the temporal prefix before a late detached stroke, never optimize by score.
 for k in range(len(paths)-1,0,-1):
  a=rt.capture(B,paths=paths[:k],w=379,h=200,target=t)
  if not a['usable']:continue
  if cv2.connectedComponents((a['ink']>30).astype('uint8'))[0]!=3:continue
  net.set_tensor(0,rt.tensor_for(a['ink']));net.invoke()
  res=rt.assess(B,a,[net.get_tensor(z)[0] for z in [87,91,94]])
  extra.append(dict(id=i,target=t,expected=expect,parts='/'.join(desc),original=p[i]['outcome'],prefix=res['outcome'],remaining_strokes=len(paths)-k,prefix_mark=a['mark']['tag']))
  break
with (out/'extra_parts.csv').open('w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(extra[0]));w.writeheader();w.writerows(extra)
print(Counter((r['original']=='accepted',r['prefix']=='accepted') for r in extra))
