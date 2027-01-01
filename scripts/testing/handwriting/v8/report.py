"""Compare both actual browser runs on one ordered input stream. Export only aggregates."""
from collections import Counter, defaultdict
from pathlib import Path
import argparse
import csv
import json
import math
import hashlib
import statistics

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--phone', action='store_true', help='Check just the 118 V8 device probes.')
phone=parser.parse_args().phone
tmp=Path('tmp/v8-check')
out=Path('docs/verification/v8/integration')
out.mkdir(parents=True,exist_ok=True)
bundle=Path('apps/mobile/model-bundles/v8')
labels=json.loads((bundle/'labels.json').read_bytes())['classes'][:-1]
policy=json.loads((bundle/'similarity_policy.json').read_bytes())
families=json.loads((bundle/'labels.json').read_bytes())['families']
maxima=defaultdict(float)
issues=Counter()
examples={}
counts=Counter()
records=[]
models=['v7a-standard','v8']


def check(condition,key):
    if not condition:
        issues[key]+=1
        examples.setdefault(key,i)


def compare(key,x,y,tol=1e-8):
    error=abs(x-y)
    maxima[key]=max(maxima[key],error)
    check(math.isfinite(error) and error<=tol,key)


def rows(folder,name):
    with (folder/(name+'.jsonl')).open() as data:
        yield from map(json.loads,data)


def inputs():
    for i,(case,gold) in enumerate(zip(rows(tmp,'cases'),rows(tmp,'golden'),strict=True)):
        if not phone or case['split']=='validation':
            yield i,case,gold


v8_run='v8-phone' if phone else 'v8'
v7_run=None if phone else rows(tmp,models[0])
for (i,c,oracle),v8 in zip(inputs(),rows(tmp,v8_run),strict=True):
    assert v8['index']==i
    if v7_run is not None:
        v7=next(v7_run)
        assert v7['index']==i
    counts['cases']+=1
    for k in ('outcome','observed','mask','tensor'):
        check(oracle.get(k)==v8.get(k),k)
    check(oracle.get('credit',False)==v8['accepted'],'credit')
    if v8['accepted']:
        check(oracle['first']==v8['first'],'first qualifying reference')
        counts['accepted']+=1
    if oracle.get('mask') and v8.get('mask'):
        counts['inferred']+=1
        for k in ('raw','confidence','validity','logit'):
            compare(k,oracle[k],v8[k],1e-6 if k!='logit' else 2e-4)
        for k in ('logits','probabilities','embedding'):
            for x,y in zip(oracle[k],v8[k],strict=True):
                compare(k,x,y,2e-4 if k=='logits' else 1e-6)
        for k,x in oracle['mark'].items():
            y=v8['mark'][k]
            if isinstance(x,(float,int)):
                compare('modifier.'+k,x,y)
            else:
                check(x==y,'modifier.'+k)
        if oracle['evidence']:
            counts['described']+=1
            check(oracle['features'].keys()==v8['features'].keys(),'descriptor keys')
            for k,x in oracle['features'].items():
                compare('feature.'+k,x,v8['features'][k])
        for x,y in zip(oracle['evidence'],v8['evidence'],strict=True):
            counts['pairs']+=1
            # Stage F consumes the final topology and curvature, after the profile adjustment.
            check(set(y)==set(x)-{'original_topology','original_curvature'}, 'pair keys')
            for k in y:
                tol=1e-6 if k in ('distance','centerline','chamfer','snn') else 1e-8
                compare('pair.'+k,x[k],y[k],tol)
            fused=lambda p:sum(w*p[k] for k,w in policy['weights'].items())
            compare('fusion',fused(x),fused(y),1e-6)
    if phone:
        continue
    records.append(({k:v for k,v in c.items() if k not in ('paths','ink','rgba')},
                    [{k:v for k,v in r.items() if k in ('observed','outcome','accepted','ms','inference','raw','validity')} for r in (v7,v8)]))

if phone:
    assert counts['cases']==118
else:
    assert next(v7_run,None) is None
    assert counts['cases']==2291 and counts['inferred']==2276
    assert counts['described']==1859 and counts['pairs']==7436
parity=dict(counts=counts,mismatches=issues,firstMismatch=examples,maximumAbsoluteError=dict(sorted(maxima.items())))
parity['sha256']={name:hashlib.sha256((tmp/name).read_bytes()).hexdigest() for name in
                  ['cases.jsonl','golden.jsonl',v8_run+'.jsonl']+([] if phone else ['v7a-standard.jsonl'])}
print(counts,issues,examples)
if phone:
    parity['device']=json.loads((tmp/'v8-phone.json').read_bytes())
    (tmp/'phone-parity.json').write_text(json.dumps(parity,indent=2)+'\n')
    raise SystemExit(1 if issues else 0)
if issues:
    (tmp/'parity-failure.json').write_text(json.dumps(parity,indent=2)+'\n')
    raise ValueError(issues)
(out/'parity.json').write_text(json.dumps(parity,indent=2)+'\n')


def csvout(name,rows):
    with (out/name).open('w',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


def summarize(data):
    r={}
    for j,model in enumerate(models):
        p=[(c,results[j]) for c,results in data if c['kind']=='primary']
        n=[results[j] for c,results in data if c['kind']=='incorrect']
        accepted=sum(v['accepted'] for _,v in p)
        fa=sum(v['accepted'] for v in n)
        ocr=sum(v.get('observed')==c['target'] for c,v in p)
        r.update({model+'_'+k:v for k,v in dict(ocr=ocr,accepted=accepted,rejected=len(n)-fa,
          false_accepts=fa,false_rejects=len(p)-accepted,ocr_rate=round(ocr/len(p),6),
          acceptance=round(accepted/len(p),6),rejection=round(1-fa/len(n),6),
          far=round(fa/len(n),6),frr=round(1-accepted/len(p),6)).items()})
    return dict(positive=len(p),negative=len(n),**r)


def subset(split):
    return [(c,r) for c,r in records if c['split']==split]


test=subset('test')
summary={k:summarize(subset(k)) for k in ('test','validation')}
summary['eligibleTest']=summarize([(c,r) for c,r in test if c['eligible']])
summary['curatorSubset']=summarize([(c,r) for c,r in test if c['review']!='unreviewed'])
summary['testOutcomes']={m:{kind:Counter(r[j]['outcome'] for c,r in test if c['kind']==kind)
    for kind in ['primary','incorrect']} for j,m in enumerate(models)}
summary['highConfidenceRejected']={m:sum(r[j].get('raw',0)>=.99 and r[j].get('observed')==c['target'] and not r[j]['accepted']
    for c,r in test if c['kind']=='incorrect') for j,m in enumerate(models)}
classes=[dict(label=label,modifier=families[label][1],**summarize([(c,r) for c,r in test if c['target']==label])) for label in labels]
csvout('held-out-classes.csv',classes)
csvout('modifier-families.csv',[dict(modifier=tag,**summarize([(c,r) for c,r in test if families[c['target']][1]==tag]))
                              for tag in sorted({families[k][1] for k in labels})])
groups=defaultdict(list)
for c,r in records:
    if c['split'] in ('synthetic','reference','raster'):
        groups[c['split'],c['kind']].append((c,r))


def stress(split,kind,group):
    result=dict(split=split,kind=kind,n=len(group))
    for j,m in enumerate(models):
        result[m+'_accepted']=sum(r[j]['accepted'] for c,r in group)
        result[m+'_rejected']=len(group)-result[m+'_accepted']
    result['v8_modifier_veto']=sum('modifier' in r[1]['outcome'] for c,r in group)
    return result


csvout('stress.csv',[stress(s,k,g) for (s,k),g in groups.items()])
csvout('stress-classes.csv',[dict(label=label,**stress(s,k,[(c,r) for c,r in g if c['target']==label]))
       for (s,k),g in groups.items() for label in labels if any(c['target']==label for c,_ in g)])
for j,m in enumerate(models):
    stats=json.loads((tmp/(m+'.json')).read_bytes())
    for k in ('ms','inference'):
        times=sorted(r[j][k] for c,r in test if 'inference' in r[j])
        stats[k]=dict(n=len(times),median=statistics.median(times),p95=times[math.ceil(.95*len(times))-1])
    summary[m]=stats
(out/'comparison.json').write_text(json.dumps(summary,indent=2)+'\n')
print(json.dumps(summary['test'],indent=2))
