def evaluation_cases(rows,cfg):
    cases=[]
    for r in rows:
        if r['split'] not in ('validation','diagnostic','external','fold_eval'):continue
        cases.append(dict(id=r['id'],split=r['split'],group=r['group'],writer=r['writer'],y=r['y'],
                          kind=r['kind'],subtype=r.get('defect') or 'original',ink=r['ink'],usable=r['usable']))
    # Select by stable ID before inference. Never select anchors by success.
    for split in ['validation','diagnostic','external','fold_eval']:
        for y in range(59):
            pool=sorted([r for r in originals(rows,split) if r['y']==y and r['usable']],key=lambda r:r['id'])
            if not pool:continue
            anchor=pool[0]
            for name,ink,kind in variants(anchor,cfg,rng_for('suite',anchor['id'])):
                if SMOKE and (split not in ('validation','fold_eval') or name not in
                        ('thin','thick','major_stroke_break','extra_crossing','extra_straight_line','scribbles')):
                    continue
                cases.append(dict(id=anchor['id'],group=anchor['group'],writer=anchor['writer'],split=split,
                      y=59 if kind=='unrelated' else y,kind='synthetic_unrelated' if kind=='unrelated' else kind,
                      subtype=name,ink=ink,usable=np.count_nonzero(ink>30)>=10))
    digest=fingerprint([(c['id'],c['split'],c['kind'],c['subtype'],c['y'],
                         hashlib.sha256(c['ink'].tobytes()).hexdigest()) for c in cases])
    return cases,digest

def lite_heads(interpreter,indices,ink):
    interpreter.set_tensor(interpreter.get_input_details()[0]['index'],batch_tensor([ink]).numpy())
    interpreter.invoke()
    return tuple(interpreter.get_tensor(indices[k])[0].copy() for k in ('class_logits','embedding','validity_logit'))

def score_case(case,heads,bank,profiles,legacy=False):
    logits,z,v=heads
    p=torch.as_tensor(logits).softmax(0).numpy()
    raw=float(torch.as_tensor(v).sigmoid().item())
    top=int(p.argmax())
    y=case['y']
    candidate=y if y<59 else top
    query=prepare_shape(case['ink'])
    scores=[]
    if candidate<59 and query is not None:
        for i,(ref,shape) in enumerate(bank[candidate]):
            start=time.perf_counter()
            metrics=compare_shape(query,shape,candidate,profiles,legacy=legacy)
            metrics.update(index=i,snn=float(np.clip(1-np.linalg.norm(z-ref)/2,0,1)),
                           cost_ms=(time.perf_counter()-start)*1000)
            scores.append(metrics)
    # Reference scoring on wrong predictions is diagnostic. It cannot change the OCR decision.
    return dict(**case,pred=top,confidence=float(p[top]),validity=raw,top3=y in np.argsort(-p)[:3],
                logits=logits,z=z,scores=scores,features=query['features'] if query else {})

def predict_cases(cases,model,bank,profiles,lite=None):
    if lite:
        heads=[lite_heads(*lite,c['ink']) for c in tqdm(cases,desc='V6 FP32')]
    else:
        heads=list(zip(*forward_inks(model,[c['ink'] for c in cases])))
    return [score_case(c,h,bank,profiles,bool(lite)) for c,h in tqdm(zip(cases,heads),total=len(cases),desc='Geometry')]

def early(r):
    return bool(r['usable'] and r['pred']<59 and r['confidence']>=.8 and (r['y']==59 or r['pred']==r['y']))

def mix_score(s,weights):
    return sum(s[k]*a for k,a in weights.items())

def assess(r,policy,n=4):
    if not early(r) or r['validity']<policy['validity']:return False
    for s in r['scores'][:n]:
        if any(s[k]>limit for k,limit in policy.get('limits',{}).items()):continue
        if mix_score(s,policy['weights'])>=policy['threshold']:return True
    return False

def method_grid():
    schemes={'snn':['snn'],'ssim':['ssim'],'snn_ssim':['snn','ssim'],
            'spatial':['snn','ssim','spatial'],'without_topology':['snn','ssim','spatial','curvature'],
            'without_curvature':['snn','ssim','spatial','topology'],
            'standard':['snn','ssim','spatial','topology','curvature']}
    if VARIANT=='B':
        base=['snn','msssim','spatial','topology','curvature','chamfer']
        schemes.update(enhanced=base,standard_ssim=[k if k!='msssim' else 'ssim' for k in base],
            without_chamfer=base[:-1],without_topology=[k for k in base if k!='topology'],
            without_curvature=[k for k in base if k!='curvature'],
            distance_assisted=base+['distance'])
    return schemes

def calibrate(results):
    # No evaluation or diagnostic row can affect this grid or the tie-break.
    val=[r for r in results if r['split']=='validation' and r['kind'] in
                     ('reviewed_valid','provisional','reviewed_invalid','structural','unrelated','synthetic_unrelated')]
    positive=np.array([r['kind'] in ('provisional','reviewed_valid') for r in val])
    neg=np.array([r['kind'] in ('reviewed_invalid','structural') for r in val])
    if not positive.any() or not neg.any():raise ValueError('Calibration needs prompts and recognizable controls')
    floor=np.array([early(r) for r in val])
    validity=np.array([r['validity'] for r in val])
    records=[]
    policies={}
    for method,keys in method_grid().items():
        best=None
        for multiplier in (1,2):
            denom=sum(multiplier if k=='snn' else 1 for k in keys)
            weights={k:(multiplier if k=='snn' else 1)/denom for k in keys}
            scores=np.array([max((mix_score(s,weights) for s in r['scores'][:4]),default=-1.) for r in val])
            for gate in [.85,.70,.55]:
                for threshold in [.76,.82,.88,.70,.64]:
                    passed=floor&(validity>=gate)&(scores>=threshold)
                    hit=float(passed[positive].mean())
                    bad=float(passed[neg].mean())
                    utility=hit-2*bad
                    records.append(dict(method=method,snn_multiplier=multiplier,threshold=threshold,validity=gate,
                                        positives=int(positive.sum()),negatives=int(neg.sum()),acceptance=hit,
                                        structural_admission=bad,utility=utility))
                    key=(utility,-bad)
                    if best is None or key>best:
                        best=key
                        policies[method]=dict(weights=weights,validity=gate,threshold=threshold,utility=utility)
    pd.DataFrame(records).to_csv(REPORT/'calibration_results.csv',index=False)
    eligible=['standard','spatial'] if VARIANT=='A' else ['enhanced','standard','without_chamfer','spatial']
    choice=max(eligible,key=lambda k:policies[k]['utility'])
    rule=policies[choice]
    dump(MODEL/'similarity_policy.json',dict(raw_ocr_floor=.8,reference_count=4,method=choice,selected=rule,
        alternatives=policies,snn='clip(1 - Euclidean distance of unit embeddings / 2,0,1)',
        gate='Usable input AND supported top label AND raw probability >= 0.80 AND target if supplied AND sigmoid validity >= gate AND any one reference weighted sum >= threshold.',
        calibration='Validation only. Original admission minus twice recognizable defect admission. Prefer lower defect admission then first in declared grid. Unknown controls reported separately.',
        informative=bool(floor[positive].any()),approved_for_production=False))
    return rule,policies
