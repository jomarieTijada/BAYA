"""Controlled fixtures for the local Chrome training renderer."""
import os
from pathlib import Path
import unittest

import numpy as np

try:
    from ml.v7 import capture
except ImportError:
    capture = None


def example(**changes):
    return dict(dict(valid=True, split="train", width=400, height=220,
                     strokes=[[[.2, .4], [.3, .5], [.4, .7]], [[.3, .15]]]), **changes)


class CaptureTests(unittest.TestCase):
    def test_only_reviewed_training_positives_get_derivatives(self):
        self.assertIsNotNone(capture)
        rows = [example(), example(valid=False), example(split="validation")]
        a = capture.variants(rows, seed=11)
        self.assertEqual(a, capture.variants(rows, seed=11))
        self.assertEqual(set(q["source_index"] for q in a), {0})
        self.assertGreater(len(a), 1)
        for q in a:
            self.assertEqual(len(q["strokes"][-1]), 1)
            self.assertTrue(all(0 <= v <= 1 for line in q["strokes"] for pt in line for v in pt))

    def test_topology_guard_rejects_clipped_missing_and_closed_variants(self):
        self.assertIsNotNone(capture)
        img = np.zeros((160,160), dtype=np.uint8)
        img[50,20:70] = 255
        img[26:33,40:48] = 255
        shift = np.roll(img, 2, axis=0)
        self.assertTrue(capture.compatible(img, shift))
        missing = img.copy()
        missing[26:33] = 0
        self.assertFalse(capture.compatible(img, missing))
        self.assertFalse(capture.compatible(img, np.roll(img, -20, axis=1)))
        loop = img.copy()
        loop[51:60,20] = loop[51:60,69] = loop[60,20:70] = 255
        self.assertFalse(capture.compatible(img, loop))

    @unittest.skipUnless(os.environ.get("BAYA_V7_CHROME") == "1", "set BAYA_V7_CHROME=1 to run local Chrome")
    def test_app_capture_keeps_tap_and_respects_pen_variation(self):
        self.assertTrue(Path("ml/v7/render.mjs").is_file())
        original, thin, thick, bare = capture.render([
            example(), example(weight=.9), example(weight=1.1),
            example(strokes=example()["strokes"][:1])])
        self.assertEqual(original.shape, (160,160))
        self.assertLess(thin.sum(), original.sum())
        self.assertLess(original.sum(), thick.sum())
        self.assertFalse(capture.compatible(original,bare))
        self.assertTrue(np.array_equal(capture.tensor([original])[0,0],
            ((1-original.astype(np.float32)/255)-np.float32(.485))/np.float32(.229)))
