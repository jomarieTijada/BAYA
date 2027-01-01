from db import *
from collections import Counter,defaultdict
import numpy as np
from PIL import Image,ImageDraw,ImageFont
root=pathlib.Path('../..')
def save(name,data):
 with open(name+'.csv','w',newline='',encoding='utf-8-sig') as f:
  w=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in data for k in r)))
  w.writeheader();w.writerows(data)
def dump(name,data):pathlib.Path(name+'.json').write_text(json.dumps(data,indent=1),encoding='utf8')
for t in ['activity_attempts','writing_attempts','word_practice_attempts','learner_progress','learner_star_transactions','learner_hint_usage','achievement_events','learner_best_performance']:
 dump('raw/'+t,rows(f'select rowid as dbrow,* from {t}'))
state=rows("select rowid as dbrow,* from local_app_state where state_key like 'character_assessment%' or state_key like 'word-level%'")
dump('raw/sessions',state)
save('history',rows("select a.rowid as activity_row,w.rowid as writing_row,a.*,character_id,scoring_method,length(stroke_json) stroke_bytes from activity_attempts a left join writing_attempts w using(attempt_id) order by attempted_at"))
rs=rows("select w.rowid as rid,* from writing_attempts w join activity_attempts using(attempt_id) where scoring_method='baya_v8' order by attempted_at")

lab=json.loads((root/'apps/mobile/model-bundles/v8/labels.json').read_bytes())
family={k:{'not_applicable':'vowel','none':'base','above':'upper','below':'lower','virama':'cross'}[v[1]] for k,v in lab['families'].items()}
clear='Try writing the character more clearly.'
shape='Check the shape of your handwriting and try again.'
msgs={'low-confidence':clear,'validated-non-baybayin':clear,'invalid-handwriting':shape,'wrong-character':'Try writing the requested character.','additional modifier':'Check for an extra mark.','incorrect modifier':'Check the mark and where it goes.','fusion':clear,'profile':clear,'structure-retry':'Unresolved shape or modifier retry','accepted':'Pass'}
src={'low-confidence':'content/writingMastery.ts:20 raw < .80','validated-non-baybayin':'content/writingMastery.ts:19 no_class','invalid-handwriting':'ml/writingRecognition.ts:280 sigmoid < .35','wrong-character':'content/writingMastery.ts:21 different index','additional modifier':'ml/v8/modifier.ts:76 extra mark','incorrect modifier':'ml/v8/modifier.ts:78 tag mismatch','fusion':'ml/v8/decision.ts:57-63 no eligible pair >= .72','profile':'ml/v8/decision.ts:56 max z > 9','structure-retry':'application/characterActivities/writingAssessment.ts:58-59 not accepted or rank changed','accepted':'accepted'}
records=[]
def add(x):
 g=x['gate']
 x.update(family=family[x['target']],message=msgs[g],condition=src[g],validity_floor=.35,raw_floor=.8,bucket={'invalid-handwriting':'validity','accepted':'pass','structure-retry':'verification subtype unknown','low-confidence':'OCR confidence','validated-non-baybayin':'OCR no class','wrong-character':'OCR mismatch'}.get(g,'stage F '+g))
 records.append(x)
widths=json.load(open('widths.json'))
read=lambda n:map(json.loads,open(n+'.jsonl'))
for r,j,a,b in zip(rs,read('replay'),read('browser-v8'),read('browser-v7a-standard'),strict=True):
 i=j['id']
 assert i==r['rid']==a['rid']==b['rid'] and j['same_credit'] and j['match'] and j['raw_delta']<1e-6
 assert a['label']==r['recognized_result'] and abs(a['raw']-r['confidence_value'])<1e-6 and a['accepted']==(r['result_status']=='valid')
 assert abs(a['validity']-j['validity'])<1e-6
 g=a['outcome']
 pairs=j['pairs']
 good=[p for p in pairs if min(p[k] for k in ('local','centerline','curvature','topology'))>=.15]
 if g=='uncertain drawing':
  assert not j['mark_issue']
  g='profile' if max(j['z'].values())>9 else 'fusion'
  if g=='fusion':assert good and max(p['fusion'] for p in good)<.72
 x=dict(key='P'+str(i),rowid=i,attempt_id=r['attempt_id'],timestamp=r['attempted_at'],mode='practice',activity=r['activity_id'],guide='shown by design',target=j['target'],pred=r['recognized_result'],raw=r['confidence_value'],validity=j['validity'],gate=g,stored_code=r['feedback_code'],evidence='stored top + score + result, replayed internals',v7a_pass=b['accepted'],v7a_pred=b['label'],v7a_raw=b['raw'],v7a_validity=b['validity'],raster='rasters/'+str(i)+'.png',canonical_width=widths[str(i)],peak_feature=max(j['z'],key=j['z'].get),peak_z=max(j['z'].values()),eligible_max=max((p['fusion'] for p in good),default=None),pairs_passing_shape_only=any(p['fusion']>=.72 for p in good) and max(j['z'].values())<=9 and not j['mark_issue'],**{'mark_'+k:v for k,v in j['mark'].items()})
 for k in 'calibrated raw_delta width height extent aspect cx cy stroke_count points fill ink_fraction thickness_proxy geometry bend validity_logit logits'.split():x[k]=j[k]
 add(x)
hints={(r['attempt_id'],r['question_id']):r['created_at'] for r in rows('select h.attempt_id,h.question_id,t.created_at from learner_hint_usage h join learner_star_transactions t on h.transaction_id=t.id')}
for s in state:
 d=json.loads(s['state_value'])
 if not isinstance(d,dict) or not d['failures']:continue
 ans={r['questionId']:r['answer']['prediction']['label'] for r in d['responses']}
 for field in ['failures','responses']:
  for idx,r in enumerate(d[field]):
   q=r['questionId'];t=r.get('at',r.get('answeredAt'));h=hints.get((d['id'],q))
   p=r.get('answer',{}).get('prediction',{})
   g=r.get('reason','accepted')
   pred=p.get('label') or ('no_class' if g=='validated-non-baybayin' else ans[q] if g in ('invalid-handwriting','structure-retry') else '')
   add(dict(key=f"Q{s['dbrow']}.{field}[{idx}]",rowid=s['dbrow'],attempt_id=d['id'],timestamp=t,mode='quiz',activity=d['setId'],question=q,hint_time=h,guide='hint already redeemed' if h and h<=t else 'no prior hint',target=ans[q],pred=pred,raw=p.get('probability'),validity=p.get('validityProbability'),calibrated=p.get('calibratedConfidence'),gate=g,stored_code=r.get('reason',r.get('answer',{}).get('rubric')),evidence='stored pass' if p else 'reason only, prediction inferred by precedence'))
records.sort(key=lambda x:x['timestamp'])
bad=[r for r in records if r['gate']!='accepted']
save('all_failures',bad);save('all_v8',records)
pr=records[:0]+[r for r in records if r['mode']=='practice']
def counts(rr):return dict(n=len(rr),passes=sum(r['gate']=='accepted' for r in rr),failures=sum(r['gate']!='accepted' for r in rr),**Counter(r['gate'] for r in rr))
for k in ['family','activity','mode','guide','message','bucket']:
 groups=[{k:v,**counts([r for r in records if r[k]==v])} for v in sorted({r[k] for r in records})]
 save('by_'+k,groups)
 if k in ['family','guide','activity']:print(k,groups)
co=list(csv.DictReader(next(pathlib.Path('../jupyter-notebook').glob('*reading_errors.csv')).open(encoding='utf-8-sig')))
held=list(csv.DictReader((root/'docs/verification/v8/integration/held-out-classes.csv').open()))
classes=[]
for label,disp,c,h in zip(lab['classes'][:59],lab['display'][:59],co,held,strict=True):
 assert c['reading']==disp and label==h['label'],(c,disp)
 for ck,hk in [('correct_attempts','positive'),('v8_false_rejects','v8_false_rejects'),('v8_false_accepts','v8_false_accepts')]:assert c[ck]==h[hk],(label,ck)
 assert int(c['v8_ocr_errors'])==int(h['positive'])-int(h['v8_ocr'])
 group=[r for r in records if r['target']==label]
 classes.append(dict(label=label,family=family[label],**counts(group),practice_n=sum(r['mode']=='practice' for r in group),v7a_practice_pass=sum(r.get('v7a_pass',False) for r in group),quiz_n=sum(r['mode']=='quiz' for r in group),**{'notebook_'+k:v for k,v in c.items()}))
save('classes',classes)
print('top',Counter(r['target'] for r in bad).most_common(12))
dist=[]
for fam in ['all']+sorted(set(family.values())):
 for g in ['accepted','rejected','invalid-handwriting','fusion']:
  sub=[r for r in pr if (fam=='all' or r['family']==fam) and (r['gate']==g or g=='rejected' and r['gate']!='accepted')]
  if not sub:continue
  for metric in 'raw validity extent fill height width cx cy aspect stroke_count canonical_width thickness_proxy eligible_max'.split():
   vals=[r[metric] for r in sub if r[metric]!=None]
   if vals:dist.append(dict(family=fam,group=g,metric=metric,n=len(vals),**dict(zip(['min','p25','median','p75','max'],np.percentile(vals,[0,25,50,75,100])))))
save('distributions',dist)
print('validity only',sum(r['pairs_passing_shape_only'] for r in pr if r['gate']=='invalid-handwriting'))
print('top pairs',[(r['key'],r['eligible_max']) for r in pr if r['gate']=='profile'])
print('mismatch',Counter(r['gate'] for r in pr if r['gate']!='accepted' and r['v7a_pass']))
