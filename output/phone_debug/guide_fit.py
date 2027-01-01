exec(open('replay.py').read().split("with open('replay")[0])
from collections import Counter
out=pathlib.Path('recheck')
options=list(csv.DictReader((out/'guide_options.csv').open()))
def desc(a):
 sk=rt.skeletonize(a>80)
 return sk,cv2.distanceTransform((~sk).astype('uint8'),cv2.DIST_L2,5)
def dist(a,b):
 return round(float(.5*(a[1][b[0]].mean()+b[1][a[0]].mean())),3)
guides={t:desc(255-np.asarray(Image.open('rasters/guide-'+t+'.png'))) for t in labels[:59]}
refs={t:[desc(r['ink']) for _,r in bank[i]] for i,t in enumerate(labels[:59])}
def data():
 for r in csv.DictReader((out/'phone.csv').open()):
  yield 'phone',r,255-np.asarray(Image.open('rasters/'+r['id']+'.png'))
 dev=list(csv.DictReader((out/'controls.csv').open()))
 for i,line in enumerate((out/'cases.jsonl').open()):
  c=json.loads(line)
  assert c['split'] in ('validation','synthetic','reference','raster')
  if c['split']!='validation':continue
  a=rt.capture(B,paths=c['paths'],w=c['w'],h=c['h'],target=c['target'])
  if a['usable']:yield c['kind'],dev[i],a['ink']
rows=[]
for group,r,a in data():
 t=r['target'];s=desc(a)
 direct=dist(s,guides[t]);best=min(dist(s,b) for b in refs[t])
 rows.append(dict(group=group,id=r['id'],target=t,accepted=r['accepted'],guide=direct,nearest_ref=best,closer=direct<best))
with (out/'guide_fit.csv').open('w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
for t in ['la','ba','all']:
 for group in ['phone','primary','incorrect']:
  a=[r for r in rows if r['group']==group and (t=='all' or r['target']==t)]
  print(t,group,Counter((r['accepted'],r['closer']) for r in a),np.median([r['guide'] for r in a]),np.median([r['nearest_ref'] for r in a]))
print('best negatives',sorted((r['guide'],r['id'],r['target']) for r in rows if r['group']=='incorrect')[:5])
print('best phone',sorted((r['guide'],r['id'],r['target']) for r in rows if r['group']=='phone' and r['accepted']=='False')[:8])
