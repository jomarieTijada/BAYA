"""Compare aggregate reports without extracting archives or loading peer model files."""
import json
import math
from pathlib import Path
import re
import zipfile
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd


def _peer_report(path):
    path = Path(path)
    limit = 4*1024**2
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as archive:
            hits = [m for m in archive.infolist() if m.filename.split('/')[-1]=='comparison_input.json']
            if len(hits)!=1 or hits[0].file_size>limit:
                raise ValueError('Expected one bounded comparison_input.json in peer ZIP')
            return json.loads(archive.read(hits[0]))
    if path.stat().st_size>limit:
        raise ValueError('Oversized comparison report')
    return json.loads(path.read_bytes())


def _comparison_summary(groups):
    if not {'V7A','V7B'} <= groups.keys():
        return 'Both V7 candidates are required for a development recommendation.', []
    a,b = groups['V7A'],groups['V7B']
    observed = []
    for family,metric,direction in [
        ('reviewed_valid' if ('validation','reviewed_valid') in a else 'provisional','top1',1),
        ('reviewed_valid','acceptance',1),('reviewed_invalid','acceptance',-1),
        ('provisional','acceptance',1),
        ('variation','acceptance',1),
        ('structural','acceptance',-1),('unrelated','acceptance',-1),
        ('synthetic_unrelated','acceptance',-1)]:
        key = ('validation',family)
        if key not in a or any(g[key][metric] is None for g in (a,b)):
            continue
        x,y = (g[key][metric] for g in (a,b))
        delta = direction*(y-x)
        label = 'rejection' if direction<0 else 'top-1' if metric=='top1' else 'acceptance'
        observed.append((delta, f"{family.replace('_',' ')} {label} (n={a[key]['n']}) "
                                f"changed by {delta*100:+.2f} percentage points."))
    effects = {np.sign(round(d,10)) for d,_ in observed}
    if -1 in effects and 1 in effects:
        text = 'Validation shows a trade-off. Neither candidate leads on all reported criteria.'
    elif 1 in effects or -1 in effects:
        name = 'V7B' if 1 in effects else 'V7A'
        text = f'{name} is the development candidate on available validation measures. Check resource costs before adoption.'
    else:
        text = 'No development preference is supported by the available validation measures.'
    return text, [line for _,line in observed]


def _comparison_plot(groups,folder):
    keys = list(next(iter(groups.values())))
    fig,axes = plt.subplots(1,2,figsize=(max(10,len(groups)*2.2),max(3,len(keys)*.43+2)),
                           layout='constrained')
    for ax,metric,title in zip(axes,('top1','acceptance'),('Top-1 accuracy (%)','Accepted (%)')):
        values = np.array([[g[key][metric] for g in groups.values()] for key in keys],dtype=float)
        ax.imshow(values,vmin=0,vmax=1,cmap='viridis',aspect='auto')
        ax.set_xticks(range(len(groups)),groups.keys(),rotation=25,ha='right')
        ax.set_yticks(range(len(keys)),[f"{s} · {k.replace('_',' ')} (n={groups[next(iter(groups))][s,k]['n']})"
                                       for s,k in keys] if ax is axes[0] else [])
        ax.set_title(title)
        for (i,j),v in np.ndenumerate(values):
            ax.text(j,i,'—' if np.isnan(v) else f'{100*v:.1f}',ha='center',va='center',
                    color='white' if v<.5 else 'black')
    fig.suptitle('Matched cohorts   ·   Lower acceptance is preferable for defects and unrelated input')
    fig.savefig(folder/'model_comparison.png',dpi=300,bbox_inches='tight')
    plt.close(fig)


def compare_runs(own,other,report_dir):
    folder = Path(report_dir)
    folder.mkdir(exist_ok=True,parents=True)
    raw = json.dumps(own,allow_nan=False,default=lambda x:x.item(),indent=2)
    own = json.loads(raw)
    runs = [own]+([_peer_report(other)] if other else [])
    match = {k:own[k] for k in ('protocol','evaluation_sha256','reference_sha256')}
    p = own['protocol']
    split = next((p[k] for k in ('split_sha256','partition_sha256','partition','split_hash','split') if k in p),None)
    if not all(isinstance(v,str) and re.fullmatch('[a-fA-F0-9]{64}',v)
               for v in (split,own['evaluation_sha256'],own['reference_sha256'])):
        raise ValueError('Missing partition, evaluation or reference SHA-256')
    models,groups,counts,extra = {},{},None,[]
    costs = ['parameters','model_bytes','peak_memory_bytes','latency_median_ms','latency_p95_ms','seconds']
    for source in runs:
        if not source['experiments'] or any(source.get(k)!=v for k,v in match.items()):
            raise ValueError('Comparison refused. Match protocol, split, references and evaluation inputs.')
        for experiment in source['experiments']:
            name = experiment['name']
            if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9 ._()+/-]{0,70}',name):
                raise ValueError('Invalid experiment name')
            for k in costs:
                x = experiment[k]
                if x is not None and (type(x) not in (float,int) or not math.isfinite(x) or x<0):
                    raise ValueError('Invalid cost measurement')
            index = {}
            for c in experiment['cohorts']:
                key,n = (c['split'],c['kind']),c['n']
                if (key in index or key[0] not in ('train','validation','diagnostic','external','independent')
                    or key[1] not in ('reviewed_valid','reviewed_invalid','provisional','structural',
                                      'variation','unrelated','synthetic_unrelated','ambiguous')
                    or type(n)!=int or n<=0 or type(c['accepted'])!=int or not 0<=c['accepted']<=n
                    or not math.isclose(c['acceptance'],c['accepted']/n,abs_tol=1e-7)
                    or any(c[x] is not None and not 0<=c[x]<=1 for x in ('top1','macro_f1'))):
                    raise ValueError('Invalid cohort metrics or duplicate stratum')
                index[key] = c
            support = {k:c['n'] for k,c in index.items()}
            if not support or counts is not None and support!=counts:
                raise ValueError('Different evaluation cohorts or denominators')
            counts = support
            if name in models:
                if name!='V6 spatial' or groups[name]!=index or any(
                        models[name][k]!=experiment[k] for k in costs[:2]):
                    raise ValueError('Duplicate candidate or conflicting V6 baseline')
                extra.append({k:experiment[k] for k in costs})
                continue
            groups[name],models[name] = index,experiment
    decision,changes = _comparison_summary(groups)
    if {'V7A','V7B'}<=models.keys() and p.get('folds'):
        paired=[]
        a,b=[{r['kind']:r for r in models[name]['cv']} for name in ('V7A','V7B')]
        if a.keys()!=b.keys():raise ValueError('Unmatched outer fold cohorts')
        for k in sorted(a):
            if k=='ambiguous':continue
            if (a[k]['folds'],a[k]['n_total'])!=(b[k]['folds'],b[k]['n_total']):
                raise ValueError('Unmatched outer fold denominators')
            for metric in (['macro_f1','acceptance'] if k in ('provisional','reviewed_valid','variation') else ['rejection']):
                key=metric+'_mean'
                delta=b[k][key]-a[k][key]
                paired.append(delta)
                changes.append(f"Outer folds, {k} {metric} changed by {100*delta:+.2f} percentage points.")
        signs=set(np.sign(paired))-{0}
        if len(signs)==1:
            lead='V7B' if 1 in signs else 'V7A'
            decision=lead+' leads on the available outer-fold development criteria. Confirm the latency and handwriting trade-offs before selection.'
        elif signs:decision='Outer-fold development results show a trade-off across criteria. No single winner.'
        else:decision='No measurable outer-fold advantage on the available development criteria.'
    if {'V7A','V7B'}<=models.keys():
        delta=models['V7B']['latency_p95_ms']-models['V7A']['latency_p95_ms'] if all(
            models[n]['latency_p95_ms'] is not None for n in ('V7A','V7B')) else None
        if delta is not None:
            changes.append(f'LiteRT host P95 changed by {delta:+.2f} ms. Benchmark both on the same target phone before selection.')
    if p.get('smoke'):
        decision = 'Smoke test only. These measurements cannot support a ranking or a model recommendation.'
    result = dict(**match,experiments=list(models.values()),repeat_v6_costs=extra,
                  recommendation=decision,validation_changes=changes)
    df = pd.DataFrame([dict(name=name,**{k:m[k] for k in costs},**c)
                       for name,m in models.items() for c in m['cohorts']])
    lines = ['# Architecture comparison','',decision,'','## Development changes from V7A to V7B','',
             *['- '+line for line in changes or ['Unavailable.']],'',
             'Provisional labels are prompts. Synthetic defects only measure controlled alterations. '
             'Diagnostic cohorts never select a candidate. Differences are descriptive.']
    if not all(('independent',k) in counts for k in ('reviewed_valid','reviewed_invalid')):
        lines += ['', 'Independent reviewed evidence is incomplete. Any preference applies to development only.']
    if 'V6 spatial' not in models:
        lines += ['', 'No measured V6 spatial baseline was supplied.']
    lines += ['', '## Resource measurements','',
              '| Model | Parameters | Model MiB | Peak MiB | Median ms | P95 ms | Training s |',
              '|---|---:|---:|---:|---:|---:|---:|']
    for name,m in models.items():
        cells = ['—' if m[k] is None else f"{m[k]/(2**20 if k.endswith('_bytes') else 1):,.2f}" for k in costs]
        lines.append('| '+' | '.join([name]+cells)+' |')
    lines += ['', 'Only compare timings and memory on equivalent hardware and runtimes. '
              'Repeated V6 costs are retained separately in the JSON. Dashes indicate unavailable measurements.']
    (folder/'comparison_input.json').write_text(raw,encoding='utf8')
    (folder/'model_comparison.json').write_text(json.dumps(result,indent=2,allow_nan=False),encoding='utf8')
    (folder/'architecture_comparison.md').write_text('\n'.join(lines)+'\n',encoding='utf8')
    df.to_csv(folder/'model_comparison.csv',index=False)
    _comparison_plot(groups,folder)
    print(decision)
    return result
