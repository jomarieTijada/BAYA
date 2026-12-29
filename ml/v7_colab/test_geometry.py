"""Run with python -m unittest ml.v7_colab.test_geometry."""
import unittest
import tempfile
import json
from pathlib import Path
import cv2
import numpy as np
from scipy.ndimage import gaussian_filter, maximum_filter


def setup_geometry(variant):
    directory = Path(__file__).parent
    env = dict(VARIANT=variant, LABELS=['x','no_class'], DISPLAY=['X','No Class'], MAP={'x':['x','above']})
    for filename in ['geometry.py'] + (['enhanced.py'] if variant == 'B' else []):
        if (directory/filename).exists():
            exec((directory/filename).read_text(encoding='utf8'), env)
    return env


def drawing(dot=True):
    a = np.zeros((160,160),np.uint8)
    cv2.line(a,(20,80),(140,80),255,7)
    if dot:
        cv2.circle(a,(80,23),4,255,-1)
    return a


class Geometry(unittest.TestCase):
    def setUp(self):
        self.g = setup_geometry('B')
        self.assertIn('prepare_shape',self.g.keys())
        self.make = self.g['prepare_shape']
        self.match = lambda x,y,**kw: self.g['compare_shape'](self.make(x),self.make(y),0,None,**kw)

    def test_identical_and_blank(self):
        for a in [drawing(),cv2.circle(np.zeros_like(drawing()),(80,80),1,255,-1)]:
            for key in ['ssim','spatial','topology','curvature','msssim','chamfer','distance']:
                self.assertAlmostEqual(self.match(a,a)[key],1,places=6)
        self.assertEqual(self.match(drawing()*0,drawing()*0)['ssim'],0)

    def test_topology_and_curves(self):
        a = drawing(False)
        line = self.make(a)['features']
        self.assertEqual(line['endpoints'],2)
        self.assertAlmostEqual(line['straight_fraction'],1)
        cross = self.make(cv2.line(a.copy(),(80,20),(80,140),255,7))['features']
        self.assertEqual((cross['junctions'],cross['endpoints']),(1,4))
        ring = self.make(cv2.circle(a*0,(80,80),50,255,7))['features']
        self.assertEqual(ring['holes'],1)
        self.assertGreater(ring['curve_fraction'],0.6)
        self.assertEqual(self.make(drawing())['features']['components'],2)

    def test_missing_mark_and_directions(self):
        a,b = drawing(), drawing(False)
        forward,reverse = self.match(a,b), self.match(b,a)
        self.assertGreater(forward['chamfer_extra_local'],0.3)
        self.assertEqual(forward['chamfer_missing_local'],0)
        self.assertAlmostEqual(forward['chamfer_extra_local'],reverse['chamfer_missing_local'])
        self.assertAlmostEqual(forward['chamfer'],reverse['chamfer'])
        for key in ['ssim','spatial','topology','msssim','chamfer','distance']:
            self.assertTrue(0<=forward[key]<1)

    def test_alignment_and_v6_numerics(self):
        a = drawing()
        b = np.roll(a,4,axis=1)
        scores = self.match(a,b)
        self.assertEqual(scores['dx'],-4)
        self.assertAlmostEqual(scores['ssim'],1)
        self.assertLess(scores['ssim_unaligned'],1)
        self.assertAlmostEqual(scores['msssim'],1)
        self.assertLess(scores['msssim_unaligned'],1)
        legacy = self.match(a,b,legacy=True)
        self.assertEqual(legacy['dx'],0)
        x,y = a/255.,b/255.
        blur = lambda z: gaussian_filter(z,1.5,radius=5)
        mx,my = blur(x),blur(y)
        expected = (2*mx*my+.0001)*(2*(blur(x*y)-mx*my)+.0009)/((mx**2+my**2+.0001)*(blur(x*x)-mx**2+blur(y*y)-my**2+.0009))
        mask = maximum_filter((a>30)|(b>30),size=11)
        self.assertAlmostEqual(legacy['ssim_raw'],expected[mask].mean(),places=9)
        self.assertLess(self.match(a,np.roll(a,10,axis=1))['ssim'],1)

    def test_chamfer_matches_pairwise_euclidean(self):
        from scipy.spatial.distance import cdist
        a = drawing()
        b = cv2.ellipse(drawing()*0,(75,90),(45,40),15,0,290,255,7)
        scores = self.match(a,b)
        src,dst = [np.argwhere(self.make(z)['skeleton']) for z in [a,b]]
        costs = cdist(src,dst+[scores['dy'],scores['dx']])/129
        for axis,direction in [(1,'extra'),(0,'missing')]:
            distances = costs.min(axis=axis)
            self.assertAlmostEqual(scores[f'chamfer_{direction}_mean'],distances.mean(),places=6)
            self.assertAlmostEqual(scores[f'chamfer_{direction}_p95'],np.quantile(distances,.95),places=6)

    def test_training_only_and_exports(self):
        for v in ['A','B']:
            g=setup_geometry(v)
            rows=[dict(ink=a,y=0,id='secret',group='private',png=cv2.imencode('.png',a)[1].tobytes())
                  for a in [drawing(),drawing(False)]]
            with tempfile.TemporaryDirectory() as out:
                p=Path(out)
                args = [p/d for d in ['model','reports','private']]
                with self.assertRaises(ValueError):
                    g['profile_bank']([dict(rows[0],split='test')],*args)
                with self.assertRaises(ValueError):
                    g['profile_bank']([dict(rows[0],kind='reviewed_invalid',valid=0)],*args)
                bank=g['profile_bank'](rows,*args)
                self.assertEqual(bank[0]['components']['median'],1.5)
                for f in ['structural_profiles','curvature_profiles','structural_feature_config']:
                    contents=(args[0]/(f+'.json')).read_text(encoding='utf8')
                    self.assertNotIn('secret',contents)
                    self.assertTrue(json.loads(contents))
                self.assertTrue((args[1]/'curvature_analysis.csv').is_file())
                self.assertTrue(list(args[2].rglob('*.png')))
                x,y=[g['prepare_shape'](r['ink']) for r in rows]
                result=g['compare_shape'](x,y,0,bank)
                self.assertEqual('chamfer' in result,v=='B')
                self.assertTrue(all(np.isfinite(list(result.values()))))
