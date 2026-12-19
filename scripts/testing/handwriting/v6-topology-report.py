"""Paired V6 report. Keep strokes, device identifiers and predictions private."""
from collections import Counter
from pathlib import Path
import hashlib
import json
import statistics
import sys

root = Path(sys.argv[1])
baseline = json.loads((root/'v6-final.json').read_bytes())
trial = json.loads((root/'v6-final-topology.json').read_bytes())
raw = (root/'common.jsonl').read_bytes()
assert hashlib.sha256(raw).hexdigest() == baseline['sha256'] == trial['sha256']
assert baseline['bundle'] == 'v6-final-58ba715c3a263403'
assert trial['bundle'] == 'v6-final-306fae950ecb018e'
assert baseline['device'] == trial['device']
labels = json.loads(Path('apps/mobile/ml/bayaQuizHistory.json').read_bytes())['v6']
augmented = set('pose gentle thin bold reverse retrace small-offset spacing angular'.split())
pairs = list(zip(baseline['rows'], trial['rows'], strict=True))
for (a,b),line in zip(pairs, raw.splitlines(), strict=True):
    source = json.loads(line)
    for key in ['target','variant']:
        assert a[key] == b[key] == source[key]
    assert not b['accepted'] or a['accepted'], 'A veto cannot rescue a rejected case'
    eligible = b.get('topology',[]) if b['target'] in ('no_class',b.get('predicted')) else []
    assert bool(eligible)==a['accepted'], 'Earlier gates disagree'
    assert any(not e['failures'] for e in eligible)==b['accepted']

def stats(rows):
    n = len(rows)
    def count(i):
        correct = sum(row[i]['accepted'] for row in rows)
        return {'accepted':correct,'rate':round(correct/n,6) if n else None}
    return {'n':n,'baseline':count(0),'trial':count(1)}

def timing(data):
    times = sorted(row['ms'] for row in data['rows'])
    original = [r for r in data['rows'] if r['variant']=='original']
    matched = [r for r in original if r['predicted']==r['target']]
    confident = [r for r in matched if r['confidence']>=.8]
    return dict(bundle=data['bundle'],medianMs=round(statistics.median(times),2),
                p95Ms=round(times[int(.95*len(times))],2),
                originalMatches=len(matched), originalConfidentMatches=len(confident),
                originalValidityPasses=sum(r['validity']>=.85 for r in confident),
                originalOutcomes=dict(Counter(r['reason'] for r in original)),
                wordOutcomes={mode:dict(Counter(w['status'] for w in data['words'] if w['mode']==mode))
                              for mode in ['guided','freehand']})

def subset(rows, variants):
    return [pair for pair in rows if pair[0]['variant'] in variants]

variants = {a['variant'] for a,b in pairs}
invalid = variants - augmented - {'original','touch-gap'}
originals = subset(pairs, {'original'})
defects = subset(pairs,invalid-{'scribble','unrelated'})
assert len(labels)==59 and Counter(a['target'] for a,b in originals)==Counter({k:10 for k in labels})
groups = dict(originals=stats(originals), variations=stats(subset(pairs,augmented)),
              combinedValid=stats(subset(pairs,augmented|{'original'})),
              structural=stats(defects),
              matchedStructural=stats([pair for pair in defects if pair[0]['target']==pair[0].get('predicted')]),
              insufficient=stats([pair for pair in pairs if pair[0]['reason']=='insufficient-input']),
              invalid=stats(subset(pairs,invalid)), ambiguous=stats(subset(pairs,{'touch-gap'})))
by_class = {}
for label in labels:
    rows = [pair for pair in pairs if pair[0]['target']==label]
    by_class[label] = {group:stats(subset(rows,kinds)) for group,kinds in
        [('originals',{'original'}),('variations',augmented),('defects',invalid)]}

report = dict(sampleHash=trial['sha256'], samples=len(pairs), backend=trial['device']['backend'],
              android='Android' in trial['device']['userAgent'], baseline=timing(baseline), trial=timing(trial),
              groups=groups,
              below95={method:[k for k,r in by_class.items() if r['originals'][method]['rate']<.95]
                       for method in ('baseline','trial')},
              subtypes={k:stats(subset(pairs,{k})) for k in sorted(variants)}, byClass=by_class)
Path(sys.argv[2]).write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
print(groups, report['below95'])
