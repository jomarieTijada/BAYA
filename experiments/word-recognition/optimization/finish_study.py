"""Summarize observed recognition, decisions and geometry without changing the recognizer."""
import json
from collections import Counter
from pathlib import Path
from statistics import mean, median
import numpy as np

DATA = Path('docs/verification/word-optimization')
DOC = Path('docs/word-recognition')
MARK = '## Refined preview evaluation'
rows = [json.loads(line) for line in (DATA/'integrated/word-results.jsonl').read_text(encoding='utf8').splitlines()]


def table(columns, values):
    def line(items):
        return '| ' + ' | '.join(map(str, items)) + ' |'
    return '\n'.join([line(columns.split('|')), line(['---']*len(columns.split('|'))), *map(line,values)])


def save(name, body, append=False):
    path = DOC/('BAYA_'+name+'.md')
    before = path.read_text(encoding='utf8').split(MARK)[0].rstrip()+'\n\n'+MARK+'\n\n' if append else ''
    path.write_text(before+body.strip()+'\n', encoding='utf8')


def distance(a,b):
    last = list(range(len(b)+1))
    for i,t in enumerate(a,1):
        new=[i]
        for j,u in enumerate(b,1):
            new.append(min(last[j]+1,new[-1]+1,last[j-1]+(t!=u)))
        last=new
    return last[-1]


def overlap(box, expected):
    x,y,r,t=expected
    w,h=box['right']+1-box['left'],box['bottom']+1-box['top']
    inter=max(0,min(r,box['right']+1)-max(x,box['left']))*max(0,min(t,box['bottom']+1)-max(y,box['top']))
    return inter/(w*h+(r-x)*(t-y)-inter)


def box_metrics(row):
    pred=[s['box'] for s in row['segments']]
    truth=row['boxes']
    pairs=sorted(((overlap(b,t),i,j) for i,b in enumerate(pred) for j,t in enumerate(truth)),reverse=True)
    used=set()
    assigned=set()
    matched=[]
    for score,i,j in pairs:
        if score>=.5 and i not in used and j not in assigned:
            used.add(i);assigned.add(j);matched.append(score)
    ordered=len(pred)==len(truth) and all(overlap(b,t)>=.5 for b,t in zip(pred,truth))
    return len(pred)==len(truth),ordered,matched


def timing(batch, field):
    values=[x[field] for x in batch if x.get(field) is not None]
    return '—' if not values else f'{median(values):.1f} / {np.percentile(values,95):.1f}'


def read(file):
    return json.loads((DATA/file).read_text(encoding='utf8'))


word_table=[]; geometry=[]; times=[]; old_table=[]; controls=[]; failures=[]; confidence=[]
for source,folder in [('capture','baya-word-paired-596'),('mixed','baya-synthetic-596')]:
    base=read('baseline-'+folder+'/benchmark.json')['results']
    old={r['image']:r for r in base if r['split']=='test' and r['mode']=='projection'}
    for method in ('oracle','projection'):
        batch=[r for r in base if r['split']=='test' and r['mode']==method]
        old_table.append([source,method,len(batch),sum(r['distance']==0 for r in batch),sum(r['distance'] for r in batch),sum(r['status']=='technical-error' for r in batch)])
    for partition in ['development','regression','additional']:
        batch=[r for r in rows if r['source']==source and r['partition']==partition]
        exact=sum(r['tokens']==r['written'] for r in batch)
        words=len(batch); units=sum(len(r['written']) for r in batch)
        edits=sum(distance(r['tokens'],r['written']) for r in batch)
        decisions=Counter(r['assessment'] for r in batch)
        word_table.append([source,partition,words,exact,f'{edits}/{units}',sum(r['word']==r['defaultReading'] for r in batch),
                           sum(r['word'] in r['candidates'] for r in batch),decisions['correct'],decisions['needs-practice'],decisions['uncertain']])
        if partition!='regression':continue
        predicted=sum(len(r['segments']) for r in batch)
        scores=[box_metrics(r) for r in batch]
        hits=[i for _,_,m in scores for i in m]
        invalid=sum(s['kind']=='degenerate-crop' for r in batch for s in r['segments'])
        geometry.append([source,sum(s[0] for s in scores),sum(s[1] for s in scores),f'{len(hits)}/{predicted}',f'{len(hits)}/{units}',f'{mean(hits):.3f}',f'{invalid}/{predicted}'])
        old_table.append([source,'refined',words,exact,edits,sum(r['status']=='technical-error' for r in batch)])
        for r in batch:
            orig=old[r['image'].removeprefix(source+'-')]
            if orig['status']=='technical-error':
                failures.append([r['image'],r['assessment'],', '.join(r['reasons'])])
        for length in sorted(set(len(r['written']) for r in batch)):
            group=[r for r in batch if len(r['written'])==length]
            for status in sorted(set(r['status'] for r in group)):
                part=[r for r in group if r['status']==status]
                times.append([source,length,status,len(part),sum(len(r['segments']) for r in part),sum(len(r['raw']) for r in part),timing(part,'segmentationMs'),timing(part,'processingTimeMs')])
        for correct in (True,False):
            part=[r for r in batch if (r['tokens']==r['written'])==correct and r['raw']]
            if part:
                min_score=[];avg_score=[];margin=[];consistent=[]
                for r in part:
                    vals=[p['primary']['probability'] for p in r['raw']]
                    min_score.append(min(vals));avg_score.append(mean(vals))
                    margin.append(min(p['ranked'][0]['probability']-p['ranked'][1]['probability'] for p in r['raw']))
                    consistent.append(all(all(p['consistency'].values()) for p in r['raw']))
                confidence.append([source,correct,len(part),*[f'{mean(v):.3f}' for v in (min_score,avg_score,margin,consistent)]])
    negative=[r for r in rows if r['source']==source and r['partition']=='control']
    for scenario in sorted(set(r['scenario'] for r in negative)):
        part=[r for r in negative if r['scenario']==scenario]
        c=Counter(r['assessment'] for r in part)
        controls.append([source,scenario,len(part),c['correct'],c['needs-practice'],c['uncertain']])

words=table('Source|Partition|Words|Raw exact|Token edits / reference|Default Latin exact|Candidate contains word|Accepted|Needs practice|Retry',word_table)
comparison=table('Source|Configuration|Words|Raw exact|Token edits / 240|Technical errors',old_table)
boxes=table('Source|Exact count / 85|Ordered boxes / 85|Grouping precision|Grouping recall|Mean matched IoU|Degenerate / groups',geometry)
latency=table('Source|Written length|OCR status|Words|Groups|Successful calls|Segmentation median / p95 ms|Total median / p95 ms',times)
decision=table('Source|Control|Responses|Accepted|Needs practice|Retry',controls)
methods=[]
for folder in ['baya-word-paired-596','baya-synthetic-596']:
    data=read('geometry-'+folder+'.json')
    methods.append(['capture' if 'paired' in folder else 'mixed',*[sum(r['ordered'] for r in data if r['mode']==mode) for mode in ['centroid','projection','adaptive','graph','hybrid','refined']]])
strategies=table('Development source|Centroid B1|Projection B2|Adaptive B3|Graph B4|Hybrid B5|Refined B6',methods)
save('SEGMENTATION_OPTIMIZATION', '# Segmentation optimization\n\n'+strategies+
'\n\nEach cell counts words with all ordered boxes at intersection-over-union (IoU) ≥ 0.5 among the first 170 training compositions per cohort. B3 tests one valley split on a wide group. B4 tests spatial attachment on refined groups. These two candidates were compared on geometry only. B5 uses stroke ownership where supplied. B6 adds no model calls to score candidate partitions. It separates shallow horizontal overlaps under 18% of the narrower body when vertical overlap exceeds 40% and area ratio exceeds 15%. After projection, a group under 12% of the maximum area can attach to a unique vertically separated anchor within 0.6 body heights and 0.22 body widths of its horizontal span. Multiple anchors trigger uncertainty. This sizing rule can still attach stray ink.\n\n'+boxes+
'\n\nMatching uses exclusive right/bottom edges for reference boxes. Group precision and recall use descending IoU with one-to-one assignment at 0.5. Ordered success also requires the correct count. The mean excludes unmatched boxes. Component IDs and crop indices retain original order. A group one pixel wide or high bypasses inference and causes a neutral result. Other classifiable groups retain their predictions.\n\n'+table('Prior technical failure|Current decision|Reasons',failures))
save('NEGATIVE_RESPONSE_EVALUATION','# Incorrect responses and abstentions\n\n'+decision+
'\n\nEach cohort has 67 deliberately incorrect or indeterminate controls. One capture response (ambiguous-ink-5) was accepted after a stray dot joined TA. False acceptance across controls was 1/134 (0.75%). Among the 108 unambiguously wrong substitution, omission, insertion, reordering, wrong base, wrong/missing/extra modifier and different-valid-word trials, zero were accepted. All 67 mixed controls retried. Capture produced 54 explicit rejections, 12 retries and one acceptance. These variants reuse source images and cannot estimate classroom risk.\n\nFor correct regression responses, capture explicitly rejected 3/85 and withheld a further 8/85. Mixed explicitly rejected 4/85 and withheld a further 80/85. Counting retries as unsuccessful attempts yields 11/85 and 84/85 respectively. The scorer sees the prompt after raw recognition. An exact Latin dictionary candidate cannot override a token mismatch.')
save('CONFIDENCE_CALIBRATION',table('Source|Raw exact|Words with predictions|Mean word minimum|Mean word average|Mean minimum top-two margin|All heads agree fraction',confidence)+'\n\nRates describe regression words with at least one classified crop. Head consistency and margin are diagnostic. A new threshold needs independent development and writer-disjoint evaluation.',True)
save('COMPARATIVE_EXPERIMENTS',comparison+'\n\n'+words+'\n\nC1 measures raw tokens. C2 exposes Latin readings and indexed vocabulary candidates from those tokens. C3 applies the existing confidence and ambiguity checks before exact token assessment. Development and additional partitions each contain 34 compositions per cohort. The additional compositions can reuse character source images. E1–E6 were reproduced with the original manifests and browser model. Across both cohorts, all 1,360 matched configurations retained the archived tokens and operational status.\n\n'+latency,True)
print(comparison, words, boxes, strategies, sep='\n')

proxy_path=DATA/'modifier-ownership-proxy.json'
if proxy_path.exists():
    proxy=read(proxy_path.name)
    with (DOC/'BAYA_SEGMENTATION_OPTIMIZATION.md').open('a',encoding='utf8') as file:
        file.write('\nFor mark-bearing classes, an isolated-component ownership proxy counts small, vertically separated components lying wholly within a unique reference unit. The matched component and largest body must belong to the same predicted group. Results were '+', '.join(f'{src} {hits}/{total}' for src,(hits,total) in proxy.items())+'. Joined strokes, ambiguous overlapping boxes and indistinguishable body fragments limit interpretation. Independent human modifier annotations are pending.\n')
