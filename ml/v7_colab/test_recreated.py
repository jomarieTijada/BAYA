"""Check the standalone notebook data cells against the supplied nested export."""
import ast
import json
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import nbformat

download=Path.home()/'Downloads'
collection=download/'New_datasets.zip'
out=Path('ml/notebooks/New_datasets')

@unittest.skipUnless(collection.is_file(),'needs New_datasets.zip')
class Recreated(unittest.TestCase):
    def test_both_directly_accept_export(self):
        fingerprints=set()
        plans=[]
        for variant in 'AB':
            with self.subTest(variant=variant), TemporaryDirectory() as tmp:
                files=list(out.glob(f'BAYA_V7{variant}_*.ipynb'))
                self.assertEqual(len(files),1)
                doc=nbformat.read(files[0],4)
                nbformat.validate(doc)
                for c in doc.cells:
                    if c.cell_type=='code':
                        self.assertIsNone(c.execution_count)
                        self.assertFalse(c.outputs)
                        ast.parse(c.source)
                env=dict(json=json,REPORT=Path(tmp)/'reports',PRIVATE=Path(tmp)/'private')
                for i in (5,6):exec(doc.cells[i].source,env)
                self.assertEqual(env['PRIMARY'],collection.name)
                self.assertFalse(env['RESUME'] or env['SMOKE'] or env['EXTERNAL'] or env['BASELINE'] or env['OTHER'])
                self.assertEqual(env['EPOCHS'],150)
                env['PRIMARY']=str(collection)
                for i in (9,11,13,15):exec(doc.cells[i].source,env)
                fingerprints.add(env['split_hash'])
                records=env['records']
                exec(doc.cells[17].source.split('if RUN_CV:')[0],env)
                groups=env['fold_plan'](records,5,True)
                self.assertEqual(len(groups),5)
                self.assertEqual(sorted(g for f in groups for g in f['fold_eval']),
                                 sorted({r['session'] for r in records if r['split'] in ('train','validation')}))
                plans.append(groups)
                self.assertEqual(len(records),4425)
                self.assertEqual(env['inventory']['original'],4725)
                self.assertEqual(env['inventory']['exclusions'],{'legacy_r_prompt':300})
                self.assertEqual(Counter(r['y'] for r in records),Counter({y:75 for y in range(59)}))
                self.assertEqual(len(set(r['session'] for r in records)),15)
                self.assertEqual(len(set((r['session'],r['split']) for r in records)),15)
                self.assertEqual(Counter(r['split'] for r in records),{'train':3245,'validation':590,'diagnostic':590})
                self.assertEqual(env['inventory']['review_status_before_exclusions'].get('curator_accept'),2)
                self.assertEqual(env['inventory']['reviewed'],0)
                self.assertTrue(all(r['target']==env['LABELS'][r['y']] for r in records))
                self.assertFalse(set(env['LABELS']) & {'r','ra','re_ri','ro_ru'})
                self.assertEqual(env['LABELS'][59],'no_class')
                with self.assertRaisesRegex(ValueError,'reviewed'):
                    env['load_sources'](collection,None,env['SUPERVISION'],'reviewed',env['REPORT'],env['PRIVATE'])
        self.assertEqual(len(fingerprints),1)
        self.assertEqual(plans[0],plans[1])
