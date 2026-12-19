"""Freeze validation-only thresholds before opening the historical test replay."""
from pathlib import Path
import hashlib, json, sys
import numpy as np
from cases import KNOWN, ROOT

POLICY=json.loads((ROOT/'similarity_policy.json').read_text())
LIMITS=POLICY['selected_policy']['spatial_limits']
POS={'original','pose','gentle','thin','bold','reverse','touch-gap'}
CHALLENGE={'duplicate','loop','break','extra','cross','truncate','bend','flatten','bridge','omit','paired-duplicate'}
UNKNOWN={'scribble','unrelated'}
FEATURES={
    'chamfer':['extra','missing'],
    'topology':['endpoints','forks','regions','loops'],
    'local':['localExtra','localMissing'],
    'contour':['bends','contour'],
    'trajectory':['stray','retrace'],
}
GROUPS={**FEATURES,'distance+local':FEATURES['chamfer']+FEATURES['local'],
        'topology+contour':FEATURES['topology']+FEATURES['contour'],
        'image':sum(list(FEATURES.values())[:4],[]),'all':sum(FEATURES.values(),[])}
QUANTILES=[.90,.95,.97,.98,.99,.995,1.0]


def baselines(row):
    refs=row.get('refs',[])
    eligible=row['prob']>=.80 and row['label']!='no_class'
    assert bool(refs)==eligible
    a=any(r['fusion']>=POLICY['validation_metrics']['ocr_snn_ssim']['threshold'] for r in refs)
    b=any(r['fusion']>=POLICY['selected_policy']['threshold'] and
          all(r[k]<=v for k,v in LIMITS.items()) for r in refs)
    shape=row.get('shape',{})
    d=a and not row.get('rawEI') and not any(shape['structure'].values())
    e=row['free']
    assert not e or (eligible and shape['passed'] and shape['reason']=='matched')
    return dict(V4=row['v4']['free'],A=a,B=b,D=d,E=e)


def reference_ok(r):
    return r['passed'] and not (r['extraBranch'] or r['missingBranch'] or r['extraComponent'] or r['local']['broken'])


class Study:
    def __init__(self,rows):
        self.rows=rows
        self.variant=np.array([r['variant'] for r in rows])
        self.target=np.array([r['target'] for r in rows])
        self.same=np.array([r['label']==r['target'] for r in rows])
        self.same4=np.array([r['v4']['label']==r['target'] for r in rows])
        self.original=self.variant=='original'
        self.positive=np.isin(self.variant,sorted(POS))
        self.challenge=np.isin(self.variant,sorted(CHALLENGE))
        self.unknown=np.isin(self.variant,sorted(UNKNOWN))
        base=[baselines(r) for r in rows]
        self.base={k:np.array([bool(b[k]) for b in base]) for k in base[0]}
        self.coherent=np.zeros((len(rows),4),dtype=bool)
        self.X={f:np.full((len(rows),4),np.inf) for f in GROUPS['all']}
        for i,row in enumerate(rows):
            for j,ref in enumerate(row.get('refs',[])):
                self.coherent[i,j]=self.base['E'][i] and reference_ok(ref)
                for name in self.X:
                    self.X[name][i,j]=row['geometry'][j][name]
        self.origins=[(self.target==k)&self.original for k in KNOWN]

    def spatial(self):
        # Alternative using B's complete spatial policy, and E's structural vetoes.
        for i,row in enumerate(self.rows):
            shape=row.get('shape',{})
            local=shape.get('localConsensus',{})
            gate=(not shape.get('vowelIssue') and not any(shape.get('structure',{}).values())
                  and not any(local.get(k) for k in ('broken','flattened','excessiveInk','deficientInk')))
            for j,ref in enumerate(row.get('refs',[])):
                spatial=ref['fusion']>=POLICY['selected_policy']['threshold'] and all(ref[k]<=v for k,v in LIMITS.items())
                self.coherent[i,j]=gate and reference_ok(dict(ref,passed=spatial))
        return self

    def passes(self,limits):
        # Every new constraint must pass against the SAME eligible reference.
        legal=self.coherent.copy()
        for name,value in limits.items():
            legal &= self.X[name]<=value
        return legal.any(axis=1)

    def accepted(self,name,raw):
        return raw & (self.same4 if name=='V4' else self.same)

    def summary(self,name,raw):
        ok=self.accepted(name,raw)
        delta=self.accepted('E',self.base['E']).astype(int)-ok
        return dict(original=int(ok[self.original].sum()),positive=int(ok[self.positive].sum()),
                    challenge=int(ok[self.challenge].sum()),freeChallenge=int(raw[self.challenge].sum()),
                    worstClassLoss=max(int(delta[m].sum()) for m in self.origins))


def freeze(study):
    assert {r['split'] for r in study.rows}=={'validation'}
    ok=study.positive & study.same & study.coherent.any(axis=1)
    quantiles={}
    for name,feature in study.X.items():
        best=np.min(np.where(study.coherent,feature,np.inf),axis=1)
        quantiles[name]=np.quantile(best[ok],QUANTILES,method='higher').tolist()
    base=study.summary('E',study.base['E'])
    def eligible(metrics):
        return (metrics['original']>=.95*study.original.sum() and
                metrics['positive']>=.95*study.positive.sum() and
                metrics['positive']>=base['positive']-.01*study.positive.sum() and
                metrics['worstClassLoss']<=1)
    def key(candidate):
        m=candidate['metrics']
        return m['challenge'],-m['positive'],-m['original'],len(candidate['limits'])
    grid=[]
    for method,columns in {'coherent':[],**GROUPS}.items():
        for j,q in enumerate(QUANTILES if columns else [1.]):
            limits={c:quantiles[c][j] for c in columns}
            metrics=study.summary(method,study.passes(limits))
            grid.append(dict(method=method,q=q,limits=limits,metrics=metrics,eligible=bool(eligible(metrics))))
    # For descriptive ablation, if no setting is feasible, keep the
    # least restrictive setting. Never use test rows to choose a method.
    selected={}
    for name in ['coherent',*GROUPS]:
        subset=[g for g in grid if g['method']==name]
        selected[name]=min((g for g in subset if g['eligible']),key=key,default=subset[-1])
    feasible=[g for g in selected.values() if g['eligible'] and g['metrics']['challenge']<base['challenge']]
    winner=min(feasible,key=key) if feasible else None
    return dict(baseline=base,originalN=int(study.original.sum()),positiveN=int(study.positive.sum()),
                challengeN=int(study.challenge.sum()),selected=selected,winner=winner,grid=grid)


if __name__=='__main__':
    folder=Path(sys.argv[1])
    source=(folder/'validation.json').read_bytes()
    study=Study(json.loads(source))
    result=freeze(study)
    result['spatial']=freeze(study.spatial())
    result['validationDigest']=hashlib.sha256(source).hexdigest()
    payload=json.dumps(result,indent=2,allow_nan=False)
    with (folder/'frozen-comparison.json').open('x') as f:
        f.write(payload)
    print(result['baseline'],result['winner'])
