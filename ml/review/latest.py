"""Build the New_datasets review workspace without changing the legacy journal."""
from collections import Counter, defaultdict
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import sqlite3

from . import review
from .screen import display_name, screen

NAME = 'New_datasets.zip'
MANIFEST = json.loads(Path(__file__).with_name('new_datasets.json').read_bytes())


def links(old, new):
    """Join only unique captures whose original pixels, vectors, label and split agree."""
    def key(row):
        return (row['id'], row['target'], row['image_sha256'], row['width'], row['height'],
                row['split'], review.sha(json.dumps(row['strokes'],separators=(',',':')).encode()))
    indexes = []
    for rows in (old,new):
        index = defaultdict(list)
        for row in rows:
            index[key(row)].append(row)
        indexes.append(index)
    previous, current = indexes
    return {values[0]['sample_id']:current[k][0] for k,values in previous.items()
            if len(values)==1 and len(current.get(k,()))==1}


def migrate(source, dest, rows):
    """One-time copy of matched history. Keep actions, undo links and provenance."""
    old = json.loads((source/'queue.json').read_bytes()) if (source/'queue.json').exists() else []
    by_id = {r['sample_id']:r for r in old}
    matched = links(old,rows)
    copied = Counter()
    def transfer(v):
        sid = v['sample_id']
        review.verify_binding(by_id.get(sid),v)
        item = matched[sid]
        return dict(v,sample_id=item['sample_id'],review_digest=review.sample_digest(item),
                    previous_sample_id=sid,previous_review_digest=v['review_digest'])

    with (dest/'votes.jsonl').open('x',encoding='utf8') as f:
        for sid,votes in review.legacy_votes(by_id,source).items():
            if sid in matched:
                for v in votes:
                    f.write(json.dumps(transfer(v))+'\n')
                    copied['legacy_votes']+=1
    db = source/'gallery.sqlite3'
    if db.is_file():
        with closing(sqlite3.connect(db.resolve().as_uri()+'?mode=ro',uri=True)) as src, \
             closing(sqlite3.connect(dest/'gallery.sqlite3')) as dst, dst:
            dst.execute(review.SCHEMA)
            kept=set()
            for seq,mode,who,at,payload,undo in src.execute(
                    'SELECT id,mode,reviewer,at,payload,undo_of FROM actions ORDER BY id'):
                items=[transfer(v) for v in json.loads(payload) if v['sample_id'] in matched]
                if not items and undo not in kept:
                    continue
                dst.execute('INSERT INTO actions VALUES(?,?,?,?,?,?)',
                            (seq,mode,who,at,json.dumps(items),undo))
                kept.add(seq)
            for mode in ('expert','curator'):
                copied[mode]=len({(v['sample_id'],v['reviewer']) for _,items in review.active_events(dst,mode)
                                  for v in items})
    # Session numbers are local to each collection. Transfer a writer assignment
    # only when every record on both sides of that session matched one-to-one.
    if (source/'writers.json').is_file():
        original=json.loads((source/'writers.json').read_bytes())
        before=Counter(r['session_id'] for r in old)
        after=Counter(r['session_id'] for r in rows)
        pairs=Counter((by_id[sid]['session_id'],r['session_id']) for sid,r in matched.items())
        writers={b:original[a] for (a,b),n in pairs.items() if a in original and before[a]==after[b]==n}
        review.check_writers(rows,writers)
        (dest/'writers.json').write_text(json.dumps(writers),encoding='utf8')
    return dict(matched_originals=len(matched),transferred=copied)


def validate_queue(rows):
    if (len(set(r['sample_id'] for r in rows))!=4425 or
        Counter(r['target'] for r in rows)!=Counter({t:75 for t in review.LABELS['classes'][:-1]}) or
        review.sha(''.join(sorted(map(review.sample_digest,rows))).encode())!=MANIFEST['queue_sha256']):
        raise ValueError('Review queue does not match the V7 New_datasets collection')


def build(path, dest):
    from . import inventory as inv
    if inv.archive_info(path)['sha256']!=MANIFEST['sha256']:
        raise ValueError('Expected the original New_datasets.zip used for both V7 notebooks')
    (dest/'images').mkdir()
    rows,masks=[],[]
    stats=inv.inspect_collector(path,'primary',{},rows,masks,defaultdict(list),
                                directory=dest,splits=MANIFEST['splits'])
    validate_queue(rows)
    stats['duplicates']={k:inv.duplicates(rows,k) for k in ('id','path','raster','normalized','image_sha256')}
    stats['flags']=Counter(f for r in rows for f in r['flags'])
    stats['flagged_rows']=sum(bool(r['flags']) for r in rows)
    stats['near']=inv.near(masks,rows)
    stats['classes']={display_name(k):v for k,v in stats['classes'].items()}
    stats['source']=NAME
    stats['sha256']=MANIFEST['sha256']
    stats['queue_sha256']=MANIFEST['queue_sha256']
    stats['screen_counts']=Counter(reason for _,reasons in screen(rows).values() for reason in reasons)
    stats['history']=migrate(review.WORK,dest,rows)
    inv.save_json(dest/'dataset.json',stats)
    (dest/'queue.json').write_text(json.dumps(review.balanced(rows),allow_nan=False),encoding='utf8')
    (dest/'adjudicated.json').write_text('[]',encoding='utf8')


def ensure(verify_images=False):
    current=review.CURRENT
    if not current.exists():
        current.parent.mkdir(parents=True,exist_ok=True)
        with TemporaryDirectory(dir=current.parent,prefix='baya-audit-') as tmp:
            stage=Path(tmp)/'collection'
            stage.mkdir()
            build(Path.home()/'Downloads'/NAME,stage)
            stage.rename(current)
    stats=json.loads((current/'dataset.json').read_bytes())
    if stats['queue_sha256']!=MANIFEST['queue_sha256']:
        raise ValueError('Unexpected workspace. Existing progress was preserved.')
    if verify_images:
        rows=json.loads((current/'queue.json').read_bytes())
        validate_queue(rows)
        for r in rows:
            image=current/r['image_path']
            if image.is_symlink() or review.sha(image.read_bytes())!=r['image_sha256']:
                raise ValueError('Changed review image')
        print(NAME,stats['retained'],'drawings',stats['split'],stats['history'])
    return stats
