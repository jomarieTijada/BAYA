exec(open('replay.py').read().split("with open('replay")[0])
lo,hi=303.15,303.219
for n in [95,53,237,103,154,161,106,63,118,224]+[r['rid'] for r in rs]:
 r=rs[n-11]
 paths=[[[p['x'],p['y']] for p in l] for l in json.loads(r['stroke_json'])]
 seen={};ok=[]
 for width in np.linspace(lo,hi,101):
  c=rt.capture(B,paths=paths,w=width,h=160,target=r['character_id'])
  key=c['ink'].tobytes()
  if key not in seen:
   net.set_tensor(0,rt.tensor_for(c['ink']));net.invoke()
   prob=rt.softmax(net.get_tensor(87)[0]);seen[key]=abs(float(prob.max())-r['confidence_value'])
  if seen[key]<1e-6:ok.append(width)
 if not ok:print('miss',n,min(seen.values()),flush=True)
 elif len(ok)<101:
  d=(hi-lo)/100
  lo,hi=min(ok)-d,max(ok)+d
  print(n,lo,hi,flush=True)
 if hi-lo<1e-6:break
