"""Targeted tests of the fixed notebook. Synthetic groups, no training or weight updates."""
from pathlib import Path
from unittest.mock import patch
import os,sys,json,hashlib,nbformat,ast,tempfile
book_path=Path(__file__).resolve().parents[1]/'notebooks'/'BAYA_V8_fixed.ipynb'
book=nbformat.read(book_path,as_version=4)
def code(i):return book.cells[i].source
def run(i,text=None):exec(compile(code(i) if text is None else text,f'fixed_cell_{i}','exec'),globals())
def rejects(fn,expected):
    try:fn()
    except (RuntimeError,ValueError) as e:
        if expected.lower() not in str(e).lower():raise
    else:raise AssertionError('Allowed '+expected)

nbformat.validate(book)
for c in book.cells:
    if c.cell_type=='code':
        ast.parse(c.source)
        assert not c.outputs and c.execution_count is None
run(3);run(5)
joined='\n\n'.join(c.source for c in book.cells if c.cell_type=='code')
assert hashlib.sha256(joined.replace(BUILD,'__BUILD_ID__').encode()).hexdigest()==BUILD
assert 'drive.mount(' not in joined
with tempfile.TemporaryDirectory() as directory,patch.object(torch.optim.AdamW,'step',side_effect=AssertionError('No optimization')),patch.object(torch.Tensor,'backward',side_effect=AssertionError('No backpropagation')):
    tmp=Path(directory)
    for f in ['New_datasets.zip','BAYA_INCORRECT_DATASETS.zip']:(tmp/f).touch()
    os.environ.update(BAYA_V8_INPUT=directory,BAYA_V8_OUTPUT=directory,BAYA_V8_NAME='check_01')
    setup=code(6).replace('DEVICE_REQUEST = "cuda"','DEVICE_REQUEST = "cpu"').replace('COMPANION = "BAYA_V8_inputs.zip"','COMPANION = ""')
    old=tmp/'check_01'
    old.mkdir()
    dump(old/'identity.json',dict(build='old',smoke=False,recipe='BAYA_V8_reconstruction_01',options={}))
    rejects(lambda:run(6,setup.replace('RESUME = False','RESUME = True')),'incompatible')
    run(6,setup)
    assert RUN_NAME=='check_02' and not RESUME and EPOCHS==150 and FOLDS==3
    identity=dict(build=BUILD,smoke=False,recipe=RECIPE,options=EXPERIMENTS)
    dump(RUN/'identity.json',identity)
    run(6,setup)
    assert RESUME and RUN_NAME=='check_02'
    for i in (8,9,20,22,23,26,27,29,31,33,34,38,41,42,43,52,54):run(i)
    run(16,code(16).split('split_plan=partition(rows)')[0])
    run(24,code(24)[code(24).index('PROBE_COHORTS='):].split('validation_probes([dict')[0])
    run(36,code(36).split('cv_results=cv_run(dev)')[0])
    path=PRIVATE/'C'/'resume.pt';path.parent.mkdir()
    checkpoint(path,{'net':{}})
    with patch.dict(identity,{'build':'different'}):
        rejects(lambda:load_resume(path,*([None]*6)),'different run')
    print('PASS incompatible explicit and automatic resume, rollover and binding')
    with patch('inspect.getsource',side_effect=OSError('no source')):
        assert len(_check_runtime_sync()['functions'])==34
        with patch.dict(globals(),{'ready':lambda r:True}):
            rejects(_check_runtime_sync,'ready differs')
        with patch.dict(globals(),{'modifier':None}):
            rejects(_check_runtime_sync,'modifier missing')
        rejects(lambda:_check_runtime_sync(RUNTIME_SOURCE.replace('STRICT_REFLECT_BORDER=False','STRICT_REFLECT_BORDER=True')),'STRICT_REFLECT_BORDER')
    print('PASS source-independent executable comparison and mismatch rejection')
    sources={'primary':'p','incorrect':'n'}
    rows=[]
    for kind,number in [('primary',15),('incorrect',6)]:
        for s in range(number):
            session=f'{kind}_{s:02d}'
            for t in range(59):
                for k in range(5):
                    pos=kind=='primary'
                    rows.append(dict(id=f'{session}_{t}_{k}',session=session,group=session,
                       kind='provisional' if pos else 'real_negative',cohort=kind,usable=True,review='unreviewed',
                       correct=None,global_valid=None,observed=None,target=KNOWN[t],t=t,y=t if pos else -100,
                       v=1 if pos else -1,weight=.45 if pos else 0))
    sessions={r["session"]:r["session"] for r in rows}
    partition(rows)
    dev=[r for r in rows if r['split']!='test']
    val=[r for r in dev if r['split']=='validation']
    probes=validation_probes(val)
    assert len(probes)==118
    rejects(lambda:validation_probes(probes[:-1]),'118')
    rejects(lambda:validation_probes(probes[:-1]+[probes[0]]),'118')
    assert json.loads((REPORT/'probe_coverage_failure.json').read_bytes())['expected_cases']==118
    result=dict(passed=True,probe_pairs=required_probe_pairs(),expected_cases=118,real_cases=118,
                cohorts={'primary':59,'incorrect':59},partition='validation',complete_118=True)
    require_verified_coverage(result)
    for size in [1,80,117]:
        rejects(lambda:require_verified_coverage(dict(result,real_cases=size,expected_cases=size)),'incomplete')
    rejects(lambda:require_verified_coverage(dict(result,probe_pairs=result['probe_pairs'][:-1]+result['probe_pairs'][:1])),'duplicate')
    print('PASS complete 118, rejected missing, duplicated and self-reported partial coverage')
    pool=[dict(r) for r in dev if r['split']=='train']
    for r in [r for r in pool if r['cohort']=='incorrect'][:450]:r.update(v=0,weight=.25)
    with patch.dict(globals(),dict(augment=lambda *args:None,synthetic=lambda *args:None,unrelated=lambda *args:None)):
        count=0
        for mining in (False,True):
            for batch in batches(pool,0,mining):
                keys=[x['y'] for x in batch[:8:2]]
                assert len(set(keys))==4
                for x,y in zip(batch[:8:2],batch[1:8:2]):
                    assert x['y']==y['y'] and x['group']!=y['group']
                if mining and siblings[keys[0]]:assert keys[1] in siblings[keys[0]]
                count+=1
        print('PASS',count,'batches in mined and standard modes')
    artifacts=[]
    for i,train,stop,outer in cv_partitions(dev):
        sets=[set(r['group'] for r in part) for part in [train,stop,outer]]
        assert set.union(*sets)=={r['group'] for r in dev}
        assert sum(map(len,sets))==len(set.union(*sets))
        tag=f'fold_{i}'
        path=PRIVATE/tag/'best.pt';path.parent.mkdir();path.write_bytes(tag.encode())
        artifacts.append(dict(tag=tag,outer=outer,excluded=sets[0]|sets[1],profiles={},marks={},refs={},best_hash=filehash(path)))
    assert len(artifacts)==3
    val_cases=controls(val,False)
    assert calibration_support(val_cases)['negative_groups']==1
    rejects(lambda:calibrate(val_cases,[{}]*len(val_cases)),'at least two')
    fallback,default=select_calibration(val_cases,dev,[])
    assert fallback['selection_set']=='fixed_defaults' and default['utility'] is None
    # No real models. Fake head outputs only test calibration data flow and grid selection.
    def fake_measure(net,held,*args):
        perfect={k:1. for k in LOCAL}
        perfect.update(missing_fraction=0)
        return [dict(pred=c['t'],prob=.97,validity=.9 if c['truth']==1 else .3,
                mark_issue=None,geometry=0.,bend=0.,pairs=[perfect]) for c in held]
    with patch.dict(globals(),dict(restore=lambda tag:tag,reference_bank=lambda *args:None,measure=fake_measure,
             fit_temperature=lambda held,h:dict(temperature=1.,n=len(held)))):
        info,params=select_calibration(val_cases,dev,artifacts)
        assert info['selection_set']=='grouped_development_out_of_fold' and info['preselected_trial']=='C'
        assert info['calibration']['negative_groups']==5 and info['calibration']['positive_groups']==13
        assert params['utility']==1. and params['temperature']['n']==len(dev)
        rejects(lambda:heldout_scores(rows,artifacts),'test data')
        rejects(lambda:heldout_scores(dev,artifacts+artifacts[:1]),'overlapping')
        rejects(lambda:heldout_scores(dev,artifacts[:-1]),'incomplete')
        artifacts[0]['excluded'].add(artifacts[0]['outer'][0]['group'])
        rejects(lambda:heldout_scores(dev,artifacts),'overlapping')
    print('PASS 3 group-disjoint folds with 5 negative and 13 positive groups. Sparse fallback, contamination and duplication guards OK.')
    print('PASS no model training')

# Optional end-to-end synthetic inference and conversion suite. Never call the notebook's fit().
if '--export' in sys.argv:
    import verify_no_training as smoke
    smoke.book=book_path
    with tempfile.TemporaryDirectory(prefix='baya-v8-test-') as directory,patch.object(torch.optim.AdamW,'step',side_effect=AssertionError('No optimization')),patch.object(torch.Tensor,'backward',side_effect=AssertionError('No backpropagation')):
        smoke.test(Path(directory))
