from db import *
import statistics as st,math,collections
out=pathlib.Path('recheck')
p={int(r['id']):r for r in csv.DictReader((out/'phone.csv').open())}
features={r['id']:r for r in map(json.loads,open('replay.jsonl'))}
data=[]
for r in rows("select w.rowid as rid,stroke_json from writing_attempts w join activity_attempts using(attempt_id) where scoring_method='baya_v8' order by attempted_at"):
 i=r['rid'];a=p[i];lines=json.loads(r['stroke_json'])
 xy=[(s['x']*379,s['y']*200) for l in lines for s in l]
 gap=max([math.hypot((v['x']-u['x'])*379,(v['y']-u['y'])*200) for l in lines for u,v in zip(l,l[1:])])
 margin=min(min(x,379-x,y,200-y) for x,y in xy)
 w=features[i]['width']*379;h=features[i]['height']*200
 data.append(dict(id=i,target=a['target'],passed=a['accepted']=='True',aspect=round(w/h,3),span=round(max(w,h),1),margin=round(margin,1),max_step=round(gap,1),points=len(xy),strokes=len(lines),singletons=sum(len(l)==1 for l in lines),**{k:round(features[i]['features'][k],3) for k in ['components','holes','junctions','endpoints','relative_arc']}))
with (out/'input_quality.csv').open('w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(data[0]));w.writeheader();w.writerows(data)
for t in ['la','ba','ga','all']:
 for b in [False,True]:
  z=[r for r in data if (t=='all' or r['target']==t) and r['passed']==b]
  print(t,b,len(z),[st.median(r[k] for r in z) for k in list(data[0])[3:]],'edge',sum(r['margin']<=2 for r in z),'singletons',sum(r['singletons']>0 for r in z),'gaps',sum(r['max_step']>r['span']*.2 for r in z))
print('failed w singleton',[(r['id'],r['target']) for r in data if not r['passed'] and r['singletons']])
print('LA and BA')
for t in ['la','ba']:
 print(t,collections.Counter((r['passed'],r['holes'],r['components']) for r in data if r['target']==t))
