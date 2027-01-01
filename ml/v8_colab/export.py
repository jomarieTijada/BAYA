def write_contract(frozen,profiles,marks):
    assert set(profiles)==set(marks)==set(range(59))
    for k,filename in [('best','best_model.pt'),('final','final_model.pt')]:
        shutil.copyfile(PRIVATE/frozen['training']/(k+'.pt'),MODEL/filename)
    dump(MODEL/'preprocessing.json',cfg)
    dump(MODEL/'confidence_calibration.json',frozen['temperature'])
    dump(MODEL/'similarity_policy.json',frozen['rule'])
    dump(MODEL/'labels.json',dict(classes=LABELS,display=DISPLAY,families=MAP,excluded=ALIASES))
    for topology,name in [(True,'structural'),(False,'curvature')]:
        dump(MODEL/(name+'_profiles.json'),{key:{k:s for k,s in profiles[y].items() if (k in _GEOM_FLOORS)==topology}
                                            for y,key in enumerate(KNOWN)})
    dump(MODEL/'modifier_profiles.json',{key:marks[y] for y,key in enumerate(KNOWN)})
    (MODEL/'reference_runtime.py').write_text(RUNTIME_SOURCE,encoding='utf8')
    dump(MODEL/'structural_feature_config.json',dict(implementation='reference_runtime.py',
        implementation_sha256=filehash(MODEL/'reference_runtime.py'),geometry_floors=_GEOM_FLOORS,
        registration='integer translation, shared for all regions of a pair',ink_threshold=30,tiles=[32,32],
        local_quantile=.10,centerline_quantile=.95,curvature_smoothing=[1.6,4.],arc_step='scale/80',
        modifier_z_limit=4,similarity='1 - Euclidean distance / 2 on unit vectors',
        decision='One reference must clear every pair gate. Only accepted earns credit.',
        policy_file='similarity_policy.json',bank='reference_embeddings.json'))
    path=MODEL/'model_contract.json'
    contract=json.loads(path.read_bytes())
    contract.update(revision=8,training_only=['prompt compatibility']+(['modifier type'] if frozen['training']=='C_aux' else []),
        expected_input='Optional target key checked AFTER independent OCR. No target tensor.',
        external_runtime='reference_runtime.py',reference_format='PNG black on white. Decode 255-L without re-centering.',
        inference_checkpoint='best_model.pt',credit_only='accepted')
    dump(path,contract)

def test_policy(rt,rule):
    # Logic fixtures isolate individual gates even when a smoke model predicts only low confidence.
    checks=Counter()
    def check(c,m,outcome):
        assert decision(c,m,rule)==rt['decision'](c,m,rule)==outcome
        checks[outcome]+=1
    pair={k:1. for k in set(STANDARD)|set(LOCAL)}
    pair['missing_fraction']=0.
    for y,label in enumerate(KNOWN):
        c=dict(t=y,usable=True)
        m=dict(pred=y,prob=1.,validity=1.,mark_issue=None,bend=0.,geometry=0.,pairs=[pair]*4)
        check(c,m,'accepted')
        check(dict(c,usable=False),m,'incomplete drawing')
        check(c,dict(m,pred=59),'unknown character')
        check(c,dict(m,prob=.7999),'low confidence')
        check(c,dict(m,pred=(y+1)%59),'wrong target')
        check(c,dict(m,validity=.01),'structural defect')
        check(c,dict(m,geometry=20.),'uncertain drawing')
        check(c,dict(m,bend=20.),'uncertain drawing')
        check(c,dict(m,pairs=[dict(pair,missing_fraction=.9)]*4),'incomplete drawing')
        # Perfect embedding cannot combine topology from one match with curvature from another.
        check(c,dict(m,pairs=[dict(pair,topology=0.),dict(pair,curvature=0.),dict(pair,local=0.),dict(pair,centerline=0.)]),'uncertain drawing')
        expected=MAP[label][1]
        if expected=='not_applicable':continue
        for tag in ['above','below','virama','none','duplicate']:
            if tag==expected:continue
            observed=dict(count=2 if tag=='duplicate' else int(tag!='none'),tag=tag,cross=tag=='virama')
            outcome=('additional modifier' if tag=='duplicate' or expected=='none' else
                     'missing modifier' if tag=='none' else 'incorrect modifier')
            issue=rt['modifier_gate'](observed,dict(expected=expected))
            assert issue==outcome
            check(c,dict(m,mark_issue=issue),outcome)
    # Isolate the raster/vector detector with a single connected test body and controlled marks.
    body=np.array([[32.,44.],[115.,44.],[115.,111.],[32.,111.]])
    dot=lambda y:np.array([[75.,float(y)]])
    cross=[np.array([[65.,134.],[85.,134.]]),np.array([[75.,124.],[75.,144.]])]
    fixtures={'above':[dot(20)],'below':[dot(134)],'virama':cross,'none':[],'duplicate':[dot(20),dot(134)]}
    tested={}
    for name,items in fixtures.items():
        paths=[body]+items
        ink=_canonical(paths,cfg)
        for vectors in [None,paths]:
            info=rt['modifier'](ink,vectors)
            if name=='duplicate':assert info['count']==2
            else:assert info['tag']==name,(name,info)
            tested[name]=int(info['count'])
    return dict(logic_only=checks,rendered_mark_fixtures=tested,classes=59,consonant_families=14)

def verify_export(model,ort,lite,indices,cases,bank,profiles,marks,frozen):
    rt={}
    exec(compile((MODEL/'reference_runtime.py').read_text('utf8'),'reference_runtime.py','exec'),rt)
    bundle=rt['load_bundle'](MODEL)
    assert bundle[0]==LABELS and bundle[5]==frozen['rule']
    assert rt['assess'](bundle,rt['capture'](bundle),None)['credit']==False
    checks=test_policy(rt,frozen['rule'])
    names=['class_logits','embedding','validity_logit']
    assert list(indices)==names and lite.get_input_details()[0]['name']==ort.get_inputs()[0].name=='image'
    assert list(ort.get_inputs()[0].shape)==[1,3,160,160]
    probes=[next(c for c in cases if c['t']==y and c['cohort']==stream and c['review']!='generated' and c['usable'])
            for y in range(59) for stream in ['primary','incorrect']]
    errors={k:np.zeros(3) for k in ['onnx','tflite']}
    outcomes=Counter();cost=[];measured=[];decisions=[];forced=Counter();full_cost=[]
    for c in probes:
        row=rt['capture'](bundle,c['paths'],c['w'],c['h'],target=c['target'])
        assert row['usable'] and np.array_equal(row['ink'],c['ink']) and row['mark']==c['mark']
        x=batch_tensor([c['ink']])
        np.testing.assert_allclose(rt['tensor_for'](row['ink']),x.numpy(),rtol=0,atol=1e-6)
        with torch.inference_mode():gold=tuple(v[0].numpy() for v in model(x))
        test=lite_heads(lite,indices,c['ink'])
        for engine,heads in [('onnx',[v[0] for v in ort.run(None,{'image':x.numpy()})]),('tflite',test)]:
            for i,(u,v) in enumerate(zip(heads,gold)):
                errors[engine][i]=max(errors[engine][i],float(np.max(np.abs(u-v))))
                np.testing.assert_allclose(u,v,atol=2e-4,rtol=1e-5)
            assert heads[0].argmax()==gold[0].argmax() and abs(np.linalg.norm(heads[1])-1)<1e-5
        original=measure_case(c,gold,bank,profiles,marks,{})
        start=time.perf_counter()
        result=rt['assess'](bundle,row,test)
        cost.append(1000*(time.perf_counter()-start))
        assert result['outcome']==decision(c,original,frozen['rule'])
        assert result['observed']==LABELS[original['pred']]
        assert abs(result['validity']-original['validity'])<.0001
        # Compare all exported structural scores, including for the intended class when OCR is wrong.
        paired=compare_geometry(c,c['t'],bank,profiles,marks)
        other=rt['compare_geometry'](row,row['t'],*bundle[2:5])
        for key in ('mark_issue','geometry','bend'):assert paired[key]==other[key]
        for a,b in zip(paired['pairs'],other['pairs']):
            assert a.keys()==b.keys()
            np.testing.assert_allclose(list(a.values()),[b[k] for k in a],atol=1e-7)
        if c['cohort']=='primary':
            # Inject perfect identity and validity solely to exercise the downstream verifier.
            t=c['t']
            one=np.full(60,-8.,np.float32);one[t]=8.
            ideal=(one,bank[t][0][0],np.array([8.],np.float32))
            oracle=measure_case(c,ideal,bank,profiles,marks,{})
            start=time.perf_counter()
            observed=rt['assess'](bundle,row,ideal)
            full_cost.append(1000*(time.perf_counter()-start))
            assert observed['outcome']==decision(c,oracle,frozen['rule'])
            for a,b in zip(oracle['pairs'],observed['evidence']):
                np.testing.assert_allclose(list(a.values()),[b[k] for k in a],atol=1e-6)
            forced[observed['outcome']]+=1
        outcomes[result['outcome']]+=1
        decisions.append(result['outcome'])
        measured.append(dict(pred=int(test[0].argmax()),validity=result['validity'],logits=test[0],
                             top3=c['y'] in np.argsort(-test[0])[:3],pairs=result['evidence']))
    actual=metric_frame(probes,measured,decisions,bundle[-1])
    result=dict(passed=True,real_cases=len(probes),cohorts=Counter(c['cohort'] for c in probes),
        outcomes=outcomes,injected_head_diagnostics=forced,known_class_verifier_median_ms=np.median(full_cost),
        operating_point=rates(actual[actual.truth>=0]),logic=checks,
        head_order=names,maximum_absolute_error=errors,parity='top1, eligibility, structural metrics and final outcome',
        templates=236,host=platform.platform(),mobile_measured=False,threads=2,
        model_bytes=(MODEL/'model.tflite').stat().st_size,external_median_ms=np.median(cost),**benchmark(lite,indices,probes[0]['ink']))
    dump(REPORT/'tflite_conversion_check.json',result)
    print('Verified export',result)
    return result

def package_run(verified,reports):
    assert verified['passed'] and verified['real_cases']==118
    status=dict(run=RUN_NAME,smoke=SMOKE,approved=False,deployed=False,folds_completed=len(cv_results),
        test_evaluated=not SMOKE,verified_writer_sessions=len(writers),audit=audit_summary['reviews'],
        performance=reports.get('test_V8',{}).get('targets'),mobile_tested=False,
        recommendation='DIAGNOSTIC ONLY' if SMOKE else 'RESEARCH ONLY. Require adjudication, writer separation and phone parity.')
    dump(RUN/'RELEASE_STATUS.json',status)
    (RUN/'README.md').write_text('# BAYA V8  '+RUN_NAME+'\n\n'+status['recommendation']+'\n\n'+PACKAGE_GUIDE,encoding='utf8')
    files=[p for d in (MODEL,REPORT) for p in d.rglob('*') if p.is_file()]
    files.extend([RUN/name for name in ('README.md','identity.json','RELEASE_STATUS.json')])
    required='model.tflite model.onnx best_model.pt final_model.pt labels.json model_contract.json preprocessing.json confidence_calibration.json similarity_policy.json structural_feature_config.json structural_profiles.json curvature_profiles.json modifier_profiles.json reference_embeddings.json frozen_candidate.json reference_runtime.py'
    assert all((MODEL/k).is_file() for k in required.split())
    assert len(list((MODEL/'reference_templates').rglob('*.png')))==236
    assert all((REPORT/k).is_file() for k in 'evaluation_report.json per_class_metrics.csv dataset_audit.csv dataset_manifest.csv split_manifest.csv tflite_conversion_check.json'.split())
    checks={p.relative_to(RUN).as_posix():filehash(p) for p in sorted(files)}
    sums=RUN/'SHA256SUMS'
    sums.write_text(''.join(h+'  '+k+'\n' for k,h in checks.items()),encoding='utf8')
    filename=RUN/('BAYA_V8_'+RUN_NAME+('_SMOKE' if SMOKE else '_RESEARCH')+'.zip')
    partial=filename.with_suffix('.partial')
    with zipfile.ZipFile(partial,'w',zipfile.ZIP_DEFLATED,compresslevel=1) as archive:
        for p in files+[sums]:archive.write(p,p.relative_to(RUN).as_posix())
    with zipfile.ZipFile(partial) as archive:
        for name,h in checks.items():assert sha(archive.read(name))==h
    partial.replace(filename)
    print(filename,filehash(filename),status)
    return filename
