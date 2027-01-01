import numpy as np
from sklearn.model_selection import GroupKFold
from scipy.optimize import minimize_scalar
from scipy.special import log_softmax

def group_id(row):
    return str(row.get('writer') or row['session'])

def fold_plan(records,maximum,allow_session):
    # Canonical order makes the plan invariant to caller order and model RNG.
    dev=sorted((r for r in records if r['split'] in ('train','validation')),key=lambda r:r['id'])
    if not allow_session and any(not r.get('writer') for r in dev):
        raise ValueError('Writer-level CV requires verified writer IDs for all development sessions')
    groups=np.array([group_id(r) for r in dev])
    blocked={group_id(r) for r in records if r['split'] not in ('train','validation')}
    if set(groups)&blocked:raise ValueError('Development overlaps a diagnostic or reserved group')
    support={}
    for g,r in zip(groups,dev):
        if r['valid'] and r['y']<59:support.setdefault(str(g),set()).add(r['y'])
    def covered(keys,minimum):
        return all(sum(y in support.get(g,()) for g in keys)>=minimum for y in range(59))
    def partitions(keys,n):
        entries=groups[np.isin(groups,list(keys))]
        for a,b in GroupKFold(n_splits=n).split(entries,groups=entries):
            yield sorted(set(entries[a].tolist())),sorted(set(entries[b].tolist()))
    universe=set(groups.tolist())
    for k in range(min(5,maximum,len(universe)),1,-1):
        plan=[]
        for pool,outer in partitions(universe,k):
            if not covered(outer,1) or len(pool)<5:break
            pair=next(((fit,val) for m in range(min(5,len(pool)),len(pool)+1)
                       for fit,val in partitions(pool,m) if covered(fit,4) and covered(val,1)),None)
            if pair is None:break
            plan.append(dict(train=pair[0],validation=pair[1],fold_eval=outer))
        if len(plan)==k:return plan
    raise ValueError('Insufficient disjoint groups with all 59 classes and four training groups per class')

def temperature_fit(logits,y):
    x=np.asarray(logits,dtype=float)
    y=np.asarray(y,dtype=int)
    if not len(y) or not np.isfinite(x).all():raise ValueError('No finite calibration cohort')
    def nll(t):
        return float(-log_softmax(x/t,axis=1)[np.arange(len(y)),y].mean())
    def report(t):
        p=np.exp(log_softmax(x/t,axis=1))
        conf=p.max(1)
        matched=(p.argmax(1)==y)
        bins=np.minimum((conf*10).astype(int),9)
        ece=sum(abs((matched[mask]-conf[mask]).sum()) for mask in (bins==i for i in range(10)))/len(y)
        return dict(nll=nll(t),ece=float(ece),mean_confidence=float(conf.mean()))
    opt=minimize_scalar(nll,method='bounded',bounds=(.25,10.))
    t=float(opt.x) if opt.success and opt.fun<nll(1.) else 1.
    return dict(temperature=t,n=len(y),before=report(1.),after=report(t),
        method='softmax(logits / T), validation originals only. NLL optimum in [0.25,10], ECE with ten equal bins.',
        use='Reported confidence only. Identity and the unrounded 0.80 OCR gate always use raw softmax.')

def calibrate_confidence(results):
    val=[r for r in results if r['split']=='validation' and r['usable'] and
         r['kind'] in ('provisional','reviewed_valid','reviewed_invalid','unrelated')]
    stats=temperature_fit([r['logits'] for r in val],[r['y'] for r in val])
    stats['sources']=Counter(r['kind'] for r in val)
    dump(MODEL/'confidence_calibration.json',stats)
    for r in results:
        r['calibrated_confidence']=float(np.exp(log_softmax(np.asarray(r['logits'],float)/stats['temperature'])).max())
    print('Validation temperature fit',stats)
    return stats
