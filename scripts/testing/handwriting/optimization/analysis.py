"""Rebuild aggregate tables from the versioned private Chrome outputs, run from repository root."""
from collections import Counter, defaultdict
from pathlib import Path
from hashlib import sha256
import json
import numpy as np
import pandas as pd
from sklearn.metrics import confusion_matrix, precision_recall_fscore_support, f1_score
from sklearn.metrics.pairwise import euclidean_distances

OUT = Path('docs/verification/handwriting-optimization')
TMP = Path('tmp/baya-opt')
ARCH = Path('tmp/recognition-audit-20261227')
MODEL = Path('apps/mobile/public/assets/models/baybayin/v6-final')
read = lambda path: json.loads(path.read_bytes())
LABELS = read(MODEL/'labels.json')
MAPPING = LABELS['base_modifier_mapping']
CLASSES = LABELS['classes']
BASE = read(OUT/'baseline.json')
SPLITS = ['frozen', 'replay', 'external']
UNKNOWN = {'scribble','unrelated'}
DEFECTS = set(('bridge break cross extra loop truncate flatten bend omit multiple '
               'duplicate misplaced wrong-mark missing-above missing-below missing-virama').split())
sha = lambda data: sha256(data).hexdigest()


def family(t):
    if t == 'no_class':
        return 'unknown'
    return dict(none='base', above='upper', below='lower', not_applicable='vowel', virama='virama')[MAPPING[t][1]]


def changes(before, after):
    pairs = Counter(zip(before, after, strict=True))
    return pairs[False, True], pairs[True, False]


def risk(admitted, n, matched):
    if not 0 <= admitted <= matched <= n:
        raise ValueError('Inconsistent structural control counts')
    return dict(defect_rate=admitted/n if n else None,
                conditional_rate=admitted/matched if matched else None)


def gates(r):
    early = r.get('predicted') not in (None,'no_class') and r['confidence'] >= .8 and (
        r['target']=='no_class' or r['predicted']==r['target'])
    valid = early and r['validity'] >= .85
    refs = r.get('refs') or []
    snn = any(x['snn'] >= .90 for x in refs)
    ssim = any((1+x['foregroundSSIM'])/2 >= .60 for x in refs)
    fused = any(x['fusion'] >= .76 for x in refs)
    spatial = lambda n: any(x['fusion'] >= .76 and x['passed'] for x in refs[:n])
    return dict(ocr=early, validity=valid, snn=early and snn, ssim=early and ssim,
                fusion=early and fused, valid_snn=valid and snn, valid_ssim=valid and ssim,
                valid_fusion=valid and fused, spatial_1=valid and spatial(1), spatial_2=valid and spatial(2),
                spatial=valid and spatial(4), topology=valid and r['accepted'] and not r['shape'].get('alignment'),
                active=r['accepted'])


def checked(r):
    if r['accepted'] and not (gates(r)['validity'] and r.get('shape',{}).get('passed')):
        raise ValueError('Invalid acceptance')
    if 'predicted' in r:
        if not (0 <= r['confidence'] <= 1 and 0 <= r['validity'] <= 1 and r['top3'][0]==r['predicted']):
            raise ValueError('Invalid model output')
    elif r['reason'] != 'insufficient-input':
        raise ValueError('Missing inference')
    return r


def load(split, mode, run='desktop'):
    path = TMP/run/(split+'-'+mode)
    header = read(path.with_suffix('.json'))
    assert header['bundle']==(BASE['active']['cacheKey'] if run=='desktop' else 'v6-final-79866da20551fa0d')
    assert header['model']==BASE['active']['modelIntegrity'] and header['reference']==BASE['bank']
    rows = [checked(json.loads(x)) for x in path.with_suffix('.jsonl').read_bytes().splitlines()]
    assert len({(r['id'],r['variant']) for r in rows})==len(rows)
    assert set(CLASSES[:-1])=={r['target'] for r in rows if r['target']!='no_class'}
    return header, rows


def sessions(split):
    # Join normalized coordinates at collector precision. No names or session IDs are published.
    q = read(Path('tmp/baya-review/queue.json'))
    keys = defaultdict(set)
    for r in q:
        if r['cohort']==('external' if split=='external' else 'primary'):
            keys[r['target'],r['path']].add(r['session_id'])
    out = {}
    for i, line in enumerate((ARCH/split/'common.jsonl').read_bytes().splitlines()):
        r = json.loads(line)
        if r['variant']!='original':
            continue
        key = sha(json.dumps([[[round(x,5),round(y,5)] for x,y in l] for l in r['lines']]).encode())
        matched = keys[r['target'],key]
        assert len(matched)==1
        out[i] = next(iter(matched))
    assert sorted(Counter(out.values()).values())==[295,295]
    return out


def frame(rows):
    return pd.DataFrame([dict(**r, family=family(r['target']), match=r.get('predicted')==r['target'],
        hit3=r['target'] in r.get('top3',[]), aligned=bool(r.get('shape',{}).get('alignment'))) for r in rows])


def pair_counts(d):
    gained,lost = changes(d.before,d.accepted)
    return dict(n=len(d), top1=int(d.match.sum()), top3=int(d.hit3.sum()), accepted=int(d.accepted.sum()),
                gained=gained, lost=lost, accepted_fraction=d.accepted.mean(), rejected_fraction=1-d.accepted.mean(),
                ocr_gate=int(d.ocr.eq(True).sum()), valid_gate=int((d.ocr.eq(True)&d.valid.eq(True)).sum()),
                valid_head=int(d.valid.eq(True).sum()), aligned=int(d.aligned.sum()))


def summarize(split, profile, d, tables):
    def add(table, **record):
        tables[table].append(dict(split=split, profile=profile, **record))
    pos = d[d.variant=='original']
    neg = d[d.variant.isin(DEFECTS)]
    unk = d[d.variant.isin(UNKNOWN)]
    pool = pd.concat([pos,unk])
    assert len(pos)==590 and len(unk)==126 and len(d)==len(pool)+len(neg)
    for name, group in [('originals',pos), ('structure',neg), ('matched_structure',neg[neg.match]),
                        ('unknown',unk), *d.groupby('variant')]:
        rates = risk(group.accepted.sum(),len(group),group.match.sum()) if name in DEFECTS | {'structure','matched_structure'} else {}
        add('subtypes',group=name, **pair_counts(group), **rates)
    for name,group in pos.groupby('family'):
        add('families',family=name, **pair_counts(group))
    for name,g in [('originals',pos),('structure',neg),('unknown',unk)]:
        # Same-reference comparison only. Alignment is only attempted after a failed first pass.
        aligned = g[g.aligned]
        if len(aligned):
            for metric in ('foregroundSSIM','fusion','extra_fraction','missing_fraction'):
                pairs = [(r.refs[r.shape['referenceIndex']][metric],r.shape[metric])
                         for r in aligned.itertuples()]
                a,b = np.array(pairs).T
                add('alignment',group=name,n=len(a),metric=metric,before=np.median(a),
                    after=np.median(b),median_difference=np.median(b-a))
    for i, (_,group) in enumerate(pos.groupby('session')):
        add('sessions',archive=i+1, **pair_counts(group))
    for kind, group in [('originals',pos),('structure',neg),('unknown',unk)]:
        for reason, n in group.reason.value_counts().items():
            add('reasons',group=kind,reason=reason,n=n)
        records = group.astype(object).where(group.notna(),None).to_dict('records')
        for stage,passed in pd.DataFrame([gates(r) for r in records]).items():
            gained, lost = changes(group.before, passed)
            add('ablation',group=kind,stage=stage,n=len(group),passed=int(passed.sum()),gained=gained,lost=lost)
    y,p = pool.target,pool.predicted
    matrix = confusion_matrix(y,p,labels=CLASSES)
    for t,row in zip(CLASSES,matrix,strict=True):
        add('confusion',target=t,**dict(zip(CLASSES,row)))
    pr,rc,f1,_ = precision_recall_fscore_support(y,p,labels=CLASSES,zero_division=0)
    for i,t in enumerate(CLASSES):
        sub = pool[y==t]
        bad = neg[neg.target==t]
        add('classes',target=t,family=family(t),precision=pr[i],recall=rc[i],f1=f1[i],
            defects=len(bad),accepted_defects=bad.accepted.sum(),matched_defects=bad.match.sum(),
            **pair_counts(sub),**risk(bad.accepted.sum(),len(bad),bad.match.sum()))
    ece = 0
    for lo,hi in [(0,.5),(.5,.8),(.8,.9),(.9,.99),(.99,1)]:
        sub = pos[(pos.confidence>=lo)&((pos.confidence<hi)|(hi==1))]
        if len(sub):
            ece += abs(sub.match.mean()-sub.confidence.mean())*len(sub)/len(pos)
        add('calibration',lower=lo,upper=hi,n=len(sub),accuracy=sub.match.mean(),confidence=sub.confidence.mean())
    add('overview',**pair_counts(pos),macro59=f1_score(pos.target,pos.predicted,labels=CLASSES[:-1],average='macro',zero_division=0),
        macro60=f1.mean(),precision60=pr.mean(),recall60=rc.mean(),no_class_precision=pr[-1],no_class_recall=rc[-1],
        ece=ece,zero_classes=int((pos.groupby('target').accepted.sum()==0).sum()),
        median_inference=pos.inferenceMs.median(),p95_inference=pos.inferenceMs.quantile(.95),
        median_ms=pos.ms.median(),p95_ms=pos.ms.quantile(.95))
    emb = np.stack(pos.embedding)
    dist = euclidean_distances(emb)
    same = np.equal.outer(pos.target.values,pos.target.values)
    base = pos.target.map(lambda x:MAPPING[x][0]).values
    cross = np.not_equal.outer(pos.session.values,pos.session.values)
    for name, mask in [('same_label',same), ('same_base_other_modifier',~same & np.equal.outer(base,base))]:
        values = dist[mask & cross & np.triu(np.ones_like(same),1)]
        add('distances',comparison=name,n=len(values),median=np.median(values),p90=np.percentile(values,90))
    nearest = np.where(same,np.inf,dist).min(axis=1)
    add('distances',comparison='nearest_other_class',n=len(pos),median=np.median(nearest),p90=np.percentile(nearest,90))
    confused = ~pos.match & pos.predicted.ne('no_class')
    if confused.any():
        mask = np.equal.outer(pos[confused].predicted.values,pos.target.values)
        values = np.where(mask,dist[confused.to_numpy()],np.inf).min(axis=1)
        add('distances',comparison='nearest_confused_class',n=len(values),median=np.median(values),p90=np.percentile(values,90))
    for name, group in neg.dropna(subset=['embedding']).groupby('variant'):
        distances = euclidean_distances(np.stack(group.embedding),emb)
        values = np.where(np.equal.outer(group.target.values,pos.target.values),distances,np.inf).min(axis=1)
        add('distances',comparison='nearest_prompt_'+name,n=len(group),median=np.median(values),p90=np.percentile(values,90))


def capture(split, mode, tables):
    _, rows = load(split, mode)
    d = frame(rows)
    control = d[d.variant==('runtime' if mode=='png' else 'medium')].set_index('id')
    assert len(control)==59
    metadata = {x['id']:x for x in read(TMP/(split+'-pairs.json')) if x['variant']=='runtime'}
    d['before'] = d.id.map(control.accepted)
    d['identical'] = d.tensor==d.id.map(control.tensor)
    for feature in ('parts','holes','ends','forks'):
        d['changed_'+feature] = d[feature]!=d.id.map(control[feature])
    for source in ('raw','ink'):
        for k in ('width','height','coverage','aspect','widthProxy','relativeWidth'):
            d[source+'_'+k] = [r[source][k] for r in rows]
    for k in ('snn','foregroundSSIM','fusion','extra_fraction','missing_fraction'):
        d[k] = [(r.get('shape') or max(r['refs'],key=lambda x:x['fusion']))[k] for r in rows]
    d['dpr'] = [metadata[i].get('dpr') for i in d.id]
    d['points'] = [len(sum(r['lines'],[])) for r in map(metadata.get,d.id)]
    d['sampling'] = [sum(map(len,r['lines']))/sum(np.linalg.norm(np.diff(line,axis=0),axis=1).sum()
                       for line in r['lines']) for r in map(metadata.get,d.id)]
    for name,g in d.groupby('variant'):
        assert len(g)==59
        stats = {k:g[k].median() for k in g if k.startswith(('raw_','ink_')) or k in
                ('confidence','validity','inkMAE','tensorMAE','embeddingL2','snn','foregroundSSIM','fusion',
                 'extra_fraction','missing_fraction','points','sampling','dpr','width','height','pen') if g[k].notna().any()}
        counts = {k:g[k].sum() for k in g if k.startswith('changed_') or k=='identical'}
        tables['capture'].append(dict(split=split,mode=mode,variant=name,**pair_counts(g),**stats,**counts))
        for fam,sub in g.groupby('family'):
            tables['capture_families'].append(dict(split=split,mode=mode,variant=name,family=fam,**pair_counts(sub)))


def build():
    tables = defaultdict(list)
    for split in SPLITS:
        writers = sessions(split)
        for mode in ['png','capture']:
            capture(split,mode,tables)
        old = read(ARCH/split/'v6-final-topology.json')
        assert old['sha256']==sha((ARCH/split/'common.jsonl').read_bytes()) and old['bundle']==BASE['active']['cacheKey']
        expected = [(i,r['target'],r['variant']) for i,r in enumerate(old['rows'])
                    if r['variant'] in DEFECTS|UNKNOWN|{'original'}]
        for run in ['desktop','trial']:
            h,rows = load(split,'core',run)
            assert [(r['id'],r['target'],r['variant']) for r in rows]==expected
            if run=='desktop':
                digest=h['input']
            assert h['input']==digest
            d=frame(rows)
            d['session']=d.id.map(writers)
            d['before']=[old['rows'][i]['accepted'] for i in d.id]
            if run=='desktop':
                assert (d.before==d.accepted).all()
            summarize(split,run,d,tables)
    for table,rows in tables.items():
        pd.DataFrame(rows).to_csv(OUT/(table+'.csv'),index=False,float_format='%.7g')
    return pd.DataFrame(tables['overview'])


if __name__=='__main__':
    print(build().to_string(index=False))
