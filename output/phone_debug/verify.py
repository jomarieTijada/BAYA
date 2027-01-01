from db import *
import hashlib
from collections import Counter
from PIL import Image
root=pathlib.Path('../..')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def csvrows(name):return list(csv.DictReader(open(name+'.csv',encoding='utf-8-sig')))
a=csvrows('all_v8');b=csvrows('all_failures')
assert len(a)==len(set(r['key'] for r in a))==330 and len(b)==205
assert sum(r['raster']!='' for r in b)==146
for r in a:
 if r['raster']:Image.open(r['raster']).verify()
for path in ['passes','contact-sheet','examples']:Image.open(path+'.png').verify()
cache=json.loads((P/'cache.json').read_bytes())
m=json.loads((root/'apps/mobile/.v8-preview/offline-manifest.json').read_bytes())
assert len(cache)==248 and {i['url']:i['revision'] for i in m['assets'] if i['url'] in cache}==cache
assert all(sha(root/'apps/mobile/.v8-preview'/url[1:])==digest for url,digest in cache.items())
errs=Counter()
for j,k,r in zip(map(json.loads,open('replay.jsonl')),map(json.loads,open('browser-v8.jsonl')),filter(lambda d:d['mode']=='practice',a),strict=True):
 assert j['id']==k['rid']==int(r['rowid'])
 errs['raw']=max(errs['raw'],abs(k['raw']-float(r['raw'])))
 errs['validity']=max(errs['validity'],abs(k['validity']-j['validity']))
 if k['shape']:
  v=k['shape']['v8']
  assert v['outcome']==j['outcome'] and len(v['pairs'])==4
  errs['shapes']+=1
  for p,q in zip(v['pairs'],j['pairs'],strict=True):
   for metric,val in p.items():errs['pair_max']=max(errs['pair_max'],abs(val-q[metric]))
for key in ('raw','validity','pair_max'):assert errs[key]<1e-6
print(errs)
summary=dict(expo_db=sha(P/'baya.db'),browserVsPhoneTopScore=errs['raw'],pythonVsBrowserValidity=errs['validity'],pythonVsBrowserPairMax=errs['pair_max'],verifiedPairs=4*errs['shapes'],phoneCacheVerified=len(cache),version=m['version'],identity=m['model'],hashes={str(f):sha(f) for f in P.rglob('*') if f.is_file()})
pathlib.Path('verification.json').write_text(json.dumps(summary,indent=2))
print(Counter(r['mode'] for r in b))
print('profile',[(r['key'],r['peak_feature'],r['peak_z'],r['geometry'],r['bend']) for r in b if r['gate']=='profile'])
print('fusion>=.70',sum(float(r['eligible_max'])>=.7 for r in b if r['gate']=='fusion'))
print('wrong buckets',Counter(r['gate'] for r in b if r['pred'] and r['pred']!=r['target']))
print('score stats',Counter((r['canonical_width'][:3],r['gate']=='accepted') for r in a if r['mode']=='practice'))
print(Counter(r['gate'] for r in a if r['mode']=='practice' and r['gate']!='accepted' and float(r['raw'])>=.99))
