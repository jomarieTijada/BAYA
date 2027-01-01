"""Frozen notebook inference only. Private intermediate files stay in tmp/."""
import ast
import base64
import hashlib
import json
import sys
import time
from pathlib import Path

import numpy as np
import torch

private = Path('tmp/v7a-check')
private.mkdir(parents=True,exist_ok=True)
research = Path('ml/research/v7a-standard')
bundle = Path('apps/mobile/model-bundles/v7a-standard')
source = next((research/'notebooks').glob('*V7A*.ipynb')).read_bytes()
assert hashlib.sha256(source).hexdigest() == '159affb5ea6d1902e29c07783e0fe96f530bc2d05b16a432a30017e362bda787'
def cell(i):
    return ''.join(json.loads(source)['cells'][i]['source'])

def definitions(i, names):
    tree = ast.parse(cell(i))
    tree.body = [n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name in names]
    exec(compile(tree,'notebook','exec'),globals())

def read(p):
    return json.loads(p.read_bytes())

def digest(a):
    return hashlib.sha256(a.tobytes()).hexdigest()

exec(cell(5))
exec(cell(6))
definitions(3, {'fingerprint','rng_for','batch_tensor'})
exec(cell(9).split('records,split_hash=load_sources')[0])
exec(cell(19))
exec(cell(23).split('rows=subset_rows')[0])
exec(cell(27))
exec(cell(29))
exec(cell(33))
exec(cell(48).split('# External geometry')[1].split('\n',1)[1].split('def _profile_plot')[0])
exec(cell(50).split('def method_grid')[0])
torch.set_num_threads(2)
cv2.setNumThreads(1)
cfg = read(bundle/'preprocessing.json')
rule = read(bundle/'similarity_policy.json')['selected']
temp = read(bundle/'confidence_calibration.json')['temperature']
model = Candidate(False)
model.load_state_dict(torch.load(research/'checkpoints/best_model.pt',map_location='cpu',weights_only=True))
model.eval()
bank = {}
stats = {}
refs = read(bundle/'reference_embeddings.json')
struct = read(bundle/'structural_profiles.json')
curve = read(bundle/'curvature_profiles.json')
for y,label in enumerate(LABELS[:-1]):
    stats[y] = {**struct[label]['features'], **curve[label]['features']}
    bank[y] = [(np.array(r['embedding'],np.float32),prepare_shape(255-np.asarray(Image.open(bundle/r['image'])))) for r in refs[label]]

records,split = load_sources(Path(sys.argv[1]),None,SUPERVISION,MODE,private,private)
assert split == read(research/'reports/run_config.json')['partition']
rows = materialize(records,cfg)
train = originals(rows,'train')
_edit_gallery = _centroid_fit([r['ink'] for r in train],np.array([r['y'] for r in train]),len(train))[1:]
cases,evaluation_hash = evaluation_cases(rows,cfg)
print("Suite",len(cases),evaluation_hash,flush=True)
match = evaluation_hash == read(research/'reports/comparison_input.json')['evaluation_sha256']
probes = {}
for c in cases:
    if c['split']=='validation' and c['kind'] in ('provisional','reviewed_valid','variation','unrelated','synthetic_unrelated'):
        probes.setdefault(c['y'],c)
for c in cases:
    if c['split']=='validation' and c['kind']=='structural':
        probes.setdefault('defect '+str(c['y']),c)
print("Matched suite",match,"probes",len(probes),flush=True)
probe_ids = {id(c) for c in probes.values()}
by_id = {r['id']:r for r in rows}
def vector(r):
    paths = _physical(r)
    xy = np.concatenate(paths)
    frame = _frame(paths,cfg['span'])
    witness = _ink_counts(_draw(frame,cfg['width'])) != _ink_counts(_draw(frame,cfg['guard_width']))
    return dict(paths=r['paths'],w=r['w'],h=r['h'],bbox=[*xy.min(0),*xy.max(0)],witness=witness,
                width=cfg['guard_width'] if witness else cfg['width'],physical=[p.tolist() for p in paths])

def oracle(c):
    image=c['ink']
    x=batch_tensor([image])
    with torch.inference_mode():
        heads=tuple(t[0].numpy() for t in model(x))
    out=score_case(c,heads,bank,stats)
    for s in out['scores']:
        s.pop('cost_ms')
        s['fusion']=mix_score(s,rule['weights'])
    return dict(tensor=digest(x.numpy()),mask=digest(image>30),logits=heads[0].tolist(),embedding=heads[1].tolist(),
        pred=out['pred'],raw=out['confidence'],calibrated=float(torch.from_numpy(heads[0]/temp).softmax(0).max()),
        validity=out['validity'],scores=out['scores'],features=out['features'],accepted=assess(out,rule))

def cast(x):
    if isinstance(x,np.generic):return x.item()
    raise TypeError(type(x))

with open(private/'cases.jsonl','w') as stream:
    for c in cases:
        probe=id(c) in probe_ids
        if not probe and c['split']!='diagnostic':continue
        original=c['kind'] in ('reviewed_valid','provisional')
        fields=vector(by_id[c['id']]) if original else {}
        if not original or probe:
            fields['ink']=base64.b64encode(c['ink']).decode()
        if probe:fields['oracle']=oracle(c)
        print(json.dumps(dict(**fields,split=c['split'],kind=c['kind'],name=c['subtype'],y=c['y']),default=cast,separators=(',',':')),file=stream)
(private/'suite.json').write_text(json.dumps(dict(matched=match,digest=evaluation_hash,probes=len(probes))))
print("Finished",flush=True)
