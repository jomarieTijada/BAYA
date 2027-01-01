def training_profiles(train):
    assert all(r['split']=='train' for r in train)
    positive=[r for r in train if r['usable'] and r['v']==1 and r['y'] in range(59)]
    clean=[r for r in positive if not {'complexity','clipped','near','stroke_geometry'}.intersection(r['flags'])]
    global _edit_gallery
    _edit_gallery=_centroid_fit([r['ink'] for r in clean],np.array([r['y'] for r in clean]),len(clean))[1:]
    profiles={};marks={};refs={}
    for y,label in enumerate(KNOWN):
        pool=[r for r in clean if r['y']==y]
        if SMOKE:pool=pool[:10]
        assert len({r['group'] for r in pool})>=2,(label,'insufficient profile groups')
        feats=[v8_shape(r['ink'])['features'] for r in pool]
        def robust(values,floor):
            median=float(np.median(values));mad=float(np.median(np.abs(np.array(values)-median)))
            return dict(median=median,scale=max(1.4826*mad,floor*(1+1/np.sqrt(len(set(r['group'] for r in pool))))))
        profiles[y]={k:robust([f[k] for f in feats],_feature_floor(k)) for k in feats[0]}
        assert set(_GEOM_FLOORS)<=profiles[y].keys() and {'local_turn','reversal','hook'}<=profiles[y].keys()
        detected=[r['mark'] for r in pool if r['mark']['tag']==MAP[label][1]]
        marks[y]=dict(expected=MAP[label][1],n=len(pool),support=len(detected),groups=len(set(r['group'] for r in pool)),
            evidence=Counter(r['mark']['tag'] for r in pool),
            ranges={k:robust([d[k] for d in detected],f) for k,f in [('dx',.12),('dy',.12),('area',.04),('span',.08)]} if detected else {})
        for r in pool:r['valid']=True
        refs[y]=pool
    bank=select_templates([r for pool in refs.values() for r in pool],4)
    assert set(bank)==set(marks)==set(profiles)==set(range(59))
    return profiles,marks,bank

def old_bank():
    if not COMPANION:return None
    model=Candidate(False)
    model.load_state_dict(torch.load(io.BytesIO(prior_files['best_model.pt']),map_location='cpu',weights_only=True))
    model.eval()
    st,cu=prior('structural_profiles'),prior('curvature_profiles')
    stats={y:{**st[k]['features'],**cu[k]['features']} for y,k in enumerate(KNOWN)}
    refs=prior('reference_embeddings')
    bank={y:[(np.array(r['embedding'],np.float32),prepare_shape(255-np.asarray(Image.open(io.BytesIO(prior_files[r['image']]))))) for r in refs[k]] for y,k in enumerate(KNOWN)}
    return model,bank,stats,prior('similarity_policy')['selected']

def baseline_score(c,h,baseline):
    _,bank,stats,rule=baseline
    logits,z,v=h
    prob=softmax(logits)
    pred=int(prob.argmax())
    valid=float(expit(v.item()))
    if pred==59:return 'unknown character',0.
    if prob[pred]<.80:return 'low confidence',0.
    if c['t']>=0 and pred!=c['t']:return 'wrong target',0.
    if valid<rule['validity']:return 'structural defect',0.
    a=prepare_shape(c['ink'])
    scores=[]
    for e,b in bank[pred]:
        metric=compare_shape(a,b,pred,stats)
        metric['snn']=np.clip(1-np.linalg.norm(z-e)/2,0,1)
        scores.append(sum(w*metric[k] for k,w in rule['weights'].items()))
    return ('accepted' if max(scores)>=rule['threshold'] else 'uncertain drawing'),float(max(scores))

def weak_supervision(train,profiles,teacher=None):
    # No expert identity is inferred from a model prediction. Ambiguous negatives never form pairs.
    assert all(r['split']=='train' for r in train)
    neg=[r for r in train if r['kind']=='real_negative' and r['usable']]
    if SMOKE:neg=neg[:64]
    teacher_heads=[None]*len(neg)
    if teacher and neg:
        teacher[0].to(DEVICE)
        teacher_heads=list(zip(*forward_inks(teacher[0],[r['ink'] for r in neg])))
        teacher[0].cpu()
    for r,h in zip(neg,teacher_heads):
        t=r['t']
        stats=profiles[t]
        f=v8_shape(r['ink'])['features']
        deviations={k:abs(f[k]-s['median'])/s['scale'] for k,s in stats.items()}
        # Single anomalous features are insufficient for weak global supervision.
        outlier=sum(v>2.5 for v in deviations.values())>=2
        expected=MAP[KNOWN[t]][1]
        plausible_alternative=expected!='not_applicable' and r['mark']['tag']!=expected and r['mark']['count']<=1
        r['hard']=1.
        if h is not None:
            p=softmax(h[0]);pred=int(p.argmax())
            if pred<59 and pred!=t and p[pred]>=.65:plausible_alternative=True
            sim=max(1-np.linalg.norm(h[1]-e)/2 for e,_ in teacher[1][t])
            decision,_=baseline_score(r,h,teacher)
            r['prior_pass']=decision=='accepted'
            r['hard']=1.+2*r['prior_pass']+float(p[t]) + float(sim)
        if plausible_alternative or not outlier:continue
        r.update(v=0,weight=.45 if r['review']=='curator_reject' else .25,certainty='weak_malformed')
    print('Training proxies only',Counter(r['certainty'] for r in neg))
    return neg
