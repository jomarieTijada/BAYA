"""Aggregate common replays. Never publish source paths, strokes or individual predictions."""
from collections import Counter
from pathlib import Path
import json
import statistics
import sys

root = Path(sys.argv[1])
registry = json.loads(Path('apps/mobile/model-bundles/registry.json').read_bytes())['models']
labels = json.loads(Path('apps/mobile/public/assets/models/baybayin/v6-final/labels.json').read_bytes())['classes']
variations = {'pose','gentle','thin','bold','reverse','retrace','small-offset','spacing','angular'}
unknowns = {'scribble','unrelated'}
ambiguous = {'touch-gap'}


def rate(rows, predicate=lambda r:r['accepted']):
    return round(sum(bool(predicate(r)) for r in rows)/len(rows),6) if rows else None


def counts(rows):
    return dict(n=len(rows),accepted=sum(r['accepted'] for r in rows),rate=rate(rows))


def classification(rows, keys):
    classes = {}
    for k in keys:
        support = sum(r['target']==k for r in rows)
        tp = sum(r['target']==k==r['predicted'] for r in rows)
        predicted = sum(r['predicted']==k for r in rows)
        classes[k] = dict(n=support,precision=tp/max(1,predicted),recall=tp/max(1,support),
                          f1=2*tp/max(1,support+predicted))
    macro = {key:round(statistics.mean(s[key] for s in classes.values()),6) for key in ('precision','recall','f1')}
    return dict(n=len(rows),accuracy=rate(rows,lambda r:r['target']==r['predicted']),macro=macro),classes


def summarize(name):
    data=json.loads((root/(name+'.json')).read_bytes())
    rows=data['rows']
    original=[r for r in rows if r['variant']=='original']
    assert len(original)==590 and {r['target'] for r in original}==set(labels[:-1])
    variants=[r for r in rows if r['variant'] in variations]
    unknown=[r for r in rows if r['variant'] in unknowns]
    defects=[r for r in rows if r['variant'] not in variations|unknowns|ambiguous|{'original'}]
    known,by_class=classification(original,labels[:-1])
    combined,all_scores=classification(original+unknown,labels)
    matched=[r for r in defects if r['predicted']==r['target']]
    high=[r for r in matched if r['confidence']>=.8]
    for k,summary in by_class.items():
        for key,samples in [('originals',original),('variants',variants),('defects',defects)]:
            summary[key]=counts([r for r in samples if r['target']==k])
    words={}
    for mode in ('guided','freehand'):
        w=[r for r in data['words'] if r['mode']==mode]
        words[mode]=dict(n=len(w),statuses=dict(Counter(r['status'] for r in w)),
                         accuracy=rate(w,lambda r:r['status']=='correct'),
                         WER=rate(w,lambda r:r['status']!='correct'),
                         CER=round(sum(r['errors'] for r in w)/sum(r['length'] for r in w),6))
    subtypes={}
    for v in sorted({r['variant'] for r in rows}):
        samples=[r for r in rows if r['variant']==v]
        subtypes[v]={**counts(samples),'outcomes':dict(Counter(r['reason'] for r in samples))}
    times=sorted(r['ms'] for r in rows)
    model=registry[name if name!='legacy-capture' else 'v6-final']
    folder=Path('apps/mobile')/model['directory']
    sizes=[(folder/k).stat().st_size for k in json.loads((Path('apps/mobile/model-bundles')/model['integrity']).read_bytes()) if k!='word_lexicon_provisional.json']
    return dict(model=data['bundle'],sampleHash=data['sha256'],cases=len(rows),
                modelBytes=(folder/model['model']).stat().st_size,bundleBytes=sum(sizes),
                knownOCR=known,withUnknownOCR=combined,noClass=all_scores['no_class'] if name!='v4' else None,
                originals=counts(original),falseRejection=rate(original,lambda r:not r['accepted']),
                variations=counts(variants),structural=counts(defects),invalid=counts(defects+unknown),
                structuralOCRMatch=counts(matched),structuralConfidentMatch=counts(high),
                confidentDefectOutcomes=dict(Counter(r['reason'] for r in high)),
                validityHeadPass={key:rate(samples,lambda r:r['validity']>=.85) for key,samples in
                  [('original',original),('structural',defects),('unknown',unknown)]} if 'validity' in rows[0] else None,
                desktop=dict(backend=data['device']['backend'],endToEndMedianMs=round(statistics.median(times),2),
                             p95Ms=round(times[int(len(times)*.95)],2)),
                compositeWords=words,subtypes=subtypes,byClass=by_class)


results={name:summarize(name) for name in ['v4','v5-hybrid','v6-final']}
assert len({r['sampleHash'] for r in results.values()})==1
if (root/'legacy-capture.json').exists():
    baseline=summarize('legacy-capture')
    assert baseline['sampleHash']==results['v6-final']['sampleHash']
    results['v6LegacyCapture']={k:baseline[k] for k in ('model','originals','variations','structural','knownOCR','compositeWords')}
for name,r in results.items():
    print(name,r['knownOCR'],r['originals'],r['structural'],r.get('invalid'),r.get('noClass'),r['compositeWords'])
validation=root/'validation/v6-final.json'
if validation.is_file():
    rows=json.loads(validation.read_bytes())['rows']
    assert len(rows)==236
    # All candidate thresholds are stricter than the baseline. This cannot make a rejected sample pass.
    results['validationOnly']={str(t):{k:counts([{**r,'accepted':r['accepted'] and r['validity']>=t}
        for r in rows if r['variant']==k]) for k in ('original','extra','break','cross')}
        for t in (.85,.9,.95,.97,.99,.995,.999,.9999)}
Path(sys.argv[2]).write_text(json.dumps(results,indent=2)+'\n',newline='')
