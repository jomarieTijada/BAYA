"""Inference and data-contract checks only. No calls to fit, backward or optimizer.step."""
import ast, gc, io, json, os, sys, zipfile, tempfile, re
from pathlib import Path
import nbformat as nf
import numpy as np, cv2
from unittest.mock import patch
os.environ['MPLBACKEND']='Agg'
book=Path(__file__).resolve().parents[1]/'notebooks'/'BAYA_V8.ipynb'
def make_archives(folder,labels):
    rng=np.random.default_rng(247)
    for name,n in [('New_datasets.zip',15),('BAYA_INCORRECT_DATASETS.zip',6)]:
        with zipfile.ZipFile(folder/name,'w',zipfile.ZIP_STORED) as outer:
            for session in range(n):
                data=io.BytesIO()
                records=[]
                with zipfile.ZipFile(data,'w',zipfile.ZIP_DEFLATED,compresslevel=1) as z:
                    for label in labels:
                        for trial in range(5):
                            i=len(records)
                            key=f'{name}_{session}_{i}'
                            # Unique, non-degenerate polylines inside a square with raster evidence.
                            x=np.linspace(18,142,7).astype(np.int32)
                            y=rng.integers(19,142,7,dtype=np.int32)
                            path=np.column_stack((x,y))
                            if n==6:path=path[:,::-1].copy()
                            a=np.full((160,160),255,np.uint8)
                            cv2.polylines(a,[path],False,0,8,cv2.LINE_8)
                            image=f'{i}.png'
                            z.writestr(image,cv2.imencode('.png',a)[1].tobytes())
                            uri=f'{i}.json'
                            meta=dict(targetClass=label,attemptId=key)
                            z.writestr(uri,json.dumps(meta))
                            records.append(dict(**meta,imageUri=image,normalizedStrokeUri=uri,
                                canvasWidth=160,canvasHeight=160,screenWidth=160,screenHeight=160,
                                durationMs=600,strokeWidth=8,pixelRatio=1,
                                strokes=[dict(points=[dict(x=int(u),y=int(v),t=j*100) for j,(u,v) in enumerate(path)])]))
                    z.writestr('metadata.json',json.dumps(dict(attemptCount=len(records))))
                    z.writestr('attempts.json',json.dumps(records))
                outer.writestr(f'{session:02d}.zip',data.getvalue())

def test(root):
    nb=nf.read(book,as_version=4)
    nf.validate(nb)
    assert (nb.nbformat,nb.nbformat_minor)==(4,5)
    section=0
    for c in nb.cells:
        title=re.search(r'^## (\d{2})\.',c.source)
        if title:section=int(title[1])
        if 17<=section<=22:assert '# TODO(verify against original V8 sections 17-22)' in c.source
        if c.cell_type=='code':
            assert not c.outputs and c.execution_count is None
            ast.parse(c.source)
    ns={'__name__':'__main__'}
    def run(i,code=None):
        if code is None:code=nb.cells[i].source
        exec(compile(code,f'cell_{i}','exec'),ns)
    run(3);run(5)
    torch=ns['torch']
    os.environ.update(BAYA_V8_INPUT=str(root),BAYA_V8_OUTPUT=str(root/'runs'),BAYA_V8_NAME='fixture')
    make_archives(root,ns['KNOWN']+list(ns['ALIASES']))
    setup=nb.cells[6].source.replace('SMOKE = False','SMOKE = True').replace('DEVICE_REQUEST = "cuda"','DEVICE_REQUEST = "cpu"').replace('COMPANION = "BAYA_V8_inputs.zip"','COMPANION = ""')
    run(6,setup)
    assert ns['SMOKE'] and ns['EPOCHS']==1 and ns['FOLDS']==0 and ns['DEVICE'].type=='cpu'
    for i in range(7,39):
        if nb.cells[i].cell_type=='code':run(i)
    rows=ns['rows']
    assert len(rows)==6195 and ns['audit_summary']['raw']==dict(primary=4725,incorrect=1890)
    assert len(list((ns['PRIVATE']/'contact_sheets').glob('*.png')))==59
    for key in ['group','session','attempt','vector_hash','image_hash','canonical_hash','raster_hash']:
        sets=[{r[key] for r in rows if r['usable'] and r['split']==s} for s in ['train','validation','test']]
        assert sum(map(len,sets))==len(set.union(*sets))
    assert all(r['split']=='train' for r in rows if r['session'] in [f'incorrect_{i:02d}' for i in range(4)])
    print('Inventory, overlap, rendering, manifests OK')
    # Verify an actual resume with a never-updated checkpoint and empty history.
    run(6,setup.replace('RESUME = False','RESUME = True'))
    run(16)
    assert ns['RESUME']
    def fixture(tag,train,val,*args,**kw):
        net=ns['Candidate'](False).eval()
        folder=ns['PRIVATE']/tag
        folder.mkdir(exist_ok=True)
        x=ns['batch_tensor']([r['ink'] for r in val[:2]])
        with torch.inference_mode():heads=net(x)
        assert [tuple(t.shape) for t in heads]==[(2,60),(2,64),(2,1)]
        assert torch.allclose(heads[1].norm(dim=1),torch.ones(2),atol=1e-5)
        cond=torch.nn.Linear(64,59)
        opt=torch.optim.AdamW([*net.parameters(),*cond.parameters()],lr=ns['LR'])
        sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,T_max=1)
        scaler=torch.amp.GradScaler('cuda',enabled=False)
        state=dict(net=net.state_dict(),conditional=cond.state_dict(),aux=None,opt=opt.state_dict(),
            sched=sched.state_dict(),scaler=scaler.state_dict(),history=[],best=0.,wait=0)
        save=ns['checkpoint']
        save(folder/'resume.pt',state)
        expected=net.classifier.weight.detach().clone()
        with torch.no_grad():net.classifier.weight.zero_()
        assert ns['load_resume'](folder/'resume.pt',net,cond,None,opt,sched,scaler)==([],0.,0)
        assert torch.equal(net.classifier.weight,expected)
        save(folder/'best.pt',net.state_dict())
        save(folder/'final.pt',net.state_dict())
        assert not list(folder.glob('*.tmp'))
        return net,None
    ns['fit']=fixture
    run(39)
    assert all('valid' not in r for r in ns['train'])
    print('Untrained model shapes, atomic save and restore OK')
    for i in range(40,len(nb.cells)):
        if nb.cells[i].cell_type=='code':
            print('Checking cell',i,flush=True)
            run(i)
    assert ns['verified']['passed']
    assert sum(map(len,ns['bank'].values()))==236
    assert all(abs(np.linalg.norm(z)-1)<1e-5 for v in ns['bank'].values() for z,_ in v)
    assert ns['archive_path'].name=='BAYA_V8_fixture.zip'
    with zipfile.ZipFile(ns['archive_path']) as z:
        assert z.testzip() is None and not any('private/' in k for k in z.namelist())
        assert 'model/model.onnx' in z.namelist()
        for key in z.namelist():
            if key.endswith('.json'):json.loads(z.read(key),parse_constant=lambda x:sys.exit(f'Invalid {x}'))
    errors=ns['verified']['maximum_absolute_error']
    # Exec'd functions keep a reference to their global namespace. Release LiteRT's
    # file mapping before TemporaryDirectory tries to remove the model on Windows.
    ns.pop('lite',None)
    ns.pop('ort',None)
    ns.clear()
    gc.collect()
    print('PASS',errors,'no training or real data used')

if __name__=='__main__':
    import torch
    def forbidden(*a,**kw):raise AssertionError('Training forbidden in verification')
    with tempfile.TemporaryDirectory(prefix='baya-v8-test-') as tmp, patch.object(torch.optim.AdamW,'step',forbidden), patch.object(torch.Tensor,'backward',forbidden):
        test(Path(tmp))
