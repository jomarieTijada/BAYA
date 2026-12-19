"""Build session-disjoint stroke replays in private scratch space. Never infer review labels."""
from pathlib import Path
from collections import defaultdict
import hashlib, io, json, math, random, sys, zipfile

ROOT = Path('apps/mobile/public/assets/models/baybayin/v5-hybrid')
LABELS = json.loads((ROOT/'labels.json').read_text())
KNOWN = LABELS['classes'][:-1]
MARKS = LABELS['base_modifier_mapping']


def length(line):
    return sum(map(math.dist, line, line[1:]))


def edits(source, kind):
    # Work in a square frame preserving the physical aspect ratio.
    rows = [[(.18+.64*x, .18+.64*y) for x,y in line] for line in source]
    body = max(rows, key=length)
    mid = len(body)//2
    x,y = body[mid]
    width = max(max(v)-min(v) for v in zip(*sum(rows, [])))
    def replace(lines):
        return [l for line in rows for l in (lines if line is body else [line])]
    def move(fun):
        return [[fun(a,b) for a,b in line] for line in rows]
    yield 'pose', move(lambda a,b:(.56+.95*(a-.5)-.08*(b-.5),.45+.08*(a-.5)+1.04*(b-.5)))
    yield 'gentle', move(lambda a,b:(a,b+.018*math.sin(10*a)))
    yield 'thin', rows
    yield 'bold', rows
    yield 'reverse', [l[::-1] for l in rows[::-1]]
    yield 'retrace', rows+[body[::-1]]
    for defect, radius in [('touch-gap',.035),('break',.16)]:
        lo=hi=mid
        while lo and math.dist(body[lo],body[mid])<radius*width:
            lo-=1
        while hi<len(body)-1 and math.dist(body[hi],body[mid])<radius*width:
            hi+=1
        if lo and hi<len(body)-1:
            def edge(point):
                t=radius*width/math.dist(point,body[mid])
                return x+t*(point[0]-x),y+t*(point[1]-y)
            yield defect, replace([body[:lo+1]+[edge(body[lo])],[edge(body[hi])]+body[hi:]])
    yield 'cross', rows+[[(x-.13,y-.07),(x+.13,y+.07)]]
    yield 'extra', rows+[[(.04,.07),(.12,.14)]]
    yield 'loop', rows+[[(x+.07*math.sin(i*math.pi/16),y+.07*(1-math.cos(i*math.pi/16))) for i in range(33)]]
    yield 'truncate', replace([body[:max(2,round(.55*len(body)))]])
    yield 'flatten', replace([[(a,y+.22*(b-y)) for a,b in body]])
    yield 'bend', replace([[(a+.11*math.sin(22*b),b) for a,b in body]])
    yield 'bridge', rows+[[body[len(body)//4],body[3*len(body)//4]]]
    if len(rows)>1:
        yield 'omit', replace([])
        mark=[l for l in rows if l is not body]
        if kind!='none':
            low,high=min(b for _,b in body),max(b for _,b in body)
            # Apply only if the modifier is visually separate on the intended side.
            side = all(b<low if kind=='above' else b>high for l in mark for _,b in l)
            if side:
                yield 'duplicate',rows+[[(a+.14,b) for a,b in l] for l in mark]
                shifted=[[(a,low+high-b) for a,b in l] for l in mark]
                if all(0<b<1 for l in shifted for _,b in l):
                    yield 'misplaced',[body]+shifted
                cx,cy=map(lambda v:sum(v)/len(v),zip(*sum(mark,[])))
                cross=[[(cx-.045,cy),(cx+.045,cy)],[(cx,cy-.045),(cx,cy+.045)]]
                yield 'wrong-mark',[body]+([[(cx,cy)]] if kind=='virama' else cross)


def build(archive, config):
    assert hashlib.sha256(archive.read_bytes()).hexdigest()==config['source_zip_sha256']
    seen={}
    groups=defaultdict(list)
    with zipfile.ZipFile(archive) as outer:
        for i,name in enumerate(sorted(n for n in outer.namelist() if n.lower().endswith('.zip'))):
            session=f'session_{i:02d}'
            split=config['session_assignments'][session]
            if split=='train':
                continue
            with zipfile.ZipFile(io.BytesIO(outer.read(name))) as inner:
                for r in json.loads(inner.read('attempts.json')):
                    w,h=r['canvasWidth'],r['canvasHeight']
                    lines=[[(p['x']/max(w,h),p['y']/max(w,h)) for p in l['points']] for l in r['strokes'] if l['points']]
                    key=hashlib.sha256(json.dumps(lines).encode()).hexdigest()
                    assert seen.setdefault(key,split)==split
                    assert r['reviewStatus']=='unreviewed'
                    groups[split,r['targetClass']].append((session,lines))
    assert len(groups)==126
    yield from generate(groups, {'validation':804,'test':805})


def generate(groups, seeds):
    for split,seed in seeds.items():
        rng=random.Random(seed)
        for idx,label in enumerate(KNOWN):
            rows=groups[split,label]
            assert len(rows)==10
            for n,(session,lines) in enumerate(rows):
                yield dict(split=split,source=f'{session}-{label}-{n}',target=label,variant='original',lines=lines)
            # One edit of each applicable type per class, alternating the source attempts.
            variants={}
            for n in range(10):
                session,lines=rows[n]
                for kind,paths in edits(lines,MARKS[label][1]):
                    variants.setdefault(kind,[]).append((f'{session}-{label}-{n}',paths))
            for j,(kind,options) in enumerate(variants.items()):
                source,paths=options[(idx+j)%len(options)]
                yield dict(split=split,source=source,target=label,variant=kind,lines=paths)
            for kind,paths in [
                ('scribble',[[(rng.uniform(.1,.9),rng.uniform(.1,.9)) for _ in range(28)]]),
                ('unrelated',[[ (x,.1+rng.random()*.1),(x+.05,.8+rng.random()*.1)] for x in (.12,.31,.5,.69,.83)])]:
                yield dict(split=split,source=split+'-'+kind+str(idx),target='no_class',variant=kind,lines=paths)


if __name__=='__main__':
    directory=Path(sys.argv[3])
    directory.mkdir(exist_ok=True)
    with (directory/'cases.jsonl').open('x') as out:
        for row in build(Path(sys.argv[1]),json.loads(Path(sys.argv[2]).read_text())):
            assert all(0<=v<=1 for line in row['lines'] for point in line for v in point)
            print(json.dumps(row,separators=(',',':')),file=out)
