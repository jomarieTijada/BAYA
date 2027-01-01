import unittest, json, tempfile
from pathlib import Path
import numpy as np
from ml.v7_colab import fit, scoring
from ml.v7_colab.test_network import kernel

class Generalization(unittest.TestCase):
    def test_stop_and_resume(self):
        state=fit.stop_state([3.0]*29,30,15,.001,True)
        self.assertFalse(state['stop'])
        self.assertTrue(fit.stop_state([3.]*30,30,15,.001,True)['stop'])
        self.assertFalse(fit.stop_state([3.]*30,30,15,.001,False)['stop'])
        state=fit.stop_state([3.,2.9998,2.9995],2,2,.001,True)
        self.assertTrue(state['stop'])
        self.assertEqual(state['best_epoch'],3)
        self.assertFalse(fit.stop_state([3.,2.998,2.9979],2,2,.001,True)['stop'])

    def test_dropout_smoothing_and_freeze(self):
        import torch
        for b in [False,True]:
            e=kernel(b)
            e.update(DROPOUT=.2)
            net=e['Candidate'](False)
            self.assertEqual([m.p for m in net.modules() if isinstance(m,torch.nn.Dropout)],[.2,.2])
            net.train()
            fit.set_transfer(net,1,'gradual',1,1)
            self.assertFalse(net.encoder.bn1.training)
            self.assertFalse(any(p.requires_grad for p in net.encoder.parameters()))
            fit.set_transfer(net,2,'gradual',1,1)
            self.assertTrue(net.encoder.layer4.training)
            self.assertFalse(net.encoder.layer1.training)
            fit.set_transfer(net,6,'gradual',1,1)
            self.assertTrue(all(p.requires_grad for p in net.encoder.parameters()))
            logits=torch.tensor([[4.,0.],[0.,4.]])
            vals=e['components']((logits,torch.eye(2),torch.ones(2)),torch.tensor([0,1]),
                                 torch.ones(2),torch.ones(2),smoothing=.05)
            self.assertAlmostEqual(vals[0].item(),torch.nn.functional.cross_entropy(
                logits,torch.tensor([0,1]),label_smoothing=.05).item())

    def test_grouped_nested(self):
        from ml.v7_colab.validation import fold_plan
        def fixture(n,verified):
            return [dict(id=f'{i}-{j}',session=str(i),group='wrong',writer=str(i//2) if verified else None,
                         split='train',y=j,valid=1) for i in range(n) for j in range(59)]
        rows=fixture(20,True)+[dict(id='final',split='independent',writer='reserved',session='s')]
        plan=fold_plan(rows,5,False)
        self.assertEqual(len(plan),5)
        self.assertEqual(plan,fold_plan(rows[::-1],5,False))
        self.assertEqual(len(set(g for f in plan for g in f['fold_eval'])),10)
        for f in plan:
            self.assertEqual(sum(map(len,f.values())),10)
            self.assertNotIn('reserved',sum(f.values(),[]))
        self.assertEqual(len(fold_plan(fixture(13,False),5,True)),5)
        with self.assertRaises(ValueError):fold_plan(fixture(13,False),5,False)
        with self.assertRaises(ValueError):fold_plan(fixture(5,False),5,True)
        with self.assertRaises(ValueError):fold_plan(rows+[dict(id='x',split='diagnostic',writer='0',session='f')],5,True)

    def test_calibrated_confidence(self):
        from ml.v7_colab.validation import temperature_fit
        z=np.array([[8.,0.]]*10)
        t=temperature_fit(z,np.array([0]*7+[1]*3))
        self.assertGreater(t['temperature'],1.)
        self.assertLess(t['after']['nll'],t['before']['nll'])
        self.assertFalse(scoring.early(dict(usable=True,pred=0,y=0,confidence=.79999,calibrated_confidence=.99)))

    def test_generated_defaults(self):
        for path in Path('ml/notebooks/New_datasets').glob('*.ipynb'):
            env={}
            doc=json.loads(path.read_bytes())
            exec(''.join(doc['cells'][5]['source']),env)
            self.assertEqual((env['WEIGHT_DECAY'],env['DROPOUT'],env['LABEL_SMOOTHING']),(.0001,.2,0.))
            self.assertEqual((env['EPOCHS'],env['MIN_EPOCHS'],env['PATIENCE'],env['EARLY_STOPPING']),(150,30,15,True))
            self.assertFalse(env['RUN_CV'])

    def test_fold_tables_and_private_separation(self):
        import pandas as pd
        import contextlib
        from ml.v7_colab.validation import fold_plan
        with tempfile.TemporaryDirectory() as tmp:
            home=Path(tmp)
            scope=dict(pd=pd,Path=Path,json=json,REPORT=home,PRIVATE=home,MODEL=home,FIG=home,
                       _edit_gallery='primary',RUN_CV=True,CV_MAX_FOLDS=5,ALLOW_SESSION_CV=True,
                       gc=__import__('gc'),torch=__import__('torch'),display=lambda x:None,
                       fingerprint=lambda x:'synthetic',fold_plan=fold_plan,
                       dump=lambda p,x:p.write_text(json.dumps(x)))
            exec(Path(__file__).with_name('cross_validation.py').read_text(encoding='utf8'),scope)
            def fixture(number,assignment,records,base):
                self.assertNotEqual(home,scope['REPORT'])
                scope['_edit_gallery']='changed'
                (scope['REPORT']/'training_history.csv').write_text('epoch\n1\n')
                (scope['REPORT']/'training_diagnostics.json').write_text('{}')
                row=dict(fold=number,kind='provisional',n=59,macro_precision=.5,macro_recall=.5,
                         macro_f1=number/10,top1=.5,acceptance=.5,rejection=.5)
                chars=pd.DataFrame([dict(fold=number,kind='provisional',label=str(i),n=1,
                    precision=.5,recall=.5,f1=.5,accuracy=.5,accepted=i%2) for i in range(59)])
                return [row],chars,{'proof':number}
            scope['fit_fold']=fixture
            rows=[dict(session=str(i),writer=None,id=str((i,j)),split='train',valid=1,y=j)
                  for i in range(13) for j in range(59)]
            summary=scope['run_folds'](rows,{})
            self.assertEqual(scope['_edit_gallery'],'primary')
            self.assertAlmostEqual(summary['summary'][0]['macro_f1_mean'],.3)
            self.assertAlmostEqual(summary['summary'][0]['macro_f1_std'],np.std(np.arange(1,6)/10,ddof=1))
            self.assertEqual(len(pd.read_csv(home/'fold_character_summary.csv')),59)
