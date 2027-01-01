def group_folds(dev):
    from sklearn.model_selection import StratifiedGroupKFold
    if not FOLDS:return []
    ids=np.array([r['group'] for r in dev])
    labels=np.array([r['cohort'] for r in dev])
    maximum=min(FOLDS,min(len(set(ids[labels==key])) for key in sources))
    for n in range(maximum,1,-1):
        for seed in range(SEED,SEED+100):
            folds=list(StratifiedGroupKFold(n,shuffle=True,random_state=seed).split(ids,labels,ids))
            if all(len(set(labels[a]))==len(set(labels[b]))==2 and
                   len(set(ids[a][labels[a]=='primary']))>=4 for a,b in folds):return folds
    raise ValueError('Insufficient development groups for CV')

def cv_run(dev):
    result=[]
    assert all(r['split']!='test' for r in dev)
    for i,(a,b) in enumerate(group_folds(dev)):
        print(f'Preparing training profiles for fold {i+1} of {FOLDS}',flush=True)
        train=[dict(dev[j],split='train') for j in a]
        val=[dict(dev[j],split='validation') for j in b]
        profiles,_,_=training_profiles(train)
        weak_supervision(train,profiles) # No V7 teacher exposure to any fold holdout
        net,_=fit('fold_'+str(i),train,val,mining=True)
        metrics=fit_check(net.to(DEVICE),val)
        result.append(dict(fold=i,validation_sessions=sorted({r['session'] for r in val}),**metrics))
        del net
        dump(REPORT/'group_cv.json',result)
    print('Completed grouped development folds',len(result))
    return result

def train_plan(train,val):
    print('Preparing full training profiles and identifying difficult real errors',flush=True)
    baseline=old_bank()
    stats,marks,refs=training_profiles(train)
    negatives=weak_supervision(train,stats,baseline)
    summary=Counter(r['certainty'] for r in negatives)
    pd.DataFrame([{k:r.get(k) for k in ['id','t','y','v','weight','certainty','prior_pass','hard']} for r in train]).to_csv(
        PRIVATE/'training_supervision.csv',index=False)
    dump(REPORT/'training_labels.json',dict(weak_labels_scanned=summary,limited_smoke=SMOKE,
        usable_intended_negatives=sum(r['cohort']=='incorrect' and r['usable'] for r in train),
        weak_proxy_rule='Two deviations >2.5 scales. Exclude plausible alternative reading and disputed identity. No OCR label.',
        teacher_accepted=sum(r.get('prior_pass',False) for r in negatives)))
    trials={'B':(False,False,False),'C':(True,False,False)}
    if COMPARE_FOCAL:trials['C_focal']=(True,True,False)
    if AUX_MODIFIER:trials['C_aux']=(True,False,True)
    results={}
    for tag,options in trials.items():
        model,quality=fit(tag,train,val,*options)
        results[tag]=quality
        del model
    dump(REPORT/'training_trials.json',results)
    return baseline,stats,marks,refs,results

def restore(tag):
    net=Candidate(False)
    net.load_state_dict(torch.load(PRIVATE/tag/'best.pt',map_location='cpu',weights_only=True))
    return net.eval().to(DEVICE)

def reference_bank(net,refs,save=False):
    bank={}
    exported={}
    images=[r['ink'] for y in range(59) for r in refs[y]]
    vectors=forward_inks(net,images)[1]
    assert vectors.shape==(236,64) and np.allclose(np.linalg.norm(vectors,axis=1),1,atol=1e-5)
    for y,key in enumerate(KNOWN):
        bank[y]=[];exported[key]=[]
        for j,r in enumerate(refs[y]):
            z=vectors[4*y+j]
            bank[y].append((z,v8_shape(r['ink'])))
            if save:
                name=f'reference_templates/{key}/{j:02d}.png'
                (MODEL/name).parent.mkdir(exist_ok=True,parents=True)
                Image.fromarray(255-r['ink']).save(MODEL/name)
                exported[key].append(dict(image=name,embedding=z.tolist(),sha256=filehash(MODEL/name)))
    if save:dump(MODEL/'reference_embeddings.json',exported)
    return bank

def controls(rows,include_variants):
    cases=[]
    assert len(set(r['split'] for r in rows))==1
    for r in rows:
        kind=('ambiguous' if r['kind']=='uncertain' else 'unknown' if r['observed']=='no_class'
              else 'wrong_target' if r['global_valid']==1 and r['correct']==0
              else 'real_correct' if proxy(r)==1 else 'real_incorrect')
        cases.append(dict(r,category=kind,truth=proxy(r)))
    if SMOKE:
        # Exercise every class on both streams. Hold the final test closed.
        cases=[next(r for r in cases if r['t']==y and r['cohort']==source and r['usable'] and r['truth']!=-1)
               for y in range(59) for source in sources]
    if not include_variants:return cases
    for y in range(59):
        source=next(r for r in cases if r['t']==y and r['category']=='real_correct' and r['usable'])
        def add(ink,k,defect,truth,v=-1,label=-100,t=y):
            cases.append(dict(source,category=k,defect=defect,truth=truth,v=v,y=label,t=t,ink=ink,
                review='generated',certainty='synthetic',observed=None,global_valid=None,
                mark=modifier(ink),paths=[],id=source['id']+'-'+defect))
        for j in siblings[y]:
            add(source['ink'],'wrong_target','substitute_'+KNOWN[j],0,1,y,j)
        if SMOKE and y>2:continue
        for key,im,k in variants(source,cfg,rng_for('held',source['id'])):
            if k=='variation':add(im,k,key,1,1,y)
            elif k=='unrelated':add(im,'synthetic_unknown',key,0,0,59,-1)
            elif k=='structural' and _ink_graph(im)[1]!=_ink_graph(source['ink'])[1]:add(im,'synthetic_defect',key,0,0)
            else:add(im,'ambiguous',key,-1)
        pts=_frame(_physical(source),112)
        # Curvature stress tests are exploratory and carry no definitive supervision.
        longest=max(range(len(pts)),key=lambda i:len(pts[i]))
        p=_edit_resample(pts[longest],1.)
        if len(p)>16:
            for name,edit in [('zigzag_local',np.column_stack((np.zeros(len(p)),9*np.sin(np.arange(len(p))*.5)))),
                               ('hook_distortion',np.outer(np.linspace(0,1,len(p))**6,[23,-17]))]:
                seq=pts.copy();seq[longest]=p+edit
                add(_canonical(seq,cfg),'ambiguous',name,-1)
    return cases

def modifier_gate(m,profile):
    want=profile['expected']
    if want=='not_applicable':return None
    tag=m['tag']
    if m['count']>1 or (want=='none' and tag!='none'):return 'additional modifier'
    if tag=='none' and want!='none':return 'missing modifier'
    if tag!=want:return 'incorrect modifier'
    if want!='none':
        if want=='virama' and not m['cross']:return 'incorrect modifier'
        if not profile['ranges']:return 'uncertain drawing'
        if max(abs(m[k]-v['median'])/v['scale'] for k,v in profile['ranges'].items())>4:return 'uncertain drawing'
    return None

def compare_geometry(c,y,bank,stats,marks):
    shape=v8_shape(c['ink'])
    if shape is None:raise ValueError('Empty eligible input')
    dev={k:abs(shape['features'][k]-s['median'])/s['scale'] for k,s in stats[y].items()}
    scores=[];costs=[]
    for _,ref in bank[y]:
        metric,cost=region_scores(shape,ref)
        original=_descriptor_scores(dict(features=shape['original_features']),ref,stats[y])
        metric.update(original_topology=original['topology'],original_curvature=original['curvature'])
        metric.update(_descriptor_scores(shape,ref,stats[y]))
        scores.append(metric);costs.append(cost)
    return dict(mark_issue=modifier_gate(c['mark'],marks[y]),geometry=max(dev[k] for k in _GEOM_FLOORS),
                bend=max(dev[k] for k in dev if k not in _GEOM_FLOORS),
                pairs=scores,costs=np.mean(costs,axis=0))

def measure_case(c,h,bank,stats,marks,cache):
    logits,z,v=h
    assert np.isfinite(logits).all() and np.isfinite(v).all() and abs(np.linalg.norm(z)-1)<.001
    probs=softmax(logits)
    pred=int(probs.argmax())
    info=dict(pred=pred,prob=float(probs[pred]),validity=float(expit(v.item())),logits=logits,
              top3=c['y'] in np.argsort(-probs)[:3],pairs=[])
    if not c['usable'] or pred==59:return info
    # Geometry is diagnostic when stopped early. Never choose a label from the requested identity.
    key=(sha(c['ink'].tobytes()),pred,tuple(c['mark'].values()))
    if key not in cache:cache[key]=compare_geometry(c,pred,bank,stats,marks)
    info.update(cache[key])
    info['pairs']=[dict(metric,snn=float(np.clip(1-np.linalg.norm(z-ref)/2,0,1)))
                   for metric,(ref,_) in zip(info['pairs'],bank[pred])]
    return info

def measure(net,cases,bank,stats,marks,cache):
    heads=forward_inks(net,[r['ink'] for r in cases])
    return [measure_case(c,h,bank,stats,marks,cache) for c,h in zip(cases,zip(*heads))]

def decision(c,m,rule):
    if not c['usable']:return 'incomplete drawing'
    if m['pred']==59:return 'unknown character'
    if m['prob']<rule['raw_floor']:return 'low confidence'
    if c['t']>=0 and c['t']!=m['pred']:return 'wrong target'
    if m['validity']<rule['validity']:return 'structural defect'
    if rule['modifier'] and m['mark_issue']:return m['mark_issue']
    if rule['structure']:
        # Critical residuals must persist across all four references.
        if all(s['missing_fraction']>rule['residual'] for s in m['pairs']):return 'incomplete drawing'
        if m['geometry']>rule['zlimit'] or m['bend']>rule['zlimit']:return 'uncertain drawing'
    for pair in m['pairs']:
        if rule['structure'] and min(pair['topology'],pair['curvature'])<rule['component']:continue
        if rule['local'] and min(pair['local'],pair['centerline'])<rule['local_floor']:continue
        def component(k):
            if not rule['structure'] and k in ('topology','curvature'):return pair['original_'+k]
            return pair[k]
        if sum(w*component(k) for k,w in rule['weights'].items())>=rule['threshold']:return 'accepted'
    return 'uncertain drawing'
