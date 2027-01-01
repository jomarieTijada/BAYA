exec(open('replay.py').read().split("with open('replay")[0])
out=[]
for width in np.arange(301,305.01,.03125):
 vals=[]
 for r in [rs[j-11] for j in [95,53,237]]:
  paths=[[[p['x'],p['y']] for p in l] for l in json.loads(r['stroke_json'])]
  c=rt.capture(B,paths=paths,w=width,h=160,target=r['character_id'])
  net.set_tensor(0,rt.tensor_for(c['ink']));net.invoke()
  prob=rt.softmax(net.get_tensor(87)[0])
  vals.append(abs(float(prob[c['t']])-r['confidence_value']))
 out.append((sum(vals),width,*vals))
print(np.array(sorted(out)[:7]))
