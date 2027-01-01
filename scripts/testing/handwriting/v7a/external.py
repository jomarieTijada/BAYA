"""Use only the pinned notebook loader. Exclude writing duplicates before replay."""
import hashlib
import json
import sys
from pathlib import Path
from collections import Counter
import numpy as np

tmp=Path('tmp/v7a-check')
doc=next(Path('ml/research/v7a-standard/notebooks').glob('*V7A*')).read_bytes()
assert hashlib.sha256(doc).hexdigest()=='159affb5ea6d1902e29c07783e0fe96f530bc2d05b16a432a30017e362bda787'
cells=json.loads(doc)['cells']
for i in (5,6,9,23):
    exec(''.join(cells[i]['source']).split('records,split_hash=load_sources')[0].split('rows=subset_rows')[0])
rows,split=load_sources(sys.argv[1],sys.argv[2],SUPERVISION,MODE,tmp/'external',tmp/'external')
assert split=='fb82e5205786cfa5e955032e75b7f068b7de41b96734291eac74424ce685712b'
seen=set()
def keys(row):
    paths=[[[round(x,5),round(y,5)] for x,y in line] for line in row['paths']]
    return {_data_hash(row['png']),_data_hash(_data_json(paths))}
primary=[r for r in rows if r['split']!='external']
external=[r for r in rows if r['split']=='external']
for row in primary:seen.update(keys(row))
writers={r['writer'] for r in primary if r['writer']}
counts=Counter()
with open(tmp/'external.jsonl','w') as out:
    for row in external:
        ids=keys(row)
        if ids&seen:counts['duplicate']+=1
        elif row['writer'] in writers:counts['writer_overlap']+=1
        elif not ready(row):counts['unusable']+=1
        else:
            counts['included']+=1
            if not row['writer']:counts['unverified_writer']+=1
            print(json.dumps(dict(paths=row['paths'],w=row['w'],h=row['h'],y=row['y'],kind=row['kind'],split='external',name='original')),file=out)
        seen.update(ids)
print(counts)
(tmp/'external-check.json').write_text(json.dumps(counts))
