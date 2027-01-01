exec(open('replay.py').read().split("with open('replay")[0])
from collections import Counter,defaultdict
out=pathlib.Path('recheck')
phone={int(r['id']):r for r in csv.DictReader((out/'phone.csv').open())}
def save(name,rows):
 with (out/name).open('w',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
graph=['components','holes','endpoints','junctions','branches']
results=[]
for d in map(json.loads,open('replay.jsonl')):
 r=phone[d['id']]
 if r['accepted']=='True':continue
 target=d['target']
 assert d['pred']==r['pred']
 veto=[]
 if d['raw']<.8:veto.append('OCR')
 if d['pred']!=target:veto.append('target')
 if d['validity']<.35:veto.append('validity')
 score=None; near='';delta=''
 if target==d['pred']:
  if d['mark_issue']:veto.append('modifier')
  if max(d['geometry'],d['bend'])>9:veto.append('profile')
  if all(p['missing_fraction']>.55 for p in d['pairs']):veto.append('missing')
  pairs=[(p['fusion'],i) for i,p in enumerate(d['pairs']) if min(p['topology'],p['curvature'],p['local'],p['centerline'])>=.15]
  if not pairs:veto.append('components')
  else:
   score,i=max(pairs)
   def diff(j):
    return [int(d['features'][k]-bank[labels.index(target)][j][1]['features'][k]) for k in graph]
   delta='/'.join(map(str,diff(i)))
   if score<.72 and not (d['raw']>=.99 and d['validity']>=.95 and any(s>=.71 and not any(diff(j)) for s,j in pairs)):
    veto.append('fusion')
    if score>=.71:near=' '.join(k for k,v in [('raw',d['raw']<.99),('validity',d['validity']<.95),('graph',all(any(diff(j)) for s,j in pairs if s>=.71))] if v)
 assert veto
 results.append(dict(id=d['id'],target=target,pred=d['pred'],first=r['outcome'],checks='+'.join(veto),raw=d['raw'],validity=d['validity'],fusion=score,graph_delta=delta,review_block=near,mark=d['mark_issue'],extent=d['extent'],strokes=d['stroke_count']))
assert len(results)==145
save('remaining.csv',results)
for k in set(r['first'] for r in results):
 rows=[r for r in results if r['first']==k]
 print(k,len(rows),Counter(r['checks'] for r in rows))
print('near',[(r['id'],r['review_block']) for r in results if r['review_block']])
print('targets',Counter(r['target'] for r in results).most_common(14))
for k in ['raw','validity','fusion']:
 rows=[r[k] for r in results if r['checks']==dict(raw='OCR',validity='validity',fusion='fusion')[k]]
 if rows: print(k,len(rows),np.percentile(rows,[0,50,100]))
print('fusion',Counter('exact' if r['graph_delta']=='0/0/0/0/0' else 'other' for r in results if r['checks']=='fusion'))
print('validity',Counter(r['validity']<.05 for r in results if r['first']=='invalid-handwriting'))
