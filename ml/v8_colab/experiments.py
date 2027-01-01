def evaluate_a(cases,baseline,tag):
    if baseline is None:return {'status':'NOT TESTED','reason':'No V7A companion supplied'}
    model=baseline[0].to(DEVICE)
    heads=forward_inks(model,[c['ink'] for c in cases])
    model.cpu()
    results=[];outcomes=[]
    for c,h in zip(cases,zip(*heads)):
        outcome=baseline_score(c,h,baseline)[0] if c['usable'] else 'incomplete drawing'
        results.append(dict(pred=int(h[0].argmax()),logits=h[0],validity=expit(h[2].item()),
                            top3=c['y'] in np.argsort(-h[0])[:3]))
        outcomes.append(outcome)
    return summarize(tag,metric_frame(cases,results,outcomes,prior('confidence_calibration')['temperature']),baseline[3]['validity'])

def summary_for(cases,values,rule,temperature,tag):
    outcomes=[decision(c,m,rule) for c,m in zip(cases,values)]
    frame=metric_frame(cases,values,outcomes,temperature)
    return summarize(tag,frame,rule['validity'])

def experiments(cases,baseline,stats,marks,refs,trials):
    assert {r['split'] for r in cases}=={'validation'}
    cache={};selections={};reports={'A':evaluate_a(cases,baseline,'validation_A')}
    for tag in trials:
        model=restore(tag)
        bank=reference_bank(model,refs)
        values=measure(model,cases,bank,stats,marks,cache)
        temp=fit_temperature(cases,values)
        for stage in ('CDE' if tag=='C' else 'B' if tag=='B' else []):
            reports[stage]=summary_for(cases,values,policy(stage),temp['temperature'],'validation_'+stage)
        if tag=='C':dump(REPORT/'supplementary_similarity.json',evidence_report(cases,values))
        rule,utility=calibrate(cases,values)
        selections[tag]=dict(rule=rule,utility=utility,temperature=temp)
        reports['F_'+tag]=summary_for(cases,values,rule,temp['temperature'],'validation_F_'+tag)
        del model
    # Main staged ablation F uses C weights. Deployment research always keeps all verification stages.
    reports['F']=reports['F_C']
    winner=max(selections,key=lambda tag:selections[tag]['utility']-.002*int(tag not in ('B','C')))
    frozen=dict(training=winner,**selections[winner],run=RUN_NAME,identity=fingerprint(identity),selection_set='validation',
                model_hash=filehash(PRIVATE/winner/'best.pt'),references=fingerprint({k:[r['id'] for r in v] for k,v in refs.items()}),
                cv_completed=len(cv_results),smoke=SMOKE)
    freeze=MODEL/'frozen_candidate.json'
    if freeze.exists() and json.loads(freeze.read_bytes())!=json.loads(json.dumps(frozen)):
        raise RuntimeError('A different candidate was already frozen for this run')
    dump(freeze,frozen)
    dump(REPORT/'ablation_validation.json',reports)
    print('Frozen',winner,'validation utility',frozen['utility'])
    print(pd.DataFrame({k:r.get('real',{}) for k,r in reports.items()}).T)
    return frozen,reports

def holdout(rows,frozen,baseline,stats,marks,refs,validation):
    assert json.loads((MODEL/'frozen_candidate.json').read_bytes())['identity']==fingerprint(identity)
    tag=frozen['training']
    assert filehash(PRIVATE/tag/'best.pt')==frozen['model_hash']
    model=restore(tag)
    bank=reference_bank(model,refs,True)
    if SMOKE:
        cases=validation
        print('Smoke mode uses validation probes. No final test evaluation.')
        reports={'status':'NOT TESTED','reason':'Smoke run'}
    else:
        cases=controls([r for r in rows if r['split']=='test'],True)
        assert not {r['group'] for r in dev}&{r['group'] for r in cases}
        reports={'A':evaluate_a(cases,baseline,'test_A')}
    values=measure(model,cases,bank,stats,marks,{})
    label='smoke_validation' if SMOKE else 'test_V8'
    reports[label]=summary_for(cases,values,frozen['rule'],frozen['temperature']['temperature'],label)
    shutil.copyfile(REPORT/(label+'_classes.csv'),REPORT/'per_class_metrics.csv')
    print(label,reports[label]['real'],reports[label]['targets'])
    dump(REPORT/'evaluation_report.json',reports)
    return model,bank,cases,values,reports
