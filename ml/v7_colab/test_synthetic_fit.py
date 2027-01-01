"""Use generated pixels to exercise notebook optimizer steps without training on private data."""
from pathlib import Path
import json, tempfile, unittest, os, gc
from unittest.mock import patch

class SyntheticFit(unittest.TestCase):
    def test_short_training_and_recovery(self):
        import torch
        for path in sorted(Path('ml/notebooks/New_datasets').glob('BAYA_V7?_*.ipynb')):
            with self.subTest(path=path.name),tempfile.TemporaryDirectory() as tmp:
                doc=json.loads(path.read_bytes())
                def cell(i):return ''.join(doc['cells'][i]['source'])
                ns={}
                exec(cell(3)[cell(3).index('import os,sys,random'):],ns)
                exec(cell(5),ns)
                exec(cell(6),ns)
                b=ns['VARIANT']=='B'
                ns.update(OUTPUT=tmp,PRETRAINED=False,SMOKE=True,MIN_EPOCHS=2,PATIENCE=1,
                          MIN_DELTA=1e6,EARLY_STOPPING=True,SCHEDULER='plateau' if b else 'cosine',
                          TRANSFER='gradual' if b else 'full',FREEZE_EPOCHS=1,PLATEAU_PATIENCE=0,
                          LABEL_SMOOTHING=.05 if b else 0.,rows=[],cfg={},split_hash='synthetic',tqdm=lambda x,**kw:x)
                with patch.dict(os.environ,{'BAYA_OUTPUT':tmp,'BAYA_SMOKE':'1','BAYA_OTHER':'','BAYA_BASELINE':'','BAYA_EXTERNAL':''}):
                    exec(cell(7).split('missing_paths=')[0]+'\nsetup()',ns)
                ns.update(DEVICE=torch.device('cpu'),EPOCHS=4)
                for i in [33,37,40]:exec(cell(i),ns)
                x=torch.randn(8,3,160,160)
                y=torch.tensor([0,0,1,-100,2,59,3,4])
                v=torch.tensor([1.,1.,1.,0.,1.,0.,1.,1.])
                ns.update(get_loader=lambda source,epoch,train,cfg:[(x if train else -x,y,v,torch.ones(8))]*2)
                exec(cell(42),ns)
                self.assertEqual(len(ns['history']),2)
                self.assertTrue(ns['history'][-1]['stop'])
                self.assertEqual(ns['history'][-1]['validation_defect_n'],2)
                self.assertEqual(ns['history'][-1]['updates'],1)
                self.assertTrue((ns['REPORT']/'training_curves.png').exists())
                for name in ['best_model.pt','final_model.pt']:self.assertTrue((ns['MODEL']/name).is_file())
                def restored():
                    state=torch.load(ns['MODEL']/'best_model.pt',map_location='cpu',weights_only=True)
                    self.assertTrue(all(torch.equal(x,state[k]) for k,x in ns['candidate'].state_dict().items()))
                restored()
                ns['RESUME']=True
                exec(cell(42),ns)
                self.assertEqual(len(ns['history']),2)
                restored()
                ns.clear()
                gc.collect()
