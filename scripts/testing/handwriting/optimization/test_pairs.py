import unittest
from pathlib import Path
import json

class TestPairs(unittest.TestCase):
    def test_authorized_images_stay_paired_with_unchanged_originals(self):
        for split in ['frozen', 'replay', 'external']:
            file = Path('tmp/baya-opt') / (split+'-pairs.json')
            self.assertTrue(file.exists())
            rows = json.loads(file.read_bytes())
            source = [json.loads(line) for line in Path('tmp/recognition-audit-20261227',split,'common.jsonl').read_bytes().splitlines()]
            self.assertEqual(len({r['target'] for r in rows if r['variant']=='stored'}), 59)
            self.assertEqual(sum(r['variant']=='stored' for r in rows), 59)
            for r in rows:
                s = source[r['id']]
                self.assertEqual((s['target'], s['variant']), (r['target'], 'original'))
                w,h = r['width'], r['height']
                self.assertEqual(len(r['lines']),len(s['lines']))
                for l,b in zip(r['lines'],s['lines'],strict=True):
                    for (x,y),(u,v) in zip(l,b,strict=True):
                        self.assertAlmostEqual(x*w/max(w,h),u)
                        self.assertAlmostEqual(y*h/max(w,h),v)
                if split=='external':
                    self.assertNotIn('pen',r)
