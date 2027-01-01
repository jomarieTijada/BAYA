import csv, collections
from pathlib import Path
out=Path('recheck')
s=list(csv.DictReader((out/'stability.csv').open()))
groups=collections.defaultdict(list)
for r in s:
 g=r['kind'] if r['kind'] in ('phone','primary','incorrect') else 'synthetic'
 groups[g].append(r)
for g,rows in groups.items():
 print(g,len(rows),collections.Counter((r['accepted'],sum(r[k]=='accepted' for k in ('left','right','up','down'))) for r in rows))
 if g in ('incorrect','synthetic'):
  print([(r['id'],r['target'],r['kind'],r['base'],sum(r[k]=='accepted' for k in ('left','right','up','down'))) for r in rows if r['accepted']=='False' and 'accepted' in list(r.values())[5:]][:18])
assert list(map(len,groups.values()))==[247,590,285,699]
assert all(r['kind']=='wrong_mark' for r in s if 'edge' in r.values())
with (out/'shift_summary.csv').open('w',newline='') as f:
 w=csv.writer(f);w.writerow(['group','eligible','original_pass','any_new','two_new','three_new','four_new'])
 for g,rows in groups.items():
  failed=[r for r in rows if r['accepted']=='False']
  w.writerow([g,len(rows),len(rows)-len(failed)]+[sum(sum(r[k]=='accepted' for k in ('left','right','up','down'))>=n for r in failed) for n in range(1,5)])
