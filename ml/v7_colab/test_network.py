import unittest,tempfile
from pathlib import Path

SRC=Path(__file__).parent
def kernel(b):
    env={'VARIANT':'B' if b else 'A','SEED':42,'EMBED_DIM':64,'NUM_CLASSES':60}
    for name in (['attention'] if b else [])+['network','objective','flatgraph']:
        exec((SRC/(name+'.py')).read_text(encoding='utf8'),env)
    return env

class NetworkTests(unittest.TestCase):
    def test_architectures(self):
        import torch, numpy as np
        from ai_edge_litert.interpreter import Interpreter
        sums=[]
        for b in [False, True]:
            e=kernel(b)
            torch.manual_seed(42)
            m=e['Candidate'](False)
            sums.append(float(m.encoder.layer4[0].conv1.weight.detach().sum()))
            x=torch.randn(4,3,160,160)
            y=torch.tensor([0,0,1,59])
            z=m(x)
            self.assertEqual([list(h.shape) for h in z],[[4,60],[4,64],[4,1]])
            self.assertTrue(torch.allclose(z[1].norm(dim=-1),torch.ones(4),atol=1e-5))
            loss=e['components'](z,y,torch.tensor([1.,1.,1.,0.]),torch.ones(4))
            self.assertEqual(len(loss),3)
            sum(loss).backward()
            self.assertTrue(all(p.grad is not None and torch.isfinite(p.grad).all() for p in m.parameters()))
            m.zero_grad(set_to_none=True)
            m.eval()
            with tempfile.TemporaryDirectory() as d:
                p=Path(d)/'test.tflite'
                e['lower_fp32'](m,p)
                it=Interpreter(model_content=p.read_bytes(),num_threads=2)
                it.allocate_tensors()
                it.set_tensor(it.get_input_details()[0]['index'],x[:1].numpy())
                it.invoke()
                out={a['name']:it.get_tensor(a['index']) for a in it.get_output_details()}
                with torch.no_grad():
                    for k,v in zip(['class_logits','embedding','validity_logit'],m(x[:1])):
                        np.testing.assert_allclose(out[k],v.numpy(),atol=0.0001)
        self.assertEqual(sums[0],sums[1])
