"""Publish aggregates only. Never export input paths, bitmaps or user identifiers."""
from study import Study, KNOWN, GROUPS, LIMITS, POS, CHALLENGE
from portable import replace_geometry
from geometry import diversity
from extract import variant_of
from collections import Counter
import json, sys, hashlib
from pathlib import Path
import numpy as np


def read(p):
    return json.loads(p.read_text(encoding='utf-8-sig'))


def counts(mask, flags):
    return dict(n=int(mask.sum()),accepted=int(flags[mask].sum()))


def evaluate(folder,split,cal,portable):
    rows=read(folder/(split+'.json'))
    study=Study(rows)
    assert len(set(x['source'] for x in rows if x['variant']=='original'))==630
    assert all(m.sum()==10 for m in study.origins)
    assert all(r['accepted']==bool(study.same[i] and study.base['E'][i]) and
               r['v4']['accepted']==bool(study.same4[i] and study.base['V4'][i]) for i,r in enumerate(rows))
    ablations={}
    for base,group in [('E',cal),('B + structure',cal['spatial'])]:
        if base!='E':
            study.spatial()
        ablations[base]={}
        for key,setting in group['selected'].items():
            accepted=study.passes(setting['limits'])
            ablations[base][key]=dict(**study.summary(key,accepted),q=setting['q'])
    light=read(folder/(split+'-light.json'))
    replace_geometry(study,light)
    study.base['F']=study.passes(portable['selected']['limits'])
    report={}
    for profile,raw in study.base.items():
        legacy=profile=='V4'
        valid=study.accepted(profile,raw)
        correct=study.same4 if legacy else study.same
        variants={}
        for name in sorted(set(study.variant.tolist())):
            mask=study.variant==name
            variants[name]=dict(**counts(mask,valid),anyLabel=int(raw[mask].sum()),ocr=int(correct[mask].sum()))
        totals=study.summary(profile,raw)
        byClass={}
        for key in KNOWN:
            mask=study.target==key
            byClass[key]=dict(ocr=int(correct[mask&study.original].sum()),
                              original=counts(mask&study.original,valid),
                              positive=counts(mask&study.positive,valid),
                              challenge=counts(mask&study.challenge,valid))
        # Each correctly recorded original is also prompted against every other class.
        # Only the predicted class can receive credit. Count its one wrong prompt if eligible.
        false_match=int((study.original & ~correct & raw).sum())
        report[profile]=dict(**totals,ocr=int(correct[study.original].sum()),
            frr=(int(study.positive.sum())-totals['positive'])/int(study.positive.sum()),
            far=totals['challenge']/int(study.challenge.sum()),
            unknownRecall=None if legacy else float(correct[study.unknown].mean()),
            unknownFreeAccepts=int(raw[study.unknown].sum()),wrongPromptAccepts=false_match,
            byClass=byClass,byVariant=variants)
    original=[r for r in rows if r['variant']=='original']
    def reason(r):
        if r['label']=='no_class': return 'no_class'
        if r['prob']<.8: return 'below_floor'
        if r['label']!=r['target']: return 'wrong_identity'
        if not r['shape']['profilePassed']: return 'fusion'
        return 'structure'
    metric={}
    for group,mask in [('positive',study.positive),('challenge',study.challenge)]:
        values=[r['shape'] for r,m in zip(rows,mask) if m and r['accepted']]
        metric[group]={k:[float(v) for v in np.quantile([r[k] for r in values],[.1,.5,.9])]
                       for k in ('snn','foregroundSSIM','fusion','extra_fraction','missing_fraction')}
    e=study.accepted('E',study.base['E'])
    f=study.accepted('F',study.base['F'])
    keys=lambda mask:[(r['target'],r['variant']) for r,m in zip(rows,mask) if m]
    return dict(n=len(rows),originalN=int(study.original.sum()),positiveN=int(study.positive.sum()),
        challengeN=int(study.challenge.sum()),unknownN=int(study.unknown.sum()),wrongPromptN=len(original)*62,
        profiles=report,ablations=ablations,acceptedEPercentiles=metric,
        originalERetries=Counter(reason(r) for r in original if not r['accepted']),
        eToFPositiveLosses=keys(study.positive & e & ~f),eToFPositiveGains=keys(study.positive & ~e & f),
        fAdditionalMsNodeMedian=float(np.median([r['ms'] for r in light if r['geometry']]))),study


def direct_replay(folder,test,params):
    regression=Study(read(folder/'regression.json')).spatial()
    replace_geometry(regression,read(folder/'regression-light.json'))
    regression.base['F']=regression.passes(params)
    actual=(folder/'direct/ocr_snn_ssim_generalized.jsonl').open()
    header=json.loads(next(actual))
    assert header['hash']==hashlib.sha256((folder/'direct/cases.jsonl').read_bytes()).hexdigest()
    assert header['bundle']=='v5-hybrid-df6c06e28b25142b'
    samples=[]
    for study in (test,regression):
        for i,expected in enumerate(study.rows):
            row=json.loads(next(actual))
            row['variant']=variant_of(row)
            assert all(row[k]==expected[k] for k in ('source','target','variant','split','label'))
            assert row['free']==bool(study.base['F'][i]) and row['accepted']==bool(study.base['F'][i] and study.same[i]), (row['target'],row['variant'],i)
            if study is regression:
                samples.append(dict(case=row['source'],ocr=row['prob'],label=row['label'],
                    accepted={k:bool(study.accepted(k,v)[i]) for k,v in study.base.items()},
                    selected=row.get('shape'),references=expected.get('refs')))
    assert not actual.readline() and header['n']==len(test.rows)+len(regression.rows)
    return dict(bundle=header['bundle'],compared=header['n'],disagreements=0,regressions=samples)


if __name__=='__main__':
    root=Path(sys.argv[1])
    cal=read(root/'frozen-comparison.json')
    portable=read(root/'portable-frozen.json')
    assert portable['validationDigest']==cal['validationDigest']==hashlib.sha256((root/'validation.json').read_bytes()).hexdigest()
    assert portable['selected']['limits']==read(Path('apps/mobile/ml/generalizedLimits.json'))
    report=dict(description='Unreviewed proxies. FAR and FRR are challenge and positive-control rates only.',
        positive=sorted(POS),challenge=sorted(CHALLENGE),referenceBank=diversity(),
        calibration=cal,portable=portable)
    report['validation'],validation=evaluate(root,'validation',cal,portable)
    report['test'],test=evaluate(root,'test',cal,portable)
    assert not set(r['source'] for r in test.rows).intersection(r['source'] for r in validation.rows)
    report['browser']=direct_replay(root,test,portable['selected']['limits'])
    with Path(sys.argv[2]).open('x',encoding='utf8') as output:
        json.dump(report,output,indent=2,allow_nan=False)
        output.write('\n')
