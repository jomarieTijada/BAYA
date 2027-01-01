"""Reproduce the exploratory V7A cascade on the four designated training sessions.
Run from C:/BAYA after preparing the original checked local auditor workspaces.
"""
from .base import cell
import torch, numpy as np
from pathlib import Path
import json
import hashlib
import time
from collections import Counter
p=Path('apps/mobile/model-bundles/v7a-standard')
read=lambda k:json.loads((p/(k+'.json')).read_bytes())
exec(cell(5));exec(cell(6));exec(cell(19));exec(cell(23).split("rows=subset_rows")[0]);exec(cell(33))
exec(cell(3)[cell(3).index('def batch_tensor'):cell(3).index('def setup')]);exec(cell(48).split("def _profile_plot")[0])
exec(cell(50).split("def method_grid")[0])
cfg=read('preprocessing');pol=read('similarity_policy')['selected']
m=Candidate(False);torch.set_num_threads(4);cv2.setNumThreads(1)
m.load_state_dict(torch.load('ml/research/v7a-standard/checkpoints/best_model.pt',map_location='cpu',weights_only=True));m.eval()
b=read('reference_embeddings');st=read('structural_profiles');cu=read('curvature_profiles')
bank={y:[(np.array(r['embedding'],np.float32),prepare_shape(255-np.asarray(Image.open(p/r['image'])))) for r in b[t]] for y,t in enumerate(LABELS[:-1])}
profiles={y:{**st[t]['features'],**cu[t]['features']} for y,t in enumerate(LABELS[:-1])}
q=json.loads(Path('tmp/baya-review-incorrect/queue.json').read_bytes())
cases=[]
for r in q:
 if int(r['session_id'][-2:])>=4:continue
 row=dict(paths=r['strokes'],w=r['width'],h=r['height'])
 if ready(row):cases.append(dict(y=LABELS.index(r['target']),ink=render(row,cfg),usable=True))
print(len(cases))
heads=forward_inks(m,[c['ink'] for c in cases]);out=Counter()
for c,h in zip(cases,zip(*heads)):
 l,z,v=h
 if np.argmax(l)!=c['y']:continue
 out['ocr']+=1
 if torch.tensor(l).softmax(0).max()<.8:continue
 out['conf']+=1
 if v.item()<np.log(.7/.3):continue
 out['valid']+=1
 rs=[dict(compare_shape(prepare_shape(c['ink']),s,c['y'],profiles),snn=float(1-np.linalg.norm(z-e)/2)) for e,s in bank[c['y']]]
 best=max(rs,key=lambda s:mix_score(s,pol['weights']))
 if mix_score(best,pol['weights'])>=.64:
  out['accepted']+=1
  out['conf99']+=int(torch.tensor(l).softmax(0).max()>=.99)
  out['weak']+=int(min(best[k] for k in ('curvature','topology','spatial'))<.64)
  out['snn_lift']+=int(np.mean([best[k] for k in ('curvature','topology','spatial','ssim')])<.64)
print(out)
path=Path('tmp/baya-v8/v7a_probe.json')
path.parent.mkdir(exist_ok=True,parents=True)
path.write_text(json.dumps(dict(eligible=len(cases),cascade=out,rule=pol),indent=2),encoding='utf8')

