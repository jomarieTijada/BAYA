"""Compare D with the experimental local profile on identical browser replays.
Inputs are reports from validation-audit.mjs, never screenshots or raw strokes.
"""
from collections import defaultdict
import json
from pathlib import Path
import sys

def load(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))

v4, d, local = map(load, sys.argv[1:4])
assert [r['profile'] for r in (v4,d,local)] == ['v4','ocr_snn_ssim_structure','ocr_snn_ssim_local']
policy = load('apps/mobile/public/assets/models/baybayin/v5-hybrid/similarity_policy.json')
limits = policy['selected_policy']['spatial_limits']
if len(sys.argv) == 7:
    for report, path in zip((v4, d, local), sys.argv[4:], strict=True):
        extra = load(path)
        assert extra['bundle'] == report['bundle'] and extra['profile'] == report['profile']
        assert not any(row['sample'] == 'eval' for row in report['rows'])
        report['rows'].extend(row for row in extra['rows'] if row['sample'] == 'eval')
else:
    assert len(sys.argv) == 4

groups = defaultdict(list)
examples = []
sweep = defaultdict(lambda: defaultdict(int))

def count(group):
    return dict(n=len(group), **{k:sum(item[k] for item in group) for k in ('V4','A','B','D','local','noClass')})

for old,base,candidate in zip(v4['rows'],d['rows'],local['rows'],strict=True):
    for key in ('sample','target','variant'):
        assert old[key] == base[key] == candidate[key]
    assert base['label'] == candidate['label'] and abs(base['probability']-candidate['probability']) < .0002
    refs=base.get('templates',[])
    eligible=base['label']==base['target'] and base['probability']>=.8
    a=eligible and any(t['fusion']>=policy['validation_metrics']['ocr_snn_ssim']['threshold'] for t in refs)
    b=eligible and any(t['fusion']>=policy['selected_policy']['threshold'] and all(t[k]<=limit for k,limit in limits.items()) for t in refs)
    decisions=dict(V4=old['accepted'],A=a,B=b,D=base['accepted'],local=candidate['accepted'],noClass=base['label']=='no_class')
    session, variant=base['sample'],base['variant']
    if variant=='phone':
        shape=base.get('shape',{})
        examples.append(dict(case=session,source=base.get('source','unverified'),target=base['target'],
            decisions=decisions,ocr=base['probability'],references=candidate.get('templates',[]),
            prediction=base['label'],parts=candidate.get('parts'),ends=candidate.get('ends'),
            branches=candidate.get('branches'),junctions=candidate.get('junctions'),best=shape,
            residualPixels=candidate.get('residualPixels'),local=candidate.get('shape',{}).get('localConsensus'),
            localDecision=candidate.get('rejection') or candidate.get('shape',{}).get('reason')))
        continue
    if isinstance(session,int):
        groups['historical/'+variant].append(decisions)
        if variant!='original': groups['historical/edits'].append(decisions)
        continue
    groups[session+'/'+variant].append(decisions)
    if variant in ('original','variation','touch-gap','curve-original'):
        groups[session+'/positive'].append(decisions)
    else:
        groups[session+'/negative'].append(decisions)
    if base['accepted'] and session != 'eval':
        losses=[t['local']['depthLoss'] for t in candidate['templates']]
        for tolerance in (3.5,7,10.5):
            for votes in (3,4):
                if sum(x>tolerance for x in losses)>=votes:
                    sweep[f'{session}/depth-{tolerance}-{votes}'][variant]+=1
                    if min(losses)>0:
                        sweep[f'{session}/below-all-{tolerance}-{votes}'][variant]+=1
        for metric in ('fraction','span'):
            if any(all(t[k]>limit for t in refs) for k,limit in limits.items() if metric in k):
                sweep[session+'/'+metric][variant]+=1
        if candidate['shape']['localConsensus']['broken']:
            sweep[session+'/broken'][variant]+=1

# These describe controlled stress edits. Keep them separate from reviewed handwriting.
rates = {}
for session in ('explore', 'check', 'eval'):
    positives = groups.get(session+'/positive')
    negatives = groups.get(session+'/negative')
    if not positives or not negatives:
        continue
    assert len({row['target'] for row in d['rows'] if row['sample']==session and row['variant']=='original'}) == 63
    rates[session] = {}
    for profile in ('V4','A','B','D','local'):
        fa = sum(row[profile] for row in negatives)
        fr = sum(not row[profile] for row in positives)
        rates[session][profile] = dict(falseAccepts=fa, negativeN=len(negatives), far=fa/len(negatives),
                                       falseRejects=fr, positiveN=len(positives), frr=fr/len(positives))

print(json.dumps(dict(proxyErrors=rates, bundle=local['bundle'],profiles={'V4':v4['bundle'],'D':d['bundle'],'local':local['bundle']},
    notes=['A and B recomputed from D template metrics', 'Development TRAIN stress proxies, no independent labels',
           'explore and check informed selection, eval was replayed after freezing', 'Counts are acceptances except noClass, which counts predictions'],
    accepted={k:count(g) for k,g in sorted(groups.items())},
    additionalVetoesOnDPasses=sweep,examples=examples),indent=2))

