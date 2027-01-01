"""Read-only checks of the real companion, masks and numeric contracts. Never train."""
from pathlib import Path
import ast, math, os, sys, tempfile, json, nbformat
from unittest.mock import patch
book=nbformat.read(Path(__file__).resolve().parents[1]/'notebooks'/'BAYA_V8.ipynb',as_version=4)
def code(i):return book.cells[i].source
def run(i):exec(code(i),globals())

with tempfile.TemporaryDirectory(prefix='baya-contract-') as temp:
    run(3);run(5)
    os.environ.update(BAYA_V8_INPUT=str(Path.home()/'Downloads'),BAYA_V8_OUTPUT=temp,BAYA_V8_NAME='contract_07')
    (Path(temp)/'contract_07').mkdir()
    cpu=code(6).replace('DEVICE_REQUEST = "cuda"','DEVICE_REQUEST = "cpu"')
    exec(cpu)
    assert RUN_NAME=='contract_08' and EPOCHS==150 and FOLDS==3 and not any(EXPERIMENTS.values())
    assert len(snapshot['records'])==531 and tuple(len(snapshot['sessions'][k]) for k in ['primary','incorrect'])==(15,6)
    assert BUILD=='2e53a60af414f2a6546867ac7c29112f5103fb8c6e959e67d6a367af5563567e'
    assert not SMOKE and AUTO_DOWNLOAD and PRETRAINED and COMPARE_FOCAL and AUX_MODIFIER
    for j in [8,20,22,23,26,27,29,31,33,34,38,41,42,43,50]:run(j)
    with torch.no_grad():
        prior_model=old_bank()
        assert len(prior_model[1])==59
        # Two crossed-session positives and a weak malformed example matching the prompt.
        # Compute losses independently using scalar formulas and deterministic, fixed activations.
        fake=[dict(t=0,y=0,v=1,weight=.45,kind='provisional',group='g1'),
              dict(t=0,y=0,v=1,weight=1.,kind='reviewed_valid',correct=1,review='independent',group='g2'),
              dict(t=0,y=-100,v=0,weight=.25,kind='real_negative',group='g3'),
              dict(t=0,y=-100,v=-1,weight=0.,kind='uncertain',group='g4')]
        z=torch.zeros(4,64)
        z[:,:2]=torch.tensor([[1.,0.],[.6,.8],[.8,.6],[1.,0.]])
        y=torch.tensor([r['y'] for r in fake])
        v=torch.tensor([r['v'] for r in fake])
        d2=2-2*.6
        push=.25*((1.2-math.sqrt(.4))**2+(1.2-math.sqrt(.08))**2)/2
        val=contrastive(z,y,v,fake,True).item()
        assert abs(val-d2-push)<1e-5
        UNIFIED_CONTRASTIVE_L2=True
        assert abs(contrastive(z,y,v,fake,True).item()-math.sqrt(d2)-push)<1e-5
        UNIFIED_CONTRASTIVE_L2=False
        def cond(z):
            out=torch.zeros(4,59)
            out[:,0]=torch.tensor([.4,.1,.7,100.])
            return out
        prompt=(.5*math.log1p(math.exp(-.4))+math.log1p(math.exp(-.1))+.25*math.log1p(math.exp(.7)))/1.75
        for focal in [False,True]:
            loss=objective((torch.zeros(4,60),z,torch.zeros(4,1)),fake,True,focal,None,cond)
            expected=math.log(60)+(.25 if focal else 1)*math.log(2)+.35*(d2+push)+.3*prompt
            assert abs(loss.item()-expected)<1e-5,(loss,expected)
        # Check runtime gating without consulting the real final test partition.
        assert len([s for s in snapshot['baseline_split'] if snapshot['baseline_split'][s]=='diagnostic'])>=2
        print('Companion checks, default configuration, numbered run rollover, loss and distance tests passed')
        # ONNX-only fallback exercises the actual missing-writer branch.
        before=code(51).split('ort,lite,indices=convert(model)')[0]
        exec(before)
        with patch.dict(sys.modules,{'tflite':None}):
            session,interpreter,index=convert(Candidate(False).eval())
            assert interpreter is None and index=={} and (MODEL/'model.onnx').exists()
            assert not (MODEL/'model.tflite').exists()
            assert json.loads((REPORT/'conversion.json').read_bytes())['tflite']=='unavailable'
        print('Optional writer failure reported correctly')
