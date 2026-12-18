"""Offline comparison on identical canvases. No training, model edits or learner data export."""
import itertools
import json
import statistics
import sys
from pathlib import Path

old, new = [json.loads(Path(path).read_text())['rows'] for path in sys.argv[1:3]]
policy = json.loads(Path('apps/mobile/public/assets/models/baybayin/v5-hybrid/similarity_policy.json').read_text())
limits = policy['selected_policy']['spatial_limits']
keys = ('target', 'sample', 'variant')
assert [[r[k] for k in keys] for r in old] == [[r[k] for k in keys] for r in new]
assert len(new) >= 532


def accept(r, threshold=.74, weight=.5, spatial=None, votes=4, floor=.8):
    refs = r.get('templates', [])
    if not refs or r['probability'] < floor:
        return False
    if votes and (r.get('vowelIssue') or any(
        sum(t[key] for t in refs) >= votes for key in ('extraBranch', 'missingBranch', 'extraComponent')
    )):
        return False
    for t in refs:
        if weight*t['snn'] + (1-weight)*(t['foregroundSSIM']+1)/2 < threshold:
            continue
        if spatial and any(t[k] > limits[k]*scale for k, scale in zip(
            ('extra_fraction','missing_fraction','extra_span','missing_span'), spatial
        )):
            continue
        return True
    return False


assert all(accept(r) == r['accepted'] for r in new)
configs = {
    'V4': (old, lambda r:r['accepted']),
    'A': (new, lambda r:accept(r, votes=0)),
    'B': (new, lambda r:accept(r, threshold=.72, spatial=(1,)*4, votes=0)),
    'D': (new, lambda r:r['accepted']),
}
groups = {}
for i, r in enumerate(new):
    s, v = r['sample'], r['variant']
    if v == 'phone':
        continue
    if s in ('check', 'explore'):
        groups.setdefault(s+'/'+v, []).append(i)
    else:
        groups.setdefault('historical/'+v, []).append(i)
        if v != 'original':
            groups.setdefault('historical/edits', []).append(i)


def stats(values):
    if not values:
        return None
    return [round(x,5) for x in (min(values), statistics.median(values), max(values))]


def distribution(rows):
    refs = [max(r['templates'],key=lambda t:t['fusion']) for r in rows if r.get('templates')]
    return dict(count=len(rows),noClass=sum(r['label']=='no_class' for r in rows),
                ocr=stats([r['probability'] for r in rows]),matchedTarget=len(refs),
                **{k:stats([t[k] for t in refs]) for k in ['snn','foregroundSSIM','fusion',*limits]})


result = {'counts':{}, 'v5MinMedianMax':{}, 'phone':[], 'spatialLimits':limits}
for name, ids in groups.items():
    result['counts'][name] = {'n':len(ids),**{k:sum(fn(rows[i]) for i in ids) for k,(rows,fn) in configs.items()}}
    result['v5MinMedianMax'][name] = distribution([new[i] for i in ids])
for i, r in enumerate(new):
    if r['variant'] == 'phone':
        t = max(r['templates'],key=lambda t:t['fusion'])
        result['phone'].append(dict(case=r['sample'],recorded=r['recorded'],replay=r['probability'],
            decisions={k:fn(rows[i]) for k,(rows,fn) in configs.items()},
            postOcrResearchOnly=bool(r.get('rejection')),best=t,structure=r.get('shape',{}).get('structure'),
            issue=r.get('vowelIssue') or r.get('rejection'),components=r['components'],
            referenceComponents=[c[0] for c in r['referenceComponents']]))
# Freeze candidates using only the explore session. Require both positive groups
# to reach 95%, then minimize the worst negative subtype. No check-set tuning.
def counts(split, params):
    return [sum(accept(new[i],*params) for i in groups[split+'/'+v])
            for v in ('original','variation','crossing','detached')]


grid = itertools.product((.70,.72,.74,.76,.78,.80),(.4,.45,.5,.55,.6),
                         [None]+[(e,m,s,s) for e,m,s in itertools.product((.8,1,1.2), repeat=3)], (0,3,4))
trials = [(p,counts('explore',p)) for p in grid]
eligible = [(p,c) for p,c in trials if min(c[:2]) >= 60]
def rank(item):
    (threshold,w,spatial,votes),c=item
    return max(c[2:]),sum(c[2:]),-sum(c[:2]),bool(spatial),abs(w-.5),abs(threshold-.74),-votes


result['grid']={'tested':len(trials),'positiveEligible':len(eligible),
                'meetBothBySubtype':sum(max(c[2:])<=3 for p,c in eligible)}
for name, condition in [('numeric',lambda p:not p[3]),('structural',lambda p:p[3])]:
    p,c=min((item for item in eligible if condition(item[0])),key=rank)
    result['grid'][name]=dict(settings=p,explore=c,check=counts('check',p))
result['v5MedianMs'] = statistics.median(r['ms'] for r in new)
result['beforeFloor'] = {profile:sum(accept(new[i],**opts, votes=0,floor=0) for i in groups['historical/edits'])
                         for profile,opts in [('A',{}),('B',dict(threshold=.72,spatial=(1,)*4))]}
print(json.dumps(result,indent=2))
