"""Integration checks for the two frozen BAYA collector archives."""
import json
from collections import Counter
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from ml.review.review import LABELS, WORK
from ml.review.screen import display_name


class CollectionTest(unittest.TestCase):
    def test_frozen_label_order(self):
        from ml.v7_colab import data
        labels = LABELS['classes'].copy()
        display = [display_name(t) for t in labels[:-1]]+['No Class']
        labels[0],labels[1] = labels[1],labels[0]
        with patch.multiple(data, LABELS=labels, DISPLAY=display, create=True):
            with self.assertRaisesRegex(ValueError,'canonical order'):
                data.load_sources('unused',None,{},'experimental',None,None)

    def test_leakage_and_review_guards(self):
        from ml.v7_colab.data import _check_partitions
        row = dict(id='one',writer='verified',group='verified',split='train',kind='reviewed_valid')
        with self.assertRaisesRegex(ValueError,'overlap'):
            _check_partitions([row,dict(row,id='two',split='external')],'experimental')
        with self.assertRaisesRegex(ValueError,'verified'):
            _check_partitions([dict(row,writer=None)],'reviewed')
        with self.assertRaisesRegex(ValueError,'adjudication'):
            _check_partitions([dict(row,kind='provisional')],'reviewed')

    def test_provisional_review_precedence(self):
        from ml.v7_colab.data import _supervise
        self.assertEqual(_supervise('nga', {}, 'experimental')[:2], ('provisional', 'nga'))
        self.assertEqual(_supervise('nga', {'status':'reject'}, 'experimental'), 'reject')
        self.assertEqual(_supervise('nga', {'status':'ambiguous'}, 'experimental'), 'ambiguous')
        self.assertEqual(_supervise('nga', {'status':'expert_accept'}, 'reviewed'), 'not_adjudicated')
        self.assertEqual(_supervise('nga', {'status':'adjudicated','observed':'da_ra','valid':False},
                                    'reviewed'), ('reviewed_invalid','da_ra',0.,1.))
        self.assertEqual(_supervise('nga', {'status':'adjudicated','observed':'no_class','valid':False},
                                    'reviewed'), ('unrelated','no_class',0.,1.))

    @unittest.skipUnless((WORK/'queue.json').exists() and
                         (Path.home()/'Downloads/BAYA_NEW_DATASETS.zip').exists() and
                         (Path.home()/'Downloads/BAYA_DATASETS_new_real.zip').exists(), 'needs local ZIPs and review queue')
    def test_frozen_collections(self):
        from ml.v7_colab import data, snapshot
        data.LABELS = LABELS['classes']
        data.DISPLAY = [display_name(t) for t in data.LABELS[:-1]]+['No Class']
        snap = snapshot.make_snapshot()
        self.assertNotIn('sample_id',json.dumps(snap))
        self.assertNotIn('reviewer',json.dumps(snap))
        primary = Path.home()/'Downloads/BAYA_NEW_DATASETS.zip'
        external = Path.home()/'Downloads/BAYA_DATASETS_new_real.zip'
        with tempfile.TemporaryDirectory() as tmp:
            report, private = Path(tmp)/'reports', Path(tmp)/'private'
            with self.assertRaisesRegex(ValueError,'reviewed'):
                data.load_sources(primary, None, snap, 'reviewed', report, private)
            with self.assertRaisesRegex(ValueError,'archive'):
                data.load_sources(external, None, snap, 'experimental', report, private)
            a, ha = data.load_sources(primary,None,snap,'experimental',report,private)
            self.assertEqual(Counter(r['split'] for r in a), dict(train=3239, validation=590, diagnostic=590))
            self.assertEqual(len(set(r['target'] for r in a)), 59)
            self.assertEqual(len(set(r['id'] for r in a)), 4419)
            self.assertTrue(all(r['writer'] is None and r['kind']=='provisional' and r['weight']<1 for r in a))
            self.assertEqual(json.loads((report/'dataset_summary.json').read_bytes())['duplicates'],6)
            hp = json.loads((report/'split_hashes.json').read_bytes())
            b, hb = data.load_sources(primary,external,snap,'experimental',report,private)
            self.assertNotEqual(ha, hb)
            hc = json.loads((report/'split_hashes.json').read_bytes())
            for split in ('train','validation','diagnostic'):
                self.assertEqual(hp[split],hc[split])
            self.assertEqual(Counter(r['split'] for r in b),dict(train=3239,validation=590,diagnostic=590,external=589))
            self.assertEqual(len(set(r['group'] for r in b)),17)
            summary = json.loads((report/'dataset_summary.json').read_bytes())
            self.assertEqual(summary['duplicates'],12)
            self.assertEqual(summary['quarantined'],301)
            self.assertEqual(summary['original'],5670)
            self.assertEqual(summary['provisional'],5008)
            self.assertEqual(summary['reviewed'],0)
            self.assertEqual(summary['exclusions'],dict(quarantine=301,legacy_r_prompt=360,reject=1))
            self.assertEqual(summary['canonical'],5310)
            self.assertEqual(summary['verified_writers'],0)
            for name in ['DA/RA','DE/DI/RE/RI','DO/DU/RO/RU','D/R','No Class']:
                self.assertIn(name,summary['per_class'])
            self.assertEqual(summary['per_class']['No Class'],0)
            self.assertEqual(summary['per_class_by_split']['train']['DA/RA'],
                             sum(r['split']=='train' and r['target']=='da_ra' for r in b))
            self.assertTrue((private/'split_manifest.json').is_file())
