"""Calibrate only on historical validation sessions, independent of probes and test scores."""
import json, sys, hashlib
from pathlib import Path
import numpy as np
from study import Study, QUANTILES

SETS={'distance':['extra','missing'], 'neighborhood':['localExtra','localMissing'],
      'skeleton':['endpoints','forks','loops']}
SETS['combined']=sum(SETS.values(),[])


def replace_geometry(study,rows):
    for i,(row,light) in enumerate(zip(study.rows,rows,strict=True)):
        assert row['source']==light['source'] and row['target']==light['target']
        assert len(light['geometry'])==len(row.get('refs',[]))
        for j,geometry in enumerate(light['geometry']):
            for metric,value in geometry.items():
                study.X[metric][i,j]=value


def calibration(folder):
    source=(folder/'validation.json').read_bytes()
    study=Study(json.loads(source)).spatial()
    assert all(r['split']=='validation' for r in study.rows)
    replace_geometry(study,json.loads((folder/'validation-light.json').read_bytes()))
    eligible=study.positive & study.same & study.coherent.any(axis=1)
    thresholds={}
    for key in SETS['combined']:
        values=np.where(study.coherent,study.X[key],np.inf).min(axis=1)
        thresholds[key]=np.quantile(values[eligible],QUANTILES,method='higher').tolist()
    base=study.summary('E',study.base['E'])
    grid=[]
    for method,keys in SETS.items():
        for j,q in enumerate(QUANTILES):
            limits={k:thresholds[k][j] for k in keys}
            result=study.summary(method,study.passes(limits))
            feasible=bool(result['original']>=.95*study.original.sum() and
                          result['positive']>=.95*study.positive.sum() and
                          result['positive']>=base['positive']-.01*study.positive.sum() and
                          result['worstClassLoss']<=1 and result['challenge']<base['challenge'])
            grid.append(dict(method=method,q=q,limits=limits,metrics=result,eligible=feasible))
    selected=min((g for g in grid if g['eligible']),default=None,
                 key=lambda c:(c['metrics']['challenge'],-c['metrics']['positive'],len(c['limits'])))
    return dict(validationDigest=hashlib.sha256(source).hexdigest(),selected=selected,grid=grid)


if __name__=='__main__':
    folder=Path(sys.argv[1])
    result=calibration(folder)
    with (folder/'portable-frozen.json').open('x') as f:
        json.dump(result,f,indent=2)
    print(result['selected'])
