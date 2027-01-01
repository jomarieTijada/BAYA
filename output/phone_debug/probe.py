exec(open('replay.py').read().split("with open('replay")[0])
for ratio in [303.3125/160,303.3125/240,303.3125/180,303.3125/200,303.3125/220,303.3125/140,303.3125/192,303.3125/256,1.75,1.5,2,1.25]:
 vals=[]
 for r in [rs[j] for j in [0,10,13,20,99,220]]:
  paths=[[[p['x'],p['y']] for p in l] for l in json.loads(r['stroke_json'])]
  c=rt.capture(B,paths=paths,w=ratio*320,h=320,target=r['character_id'])
  net.set_tensor(0,rt.tensor_for(c['ink']));net.invoke()
  prob=rt.softmax(net.get_tensor(87)[0])
  vals.append(round(float(prob[c['t']])-r['confidence_value'],6))
 print(ratio,vals,flush=True)
