from contextlib import contextmanager

@contextmanager
def fold_workspace(folder):
    # Reuse the primary pipeline, but keep its artifacts and train centroids isolated.
    global MODEL,REPORT,PRIVATE,FIG,_edit_gallery
    previous=MODEL,REPORT,PRIVATE,FIG,_edit_gallery
    try:
        MODEL,REPORT,PRIVATE=folder/'model',folder/'reports',folder/'private'
        FIG=PRIVATE/'figures'
        for p in (MODEL,REPORT,PRIVATE,FIG):p.mkdir(parents=True,exist_ok=True)
        yield
    finally:
        MODEL,REPORT,PRIVATE,FIG,_edit_gallery=previous

def fit_fold(number,assignment,records,base):
    roles={g:s for s,keys in assignment.items() for g in keys}
    if len(roles)!=sum(map(len,assignment.values())):raise ValueError('Repeated fold group')
    # Never reuse an ink array rendered by a different fit.
    original=[dict(r,group=group_id(r),split=roles[group_id(r)]) for r in records
              if r['split'] in ('train','validation') and group_id(r) in roles]
    original=sorted(original,key=lambda r:r['id'])
    fold_rows=subset_rows(original)
    cfg=choose_render(fold_rows,REPORT)
    fold_rows=materialize(fold_rows,cfg)
    train=[r for r in originals(fold_rows,'train') if r['usable']]
    seed_all(SEED)
    model=Candidate(PRETRAINED).to(DEVICE)
    if state_digest(model.encoder)!=base['backbone']:raise ValueError('Different starting encoder')
    fsettings=dict(base,fold=number,partition=fingerprint(assignment),normalization=fingerprint(cfg),
                   train_selection=fingerprint([r['id'] for r in fold_rows if r['split']=='train']))
    checkpoint=PRIVATE/'latest.pt'
    dump(REPORT/'fold_config.json',fsettings)
    hist=fit_candidate(model,fold_rows,cfg,fsettings,resume=checkpoint.exists())
    training_plots(hist)
    bank,_,ref_hash=make_bank(model,fold_rows)
    profiles=profile_bank(train,MODEL,REPORT,PRIVATE,plots=False)
    examples,eval_hash=evaluation_cases(fold_rows,cfg)
    predicted=predict_cases(examples,model,bank,profiles)
    cal=calibrate_confidence(predicted)
    rule,_=calibrate(predicted)
    outer=scored_frame([r for r in predicted if r['split']=='fold_eval'],rule)
    stats=summarize_metrics(outer,'')
    detail=pd.read_csv(REPORT/'per_class_metrics.csv')
    detail.insert(0,'fold',number)
    summary=dict(fold=number,best_epoch=hist[-1]['best_epoch'],epochs=len(hist),
                 early_stopped=hist[-1]['stop'],temperature=cal['temperature'],
                 reason=json.loads((REPORT/'training_diagnostics.json').read_bytes())['reason'])
    evidence=dict(split=fsettings['partition'],train=fsettings['train_selection'],render=fsettings['normalization'],
                  references=ref_hash,evaluation=eval_hash)
    return [dict(summary,**s) for s in stats],detail,evidence

def run_folds(records,base):
    if not RUN_CV:return None
    dev=[r for r in records if r['split'] in ('train','validation')]
    grouping='verified writers' if all(r.get('writer') for r in dev) else 'collection sessions (unverified writer independence)'
    plan=fold_plan(records,CV_MAX_FOLDS,ALLOW_SESSION_CV)
    print('Nested grouped validation',len(plan),grouping)
    dump(PRIVATE/'fold_assignments.json',plan)
    summaries,chars,evidence=[],[],[]
    for number,assignment in enumerate(plan,1):
        print('Development fold',number,'of',len(plan))
        with fold_workspace(PRIVATE/'cv'/f'fold_{number}'):
            rows_,table,proof=fit_fold(number,assignment,records,base)
            curves=pd.read_csv(REPORT/'training_history.csv')
            diagnostics=json.loads((REPORT/'training_diagnostics.json').read_bytes())
        curves.to_csv(REPORT/f'fold_{number}_history.csv',index=False)
        dump(REPORT/f'fold_{number}_diagnostics.json',diagnostics)
        summaries.extend(rows_)
        chars.append(table)
        evidence.append(proof)
        gc.collect()
        if torch.cuda.is_available():torch.cuda.empty_cache()
    frame=pd.DataFrame(summaries)
    frame.to_csv(REPORT/'fold_metrics.csv',index=False)
    by_char=pd.concat(chars,ignore_index=True)
    by_char['acceptance']=by_char.accepted/by_char.n
    by_char.to_csv(REPORT/'fold_per_character.csv',index=False)
    def aggregate(df,keys,measures):
        # Unweighted fold means and sample standard deviations. Leave undefined values blank.
        group=df.groupby(keys,sort=True)
        result=group.n.sum().rename('n_total').to_frame()
        result['folds']=group.size()
        for col in measures:
            result[col+'_mean']=group[col].mean()
            result[col+'_std']=group[col].std(ddof=1)
        return result.reset_index()
    stats=aggregate(frame,['kind'],['macro_precision','macro_recall','macro_f1','top1','acceptance','rejection'])
    stats.to_csv(REPORT/'fold_summary.csv',index=False)
    aggregate(by_char,['kind','label'],['precision','recall','f1','accuracy','acceptance']).to_csv(
              REPORT/'fold_character_summary.csv',index=False)
    display(stats)
    summary=dict(grouping=grouping,folds=len(plan),evidence=evidence,assignment_hash=fingerprint(plan),
        summary=json.loads(stats.to_json(orient='records')),
        interpretation='Outer groups only. Unweighted mean and sample SD across folds. Missing reviewed cohorts remain unavailable. Provisional admission and synthetic defect admission are separate proxies.')
    dump(REPORT/'cross_validation.json',summary)
    return summary
