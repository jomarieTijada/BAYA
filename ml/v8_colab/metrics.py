from sklearn.metrics import (roc_auc_score,average_precision_score,precision_recall_fscore_support,
                             confusion_matrix,precision_recall_curve,auc)

def fraction(num,den):return float(num/den) if den else None

def binary_report(truth,score,cut):
    y=np.array(truth);s=np.array(score)
    out=dict(n=len(y),auroc=None,pr_auc=None,average_precision=None)
    if len(y):
        p,r,f,_=precision_recall_fscore_support(y,s>=cut,average='binary',zero_division=0)
        out.update(precision=p,recall=r,f1=f)
    if len(set(y))==2:
        p,r,_=precision_recall_curve(y,s)
        out.update(auroc=roc_auc_score(y,s),pr_auc=auc(r,p),average_precision=average_precision_score(y,s))
    return out

def rates(frame):
    good=frame[frame.truth==1];bad=frame[frame.truth==0]
    def rate(a):return fraction(int(a.passed.sum()),len(a))
    return dict(n=len(frame),correct_n=len(good),incorrect_n=len(bad),accepted=int(frame.passed.sum()),
        acceptance=rate(good),rejection=1-rate(bad) if len(bad) else None,
        far=rate(bad),frr=1-rate(good) if len(good) else None,
        ocr_n=int((frame.y>=0).sum()),top1=fraction(int((frame.pred==frame.y).sum()),int((frame.y>=0).sum())),
        top3=fraction(int(frame.top3.sum()),int((frame.y>=0).sum())))

def intervals(frame):
    # Resample groups rather than treating the five attempts in each session as independent.
    out={}
    for name,sub,field in [('acceptance',frame[frame.truth==1],'passed'),('far',frame[frame.truth==0],'passed'),
                           ('ocr',frame[frame.y>=0],'match')]:
        groups=sub.groupby('group')[field].agg(['sum','count']).to_numpy()
        item=dict(groups=len(groups),n=len(sub),ci95=None)
        if len(groups)>=2:
            draw=rng_for('bootstrap').integers(len(groups),size=(2000,len(groups)))
            values=groups[draw].sum(axis=1)
            item['ci95']=np.quantile(values[:,0]/values[:,1],[.025,.975]).tolist()
        out[name]=item
    return out

def metric_frame(cases,measured,decisions,temp):
    def record(c,m,d):
        y=c['y']
        return dict(group=c['group'],category=c['category'],source=c['cohort'],truth=c['truth'],
            review=c['review'],defect=c['defect'],target=KNOWN[c['t']] if c['t']>=0 else 'no_class',
            modifier=MAP[KNOWN[c['t']]][1] if c['t']>=0 else 'none',y=y,pred=m['pred'],top3=m['top3'],
            match=int(y==m['pred']),confidence=softmax(m['logits']/temp).max(),validity=m['validity'],
            global_label=c['global_valid'],proxy_v=c['v'] if c['v']>=0 else c['truth'],
            included=c['usable'],passed=int(d=='accepted'),outcome=d,
            snn=max([s['snn'] for s in m.get('pairs',[])] or [np.nan]))
    return pd.DataFrame([record(c,m,d) for c,m,d in zip(cases,measured,decisions)])

def summarize(tag,frame,cut):
    raw=frame[frame.review!='generated']
    eligible=raw[raw.included]
    scored=eligible[eligible.truth>=0]
    ocr=scored[scored.y>=0]
    expert=scored[scored.review=='independent']
    result=dict(real=rates(scored),end_to_end=rates(raw[raw.truth>=0]),intervals=intervals(scored),
                independent=rates(expert),independent_intervals=intervals(expert),
                outcomes=Counter(frame.outcome),excluded=int((~raw.included).sum()),
                validity_independent=binary_report(expert.global_label.astype(int),expert.validity,cut),
                validity_proxy=binary_report(scored.proxy_v,scored.validity,cut))
    for avg in ('macro','weighted'):
        p,r,f,_=precision_recall_fscore_support(ocr.y,ocr.pred,labels=list(range(59)),average=avg,zero_division=0)
        result[avg]=dict(precision=p,recall=r,f1=f)
    pc,rc,fc,support=precision_recall_fscore_support(ocr.y,ocr.pred,labels=list(range(60)),zero_division=0)
    result['ocr_by_observation']={label:dict(precision=pc[y],recall=rc[y],f1=fc[y],n=int(support[y]))
                                  for y,label in enumerate(LABELS)}
    result['calibration_ece']=float(sum(abs((a.match-a.confidence).sum()) for _,a in ocr.groupby(np.minimum(9,(ocr.confidence*10).astype(int))))/max(1,len(ocr)))
    pd.DataFrame(confusion_matrix(ocr.y,ocr.pred,labels=list(range(60))),index=LABELS,columns=LABELS).to_csv(REPORT/(tag+'_confusion.csv'))
    for key,base in [('target',scored),('modifier',scored),('defect',frame),('category',frame),('source',eligible),('review',eligible)]:
        values={k:rates(a) for k,a in base.groupby(key)}
        result[key]=values
        if key=='target':
            for k in KNOWN:values.setdefault(k,rates(scored.iloc[:0]))
            for k in KNOWN:
                values[k].update({'observed_'+key:v for key,v in result['ocr_by_observation'][k].items()})
            pd.DataFrame.from_dict(values,orient='index').to_csv(REPORT/(tag+'_classes.csv'),index_label='class')
    result['per_family_substitutions']={}
    for k,a in frame[(frame.category=='wrong_target') & (frame.y>=0)].groupby('target'):
        result['per_family_substitutions'][k]={LABELS[int(i)]:rates(group) for i,group in a.groupby('y')}
    result['embedding_similarity']={}
    for key,a in scored[scored.pred==scored.target.map(KNOWN.index)].groupby('truth'):
        v=a.snn.dropna().to_numpy()
        result['embedding_similarity'][str(key)]=dict(n=len(v),similarity=np.quantile(v,[.1,.5,.9]) if len(v) else None,
              distance=np.quantile(2*(1-v),[.1,.5,.9]) if len(v) else None)
    def goals(x):
        return {k:None if x[k] is None else bool(x[k]>=v) for k,v in [('top1',.98),('acceptance',.95),('rejection',.95)]}
    result['targets']=goals(result['real'])
    for key in ['far','frr']:
        rate=result['real'][key]
        result['targets'][key]=None if rate is None else bool(rate<=.05+1e-12)
    result['class_failures_or_unknown']=[k for k,x in result['target'].items() if not all(goals(x).values())]
    return result

def fit_temperature(cases,measured):
    pairs=[(m['logits'],c['y']) for c,m in zip(cases,measured) if c['usable'] and c['review']!='generated' and c['y']>=0]
    return temperature_fit(*zip(*pairs))

STANDARD=dict(snn=.2,ssim=.2,spatial=.2,topology=.2,curvature=.2)
LOCAL=dict(snn=.16,ssim=.14,spatial=.10,topology=.13,curvature=.12,local=.11,centerline=.1,body=.04,mark=.05,multiscale=.02,chamfer=.02,distance=.01)
def policy(stage,validity=.70,threshold=.64,zlimit=5.,component=.32,residual=.45,local_floor=.28,weights=None):
    return dict(stage=stage,raw_floor=.80,validity=validity,threshold=threshold,zlimit=zlimit,component=component,
        residual=residual,local_floor=local_floor,weights=weights or STANDARD,modifier=stage in 'DEF',
        structure=stage in 'EF',local=stage=='F',references=4)

def calibrate(cases,values):
    assert {c['split'] for c in cases}=={'validation'}
    eligible=[(c,m) for c,m in zip(cases,values) if c['usable'] and c['review']!='generated' and c['truth']>=0]
    truth=np.array([c['truth'] for c,m in eligible])
    assert set(truth)=={0,1}
    top=None
    for cut in (.35,.50,.70,.82):
        for similarity in (.56,.64,.72):
            for z,comp,res,tail in [(4.,.4,.30,.35),(6.,.25,.45,.22),(9.,.15,.55,.15)]:
                for weights in (STANDARD,LOCAL):
                    rule=policy('F',cut,similarity,z,comp,res,tail,weights)
                    ok=np.array([decision(c,m,rule)=='accepted' for c,m in eligible])
                    accept=ok[truth==1].mean();reject=1-ok[truth==0].mean()
                    utility=.5*min(accept,reject)+.25*(accept+reject)
                    rank=(utility,-abs(cut-.7)-abs(similarity-.64),weights==STANDARD)
                    if top is None or rank>top[0]:top=(rank,rule)
    return top[1],float(top[0][0])

def evidence_report(cases,values):
    # Paired on known, correctly identified real inputs to isolate the comparison technology.
    keys=['ssim','local','body','mark','multiscale','distance','chamfer','centerline','snn','topology','curvature']
    sub=[(c,m) for c,m in zip(cases,values) if c['review']!='generated' and c['truth']>=0 and c['usable'] and m['pred']==c['t']]
    result={}
    for k in keys:
        y=[c['truth'] for c,m in sub]
        x=[max(s[k] for s in m['pairs']) for c,m in sub]
        result[k]=binary_report(y,x,.64)
    timings=np.array([m['costs'] for m in values if 'costs' in m])
    if not len(timings):
        result['host_median_ms_per_pair']=None
        result['mobile_measured']=False
        return result
    result['host_median_ms_per_pair']=dict(zip(['ssim','tile_ssim','body_and_mark','second_scale','both_centerline','distance'],np.median(timings,axis=0)))
    result['mobile_measured']=False
    return result
