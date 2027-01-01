"""Sensitivity analysis only. Never read test rows or select a winner automatically."""
import csv
import json
import itertools
from pathlib import Path

folder = Path('output/phone_debug/recheck')
model = Path('apps/mobile/model-bundles/v8')
def read(name):
    return json.loads((model/(name+'.json')).read_bytes())

policy = read('similarity_policy')
marks = read('modifier_profiles')
geo, curve = read('structural_profiles'), read('curvature_profiles')


def downstream(label,g):
    m=g['mark']
    profile=marks[label]
    want=profile['expected']
    if want!='not_applicable':
        if m['count']>1 or m['tag']!=want or (want=='virama' and not m['cross']):
            return -1
        if want!='none' and any(abs(m[k]-d['median'])/d['scale']>4 for k,d in profile['ranges'].items()):
            return -1
    if any(abs(g['features'][k]-d['median'])/d['scale']>policy['zlimit']
           for k,d in {**geo[label],**curve[label]}.items()):
        return -1
    if all(p['missing_fraction']>policy['residual'] for p in g['evidence']):
        return -1
    return max((sum(w*p[k] for k,w in policy['weights'].items()) for p in g['evidence']
                if min(p['topology'],p['curvature'])>=policy['component']
                and min(p['local'],p['centerline'])>=policy['local_floor']),default=-1)


negatives = {'branch','extra_stroke','broken','missing','loop','hook','curves','scribble',
             'wrong_target','missing_mark','duplicate_mark','misplaced_mark','wrong_mark'}
samples=[]
with (folder/'cases.jsonl').open() as cases, (folder/'golden.jsonl').open() as gold:
    for c,g in zip(map(json.loads,cases),map(json.loads,gold),strict=True):
        assert c['split'] in ('validation','reference','raster','synthetic')
        if c['split']!='validation' and c['kind'] not in negatives:
            continue
        best = downstream(c['target'],g) if g.get('observed')==c['target'] else -1
        raw,val=g.get('raw',0),g.get('validity',0)
        assert (raw>=.80 and val>=.35 and best>=.72)==g.get('credit',False)
        samples.append((c['kind'] if c['split']=='validation' else 'synthetic',raw,val,best,g.get('credit',False)))
rows=[]
for raw,val,floor in [*itertools.product([.8,.75],[.35,.3],[.72,.71]),(.8,.35,'heads-only')]:
    row=dict(ocr=raw,validity=val,fusion=floor)
    for group in ('primary','incorrect','synthetic'):
        diff=[]
        for kind,r,v,best,before in samples:
            if kind!=group:
                continue
            minimum=(.71 if r>=.99 and v>=.95 else .72) if floor=='heads-only' else floor
            diff.append(int(r>=raw and v>=val and best>=minimum)-int(before))
        row[group+'_added']=sum(diff)
    rows.append(row)
# The final profile checks graph counts in the browser on the same controls.
with (folder/'controls.csv').open() as f:
    results = {int(r['id']): r for r in csv.DictReader(f)}
assert len(results) == 2174
guarded = dict(ocr=.8, validity=.35, fusion='guarded', primary_added=0,
               incorrect_added=0, synthetic_added=0)
with (folder/'cases.jsonl').open() as cases:
    for i, c in enumerate(map(json.loads, cases)):
        assert c['split'] in ('validation','reference','raster','synthetic')
        r = results[i]
        assert r['kind'] == c['kind'] and r['target'] == c['target']
        group = c['kind'] if c['split']=='validation' else 'synthetic'
        if c['split']=='validation' or c['kind'] in negatives:
            guarded[group+'_added'] += int(r['accepted']=='True') - int(r['before']=='True')
rows.append(guarded)
with (folder/'sensitivity.csv').open('w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=rows[0])
    w.writeheader()
    w.writerows(rows)
