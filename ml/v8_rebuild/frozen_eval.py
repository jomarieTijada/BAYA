# TODO(verify against original V8 sections 17-22)
def evaluate_once(rows,model,bank,stats,marks,baseline,frozen,val_controls):
    lock=MODEL/'frozen_candidate.json'
    assert json.loads(lock.read_bytes())==json.loads(json.dumps(frozen))
    assert frozen['identity']==fingerprint(identity)
    assert frozen['model_hash']==filehash(PRIVATE/frozen['training']/'best.pt')
    assert frozen['bank_hash']==filehash(MODEL/'reference_embeddings.json')
    assert frozen['profiles_hash']==fingerprint([stats,marks])
    lock_digest=filehash(lock)
    output=REPORT/'evaluation_report.json'
    if output.exists():
        result=json.loads(output.read_bytes())
        if result['frozen_sha256']!=lock_digest:raise RuntimeError('Different candidate already evaluated')
        print('Reusing completed evaluation. The held-out data stays closed.')
        return result
    if SMOKE:
        cases=val_controls
        name='smoke_validation'
        result={'status':'Smoke validation only. No test opened.'}
    else:
        name='test_V8'
        held=[r for r in rows if r['split']=='test']
        assert held and not {r['group'] for r in dev}&{r['group'] for r in held}
        cases=controls(held,include_variants=True)
        assert all(r['split']=='test' for r in cases)
        result={'A':evaluate_a(cases,baseline,'test_A')}
    values=measure(model,cases,bank,stats,marks,{})
    result[name]=summary_for(cases,values,frozen['rule'],frozen['temperature']['temperature'],name)
    result['frozen_sha256']=lock_digest
    result['paired_cases']=len(cases)
    result['test_evaluated']=not SMOKE
    shutil.copyfile(REPORT/(name+'_classes.csv'),REPORT/'per_class_metrics.csv')
    temp=output.with_suffix('.tmp')
    dump(temp,result)
    temp.replace(output)
    return result

reports=evaluate_once(rows,model,bank,stats,marks,baseline,frozen,val_controls)
report_key='smoke_validation' if SMOKE else 'test_V8'
print(report_key,reports[report_key]['real'])
print(pd.DataFrame(reports[report_key]['slices']).T)
