from db import *
import sys,os,hashlib
sys.dont_write_bytecode=True
root=pathlib.Path('../..').resolve()
sys.path[:0]=[str(root/'tmp/v8-deps'),str(root/'ml/research/v8/model')]
import reference_runtime as rt
import numpy as np,cv2
from ai_edge_litert.interpreter import Interpreter
from PIL import Image
model=root/'apps/mobile/model-bundles/v8'
B=rt.load_bundle(model)
labels,cfg,bank,stats,marks,rule,temp=B
net=Interpreter(model_path=str(model/'modelV8.tflite'),num_threads=3)
net.allocate_tensors()
rs=rows("select w.rowid as rid,* from writing_attempts w join activity_attempts using(attempt_id) where scoring_method='baya_v8' order by attempted_at")

with open('replay.jsonl','w') as f:
 for i,r in enumerate(rs):
  paths=[[[p['x'],p['y']] for p in l] for l in json.loads(r['stroke_json'])]
  X,Y=np.concatenate(paths).T

  ratio=379/200
  c=rt.capture(B,paths=paths,w=ratio*320,h=320,target=r['character_id'])
  ink=c['ink'];net.set_tensor(0,rt.tensor_for(ink));net.invoke()
  heads=[net.get_tensor(t)[0] for t in [87,91,94]]
  m=rt.measure_case(c,heads,bank,stats,marks,{})
  name=labels[m['pred']]
  outcome=rt.decision(c,m,rule)
  a=rt.v8_shape(ink)
  bw,bh=np.ptp(X),np.ptp(Y)
  mask=(ink>30).astype('uint8')
  _,_,w,h=cv2.boundingRect(mask)
  feat=a['features']
  z={k:abs(feat[k]-s['median'])/s['scale'] for k,s in stats[c['t']].items()}
  pairs=m['pairs']
  for p in pairs:p['fusion']=sum(p[k]*v for k,v in rule['weights'].items())
  info=dict(id=r['rid'],target=r['character_id'],pred=name,raw=m['prob'],calibrated=float(rt.softmax(heads[0]/temp).max()),validity=m['validity'],outcome=outcome,raw_delta=abs(m['prob']-r['confidence_value']),match=name==r['recognized_result'],same_credit=(outcome=='accepted')==(r['result_status']=='valid'),width=bw,height=bh,extent=max(bw,bh/ratio),aspect=bw*ratio/bh,cx=(X.min()+X.max()-1)/2,cy=(Y.min()+Y.max()-1)/2,stroke_count=len(paths),points=len(X),fill=mask.sum()/(w*h),ink_fraction=mask.mean(),thickness_proxy=mask.sum()/max(1,np.count_nonzero(a['centerline'] if 'centerline' in a else rt.skeletonize(mask))),mark=c['mark'],z=z,features=feat,logits=heads[0].tolist(),validity_logit=float(heads[2][0]),pairs=pairs,geometry=m.get('geometry'),bend=m.get('bend'),mark_issue=m.get('mark_issue'))
  Image.fromarray(255-ink).save(f"rasters/{r['rid']}.png")
  print(json.dumps(info,default=lambda x:x.item()),file=f,flush=True)
  if i%20==0:print(i,name,info['raw_delta'],outcome,info['same_credit'],flush=True)


