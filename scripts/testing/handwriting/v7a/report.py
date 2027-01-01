"""Verify notebook agreement and publish counts only. No paths, strokes or learner IDs."""
from collections import Counter
from pathlib import Path
import json
import numpy as np
from sklearn.metrics import precision_recall_fscore_support

tmp = Path('tmp/v7a-check')
dest = Path('docs/verification/v7a-standard')
dest.mkdir(parents=True, exist_ok=True)
bundle = Path('apps/mobile/model-bundles/v7a-standard')
labels = json.loads((bundle/'labels.json').read_bytes())
classes = labels['classes']
mods = [labels['base_modifier_mapping'][l][1] for l in classes[:-1]] + [None]

def rows(name):
    with open(tmp/(name+'.jsonl')) as f:
        return list(map(json.loads, f))

def publish(name, result):
    (dest/(name+'.json')).write_bytes((json.dumps(result, indent=2, allow_nan=False)+'\n').encode())

cases = rows('cases')
outside = rows('external')
suite = json.loads((tmp/'suite.json').read_bytes())
assert suite['matched'] and suite['probes'] == 112

def parity(data):
    maxima = Counter()
    checks = Counter()
    def compare(key, left, right, atol=1e-8, rtol=0):
        np.testing.assert_allclose(left, right, atol=atol, rtol=rtol, equal_nan=False, err_msg=key)
        maxima[key] = max(maxima[key], float(np.max(np.abs(np.asarray(left)-right))))
    for r in data:
        c = cases[r['index']]
        o = c['oracle']
        assert r['diff'] == 0 and all(r[k] == o[k] for k in ('tensor','mask','pred','accepted'))
        checks['exact_pixels_mask_tensor_class_decision'] += 1
        if 'paths' in c:
            checks['vectors'] += 1
            assert r['witness']==c['witness'] and r['width']==c['width']
            checks['thin_witness'] += int(c['witness'])
            compare('bbox',r['bbox'],c['bbox'])
            assert len(c['paths'])==len(r['physical'])
            for norm,xy,restored in zip(c['paths'],c['physical'],r['physical']):
                compare('physical',restored,xy)
                compare('normalized',np.array(restored)/[c['w'],c['h']],norm)
        for key in ('logits','embedding','raw','calibrated','validity'):
            compare(key,r[key],o[key],2e-4,1e-5)
        assert len(r['scores'])==len(o['scores'])
        if not o['scores']:
            continue
        assert set(r['features']) == set(o['features'])
        for key,v in o['features'].items():
            compare('features',r['features'][key],v)
        checks['feature_vectors'] += 1
        assert len(r['scores'])==4
        for actual,expected in zip(r['scores'],o['scores']):
            assert actual['referenceIndex']==expected['index']
            for key in ('snn','fusion','dx','dy','ssim_raw','ssim','spatial','curvature','topology',
                        'extra_span','extra_fraction','missing_span','missing_fraction'):
                compare(key,actual[key],expected[key],1e-6 if key in ('snn','fusion') else 1e-8)
            checks['reference_pairs'] += 1
    assert len(data)==112 and {cases[r['index']]['y'] for r in data}==set(range(60))
    return dict(suite=suite, checks=checks, max_absolute_error=maxima)

def counts(rs):
    return dict(n=len(rs),accepted=sum(int(r['accepted']) for r in rs),
                rejected=sum(int(not r['accepted']) for r in rs))

def latency(rs):
    median,p95 = np.percentile([r['ms'] for r in rs],[50,95])
    return dict(n=len(rs), median_ms=round(median,2),p95_ms=round(p95,2))

def describe(rs):
    y = np.array([r['y'] for r in rs])
    pred = np.array([r['pred'] for r in rs])
    assert set(y)==set(range(59))
    p,r,f,_ = precision_recall_fscore_support(y,pred,labels=np.arange(59),average='macro',zero_division=0)
    eligible = [i for i,t in enumerate(y) if mods[t]!='not_applicable']
    return dict(**counts(rs), top1_correct=int(sum(y==pred)),top1_accuracy=float(np.mean(y==pred)),
                macro_precision=p,macro_recall=r,macro_f1=f,
                modifier_correct=sum(mods[y[i]]==mods[pred[i]] for i in eligible),modifier_total=len(eligible),
                latency=latency(rs),outcomes=Counter(r.get('stage') or 'unknown' for r in rs))

def analyze(name, source, split):
    raw=rows(name)
    idx=[r['index'] for r in raw]
    assert len(idx)==len(set(idx))
    results = [{**source[r['index']],**r} for r in raw if source[r['index']]['split']==split]
    valid = [r for r in results if r['kind']=='provisional']
    assert len(valid)==sum(c['kind']=='provisional' and c['split']==split for c in source)
    report = dict(original=describe(valid), per_class={})
    for i,label in enumerate(classes[:-1]):
        subset = [r for r in results if r['y']==i]
        group = [r for r in subset if r['kind']=='provisional']
        entry = dict(**counts(group), top1_correct=sum(r['pred']==i for r in group))
        for kind in ('variation','structural','ambiguous'):
            local = [r for r in subset if r['kind']==kind]
            if local:entry[kind]=counts(local)
        report['per_class'][label]=entry
    if split=='diagnostic' and name=='v7a-standard':
        assert len(results)==2506
        for kind in ('variation','structural','ambiguous','synthetic_unrelated'):
            pool = [r for r in results if r['kind']==kind]
            report[kind] = dict(**counts(pool),by_subtype={k:counts([r for r in pool if r['name']==k])
                                             for k in sorted(set(r['name'] for r in pool))})
        noise = [r for r in results if r['kind']=='synthetic_unrelated']
        tp = sum(r['pred']==59 for r in noise)
        fp = sum(r['pred']==59 for r in valid)
        report['no_class_top1'] = dict(tp=tp,fp=fp,fn=len(noise)-tp,precision=tp/(tp+fp) if tp+fp else None,recall=tp/len(noise))
    print(name,split,report['original'])
    return report

actual=rows('v7a-standard')
result=parity([r for r in actual if 'oracle' in cases[r['index']]])
if (tmp/'v7a-standard-probes.jsonl').exists():
    repeated=parity(rows('v7a-standard-probes'))
    assert repeated['checks']==result['checks']
    result['repeat_verified']=True
print(result)
publish('parity',result)
for model in ('v7a-standard','v6-final','v6-final-topology'):
    data={split:analyze(model,cases,split) for split in ('diagnostic','validation')}
    data['external']=analyze(model.replace('-topology','')+'-external'+('-topology' if model.endswith('topology') else ''),outside,'external')
    publish(model,data)
phone=rows('v7a-standard-phone')
assert len(phone)==59 and {cases[r['index']]['y'] for r in phone}==set(range(59))
summary = dict(**counts(phone),latency=latency(phone),top1_correct=sum(cases[r['index']]['y']==r['pred'] for r in phone))
print('physical Chrome',summary)
publish('android',summary)
