"""Create a common, private replay set from validation, test or unused sessions."""
import json
import sys
from pathlib import Path
from general.cases import build, MARKS

split = sys.argv[3] if len(sys.argv)>3 else 'test'
assert split in ('test','validation','validation-full','external')
full = split == 'validation-full'
if full:
    split = 'validation'
config = json.loads(Path('ml/models/v6-final/reports/run_config.json').read_bytes())
config['session_assignments'] = {f'session_{int(k[1:])-1:02}': v for k,v in config['participant_assignments'].items()}
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
labels = json.loads(Path('apps/mobile/public/assets/models/baybayin/v6-final/labels.json').read_bytes())
seen = set()


def external(source, other):
    """Exclude entire sessions with any overlap. Participant IDs may be reused."""
    import hashlib, io, zipfile
    from collections import defaultdict
    from general.cases import generate

    def sessions(path):
        with zipfile.ZipFile(path) as archive:
            for name in sorted(n for n in archive.namelist() if n.lower().endswith('.zip')):
                with zipfile.ZipFile(io.BytesIO(archive.read(name))) as inner:
                    yield json.loads(inner.read('attempts.json'))

    def lines(r):
        scale = max(r['canvasWidth'], r['canvasHeight'])
        return [[(p['x']/scale,p['y']/scale) for p in l['points']] for l in r['strokes'] if l['points']]

    def keys(r):
        rounded = [[(round(x,5),round(y,5)) for x,y in line] for line in lines(r)]
        return {('id',r['attemptId']),('time',r['createdAt']),('ink',hashlib.sha256(json.dumps(rounded).encode()).digest())}

    assert hashlib.sha256(source.read_bytes()).hexdigest()==config['source_zip_sha256']
    used = set()
    for session in sessions(source):
        for r in session:
            used.update(keys(r))
    groups = defaultdict(list)
    for i,session in enumerate(sessions(other)):
        identifiers = set().union(*(keys(r) for r in session))
        if used & identifiers:
            continue
        assert len(session)==315 and len(identifiers)==3*len(session)
        used.update(identifiers)
        for r in session:
            assert r['reviewStatus']=='unreviewed'
            groups['external',r['targetClass']].append((str(i),lines(r)))
    yield from generate(groups, {'external':806})


cases = external(Path(sys.argv[1]),Path(sys.argv[4])) if split=='external' else build(Path(sys.argv[1]),config)
with (out/'common.jsonl').open('w') as f:
    def emit(label, variant, lines):
        assert all(0 <= p <= 1 for line in lines for point in line for p in point)
        print(json.dumps(dict(target=label,variant=variant,lines=lines),separators=(',',':')),file=f)

    for row in cases:
        label = row['target']
        if row['split'] != split or label not in labels['classes']:
            continue
        lines = row['lines']
        if split=='validation' and not full:
            if label!='no_class' and (row['variant'] in ('cross','break','extra') or
                    (row['variant']=='original' and label not in seen)):
                emit(label,row['variant'],lines)
                if row['variant']=='original': seen.add(label)
            continue
        emit(label,row['variant'],lines)
        if row['variant']!='original' or label in seen:
            continue
        seen.add(label)
        small = [[(.04+.4*x,.13+.4*y) for x,y in line] for line in lines]
        emit(label,'small-offset',small)
        emit(label,'multiple',small+[[[x+.51,y] for x,y in line] for line in small])
        emit(label,'angular',[[*line[:-1:max(1,len(line)//14)],line[-1]] for line in lines])
        if MARKS[label][1] in ('above','below','virama'):
            from general.cases import length
            body = max(lines,key=length)
            low,high=min(y for _,y in body),max(y for _,y in body)
            marks=[l for l in lines if l is not body]
            if marks and all(y < low if MARKS[label][1]=='above' else y > high for l in marks for _,y in l):
                emit(label,'missing-'+MARKS[label][1],[body])
                emit(label,'spacing',[body]+[[(x,y+.025*(.5-y)) for x,y in line] for line in marks])
assert len(seen)==59
