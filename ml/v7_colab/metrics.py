POS={'reviewed_valid','provisional','variation'}
NEG={'reviewed_invalid','structural','unrelated','synthetic_unrelated'}

def objectives(cohorts):
    reviewed={g['kind']:g for g in cohorts if g['split']=='validation'}
    if not {'reviewed_valid','reviewed_invalid'}<=reviewed.keys():
        return ('Unavailable. Testing 95% valid admission and at most 5% invalid admission '
                'requires both reviewed populations. Prompts and synthetic edits cannot establish these targets.')
    statements=[]
    for key in ['reviewed_valid','reviewed_invalid']:
        g=reviewed[key]
        good=g['acceptance']>=.95 if key=='reviewed_valid' else g['acceptance']<=.05
        result='met' if good else 'missed'
        statements.append(f"{key.replace('_',' ')} target {result} with {g['accepted']}/{g['n']} accepted.")
    return 'Validation only. '+' '.join(statements)+' Inspect rejection stages and subtype counts before attributing a cause.'

def scored_frame(results,rule):
    out=[]
    for r in results:
        best=max(r['scores'][:4],key=lambda s:mix_score(s,rule['weights']),default={})
        out.append({**{k:r[k] for k in ('id','group','writer','split','kind','subtype','y','pred','confidence','validity','usable','top3')},
                    'calibrated_confidence':r.get('calibrated_confidence',r['confidence']),
                    'accepted':assess(r,rule),'match':r['y']==r['pred'],'eligible_ocr':early(r),
                    'predicted':DISPLAY[r['pred']],'label':DISPLAY[r['y']],**best})
    return pd.DataFrame(out)

def writer_interval(g):
    if g.writer.isna().any() or g.writer.nunique()<5:return None
    counts=g.groupby('writer').accepted.agg(['sum','count']).to_numpy()
    draws=rng_for('writer-bootstrap').integers(len(counts),size=(2000,len(counts)))
    totals=counts[draws].sum(axis=1)
    return np.quantile(totals[:,0]/totals[:,1],[.025,.975]).tolist()

def summarize_metrics(frame,name):
    classes,metrics,mats=[],[],[]
    for (split,kind),g in frame.groupby(['split','kind']):
        scored=kind not in ('structural','ambiguous')
        known=sorted(set(g.y))
        n=len(g)
        p,r,f,s=precision_recall_fscore_support(g.y,g.pred,labels=known,zero_division=0)
        entry=dict(split=split,kind=kind,n=n,accepted=int(g.accepted.sum()),acceptance=float(g.accepted.mean()),
                   writer_interval=writer_interval(g),eligible=int(g.usable.sum()),
                   error_rejection=float(1-g.accepted.mean()) if kind in POS else None,
                   error_admission=float(g.accepted.mean()) if kind in NEG else None,
                   rejection=float(1-g.accepted.mean()),top1=float(g.match.mean()) if scored else None,
                   top3=float(g.top3.mean()) if scored else None,
                   macro_f1=float(f.mean()) if scored else None,weighted_f1=float(np.average(f,weights=s)) if scored else None,
                   macro_precision=float(p.mean()) if scored else None,macro_recall=float(r.mean()) if scored else None)
        if scored:
            mod=lambda t:MAP[LABELS[t]][1]
            eligible=g[g.y!=59]
            entry['modifier_n']=len(eligible)
            entry['modifier_accuracy']=float((eligible.y.map(mod)==eligible.pred.map(mod)).mean()) if len(eligible) else None
            m=confusion_matrix(g.y,g.pred,labels=np.arange(60))
            norm=m/np.maximum(1,m.sum(axis=1,keepdims=True))
            for idx,y in enumerate(known):
                sub=g[g.y==y]
                classes.append(dict(split=split,kind=kind,label=DISPLAY[y],n=len(sub),accuracy=sub.match.mean(),
                                   top3=sub.top3.mean(),precision=float(p[idx]) if m[:,y].sum() else None,
                                   recall=r[idx],f1=f[idx],accepted=int(sub.accepted.sum())))
                for predicted in range(60):
                    mats.append((split,kind,DISPLAY[y],DISPLAY[predicted],int(m[y,predicted]),norm[y,predicted]))
        metrics.append(entry)
    # Binary precision needs an explicit mix. Report each negative source separately.
    binary=[]
    for split,d in frame.groupby('split'):
        for kind in ('unrelated','synthetic_unrelated'):
            unk=d[d.kind==kind]
            if unk.empty:continue
            for positive in ('provisional','reviewed_valid'):
                pos=d[d.kind==positive]
                if pos.empty:continue
                tp=int((unk.pred==59).sum())
                denom=tp+int((pos.pred==59).sum())
                binary.append(dict(split=split,controls=kind,positive=positive,positive_n=len(pos),unknown_n=len(unk),
                                   predicted_unknown=denom,true_unknown=tp,precision=tp/denom if denom else None,recall=tp/len(unk)))
    dump(REPORT/(name+'ocr_metrics.json'),dict(cohorts=metrics,no_class=binary,
         absent_cohorts='Unavailable. No eligible evidence.',macro_rule='Support-bearing labels, zero for never predicted classes. Individual undefined precision left empty.'))
    pd.DataFrame(classes).to_csv(REPORT/(name+'per_class_metrics.csv'),index=False)
    pd.DataFrame(mats,columns=['split','kind','actual','predicted','n','row_fraction']).to_csv(REPORT/(name+'confusion.csv'),index=False)
    return metrics

def method_report(results,policies,sizes):
    groups=defaultdict(list)
    for r in results:groups[r['split'],r['kind']].append(r)
    out=[]
    for (split,kind),g in groups.items():
        for k in sizes:
            for method,p in policies.items():
                count=sum(assess(r,p,k) for r in g)
                costs=[sum(s['cost_ms'] for s in r['scores'][:k]) for r in g if r['scores']]
                out.append(dict(split=split,kind=kind,references=k,method=method,n=len(g),accepted=count,
                    acceptance=count/len(g),compared_n=len(costs),median_compare_ms=np.median(costs) if costs else None,
                    p95_compare_ms=np.percentile(costs,95) if costs else None,bank_payload_bytes=k*59*(160*160+64*4)))
        for label,check in [('usable',lambda r:r['usable']),
                            ('known_prediction',lambda r:r['usable'] and r['pred']<59),
                            ('raw_floor',lambda r:r['usable'] and r['pred']<59 and r['confidence']>=.8),
                            ('ocr',early),('validity_only',lambda r:early(r) and r['validity']>=.85)]:
            count=sum(check(r) for r in g)
            out.append(dict(split=split,kind=kind,references=0,method=label,n=len(g),accepted=count,acceptance=count/len(g)))
    pd.DataFrame(out).to_csv(REPORT/'method_comparison.csv',index=False)

def performance_plots(frame):
    frame.to_csv(PRIVATE/'individual_predictions.csv',index=False)
    g=frame[(frame.split=='validation')&frame.kind.isin(['provisional','reviewed_valid'])]
    m=confusion_matrix(g.y,g.pred,labels=np.arange(60))
    for name,a in [('confusion_matrix',m),('normalized_confusion_matrix',m/np.maximum(m.sum(1,keepdims=True),1))]:
        fig,ax=plt.subplots(figsize=(14,13))
        image=ax.imshow(a,cmap='Blues')
        ax.set_xticks(range(60),DISPLAY,rotation=90,fontsize=8)
        ax.set_yticks(range(60),DISPLAY,fontsize=8)
        ax.set(xlabel='Predicted class',ylabel='Observed class or provisional prompt',
               title=f'{RUN_TITLE} · validation originals (n={len(g)}) · '+name.replace('_',' '))
        fig.colorbar(image,ax=ax,shrink=.65)
        figure(REPORT/(name+'.png'))
    p,r,f,_=precision_recall_fscore_support(g.y,g.pred,labels=range(59),zero_division=0)
    fig,ax=plt.subplots(figsize=(15,4))
    ax.imshow(np.stack((p,r,f)),vmin=0,vmax=1,cmap='viridis',aspect='auto')
    ax.set_xticks(range(59),DISPLAY[:-1],rotation=90,fontsize=8)
    ax.set_yticks(range(3),['Precision','Recall','F1'])
    ax.set_title(f'{RUN_TITLE} · validation, absent predictions drawn at zero')
    fig.colorbar(ax.images[0],ax=ax)
    figure(REPORT/'class_metrics.png')
    bins=[]
    for (split,kind),part in frame[frame.kind.isin(POS)].groupby(['split','kind']):
        for col in ['confidence','calibrated_confidence']:
            for i,sub in part.groupby(np.minimum(9,(part[col]*10).astype(int))):
                bins.append(dict(split=split,kind=kind,scale=col,lower=i/10,n=len(sub),confidence=sub[col].mean(),accuracy=sub.match.mean()))
    reliability=pd.DataFrame(bins)
    reliability.to_csv(REPORT/'reliability.csv',index=False)
    fig,axes=plt.subplots(2,2,figsize=(12,9),layout='constrained')
    for (kind,scale),sub in reliability[reliability.split=='validation'].groupby(['kind','scale']):
        axes[0,0].plot(sub.confidence,sub.accuracy,'o-',label=kind+' '+scale)
    axes[0,0].plot([0,1],[0,1],ls=':',color='grey')
    axes[0,0].set(xlabel='Confidence',ylabel='Identity match fraction',title='Validation reliability · nonempty bins')
    for ax,metric in zip(axes.flat[1:],('snn','ssim','validity')):
        for kind,h in frame[frame.split=='validation'].groupby('kind'):
            data=h[metric].dropna()
            if len(data):ax.hist(data,np.linspace(0,1,21),histtype='step',lw=1.8,label=f'{kind} ({len(data)})')
        ax.set(xlabel=metric.upper(),ylabel='Count',title='Validation scores')
    for ax in axes.flat:ax.legend(fontsize=7)
    figure(REPORT/'reliability_and_scores.png')

def robustness(results,frame):
    base={r['id']:i for i,r in enumerate(results) if r['subtype']=='original'}
    out=[]
    for i,row in enumerate(results):
        if row['id'] not in base or row['subtype']=='original':continue
        j=base[row['id']]
        original=results[j]
        a,b=frame.iloc[j],frame.iloc[i]
        out.append(dict(id=row['id'],split=row['split'],kind=row['kind'],subtype=row['subtype'],label=DISPLAY[original['y']],
             confidence_delta=b.confidence-a.confidence,gain=int(b.accepted and not a.accepted),
             loss=int(a.accepted and not b.accepted),accuracy_delta=int(b.match)-int(a.match) if row['kind']=='variation' else None,
             embedding_l2=np.linalg.norm(row['z']-original['z']),ssim_delta=b.ssim-a.ssim,
             curvature_delta=b.curvature-a.curvature,topology_delta=b.topology-a.topology,
             endpoints_delta=row['features'].get('endpoints',0)-original['features'].get('endpoints',0)))
    diffs=pd.DataFrame(out)
    diffs['n']=1
    diffs.to_csv(PRIVATE/'paired_changes.csv',index=False)
    keys=['split','kind','subtype']
    agg={k:'mean' for k in diffs if k not in keys+['id','label','n','gain','loss']}
    diffs.groupby(keys).agg(dict(agg,n='sum',gain='sum',loss='sum')).reset_index().to_csv(REPORT/'robustness_results.csv',index=False)
    rates=frame.groupby(['split','kind','subtype']).agg(n=('match','size'),accepted=('accepted','sum'),
                   admission=('accepted','mean'),ocr_match=('match','sum')).reset_index()
    rates.to_csv(REPORT/'subtype_comparison.csv',index=False)
    heat=diffs[diffs.split=='validation'].pivot_table(index='label',columns='subtype',values='loss').reindex(DISPLAY[:-1])
    fig,ax=plt.subplots(figsize=(12,12))
    image=ax.imshow(heat,cmap='Oranges',vmin=0,vmax=1,aspect='auto')
    ax.set_facecolor('#d6dde2')
    ax.set_yticks(range(len(heat)),heat.index,fontsize=8)
    ax.set_xticks(range(len(heat.columns)),heat.columns,rotation=70,ha='right')
    ax.set_title(RUN_TITLE+' · lost acceptance vs anchor, grey = unavailable')
    fig.colorbar(image,ax=ax,shrink=.6)
    figure(REPORT/'robustness.png')
    controls=rates[(rates.split=='validation')&rates.kind.isin(NEG)]
    fig,ax=plt.subplots(figsize=(9,6))
    ax.barh([f'{r.subtype} ({r.n})' for r in controls.itertuples()],1-controls.admission,color='#186c77')
    ax.set(xlabel='Rejection fraction',xlim=(0,1),title=RUN_TITLE+' · validation controls')
    figure(REPORT/'defects.png')
    fig,axes=plt.subplots(2,5,figsize=(11,5),squeeze=False)
    for row,(title,mask) in enumerate([('Admitted control',frame.kind.isin(NEG)&frame.accepted),
                                      ('Rejected prompt',frame.kind.isin(POS)&~frame.accepted)]):
        for ax in axes[row]:ax.axis('off')
        for ax,i in zip(axes[row],frame[mask].index[:5]):
            ax.imshow(results[i]['ink'],cmap='gray_r')
            ax.set_title(DISPLAY[results[i]['y']]+' · '+results[i]['kind'],fontsize=8)
        if not mask.any():axes[row,0].text(.1,.5,'None observed')
        axes[row,0].text(-.22,.5,title,rotation=90,transform=axes[row,0].transAxes,ha='center')
    figure(FIG/'error_examples.png')
