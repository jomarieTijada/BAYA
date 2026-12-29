"""Artificial arrays only, never treated as handwriting evidence."""
import os
from pathlib import Path
import tempfile
import unittest
import numpy as np

from ml.v7.review import CLASSES, ReviewError
from ml.v7 import training


def row(token, author, valid=True, split="train"):
    return dict(observed=token, writer_id=author, valid=valid, split=split,
                defect="none" if valid else "bridge")


class TrainingTests(unittest.TestCase):
    @unittest.skipUnless(os.environ.get("BAYA_V7_SMOKE") == "1", "CPU-only synthetic model round trip")
    def test_synthetic_optimizer_checkpoint_and_export(self):
        import torch
        torch.set_num_threads(2)
        torch.manual_seed(5)
        rng = np.random.default_rng(5)
        rows = [row(y, "A", y!="no_class") for y in CLASSES] + [
            row("ba","B"), row("ba","C",False),
            row("ba","D",split="validation"), row("no_class","D",False,"validation")]
        groups = [[rng.integers(0,256,(160,160),dtype=np.uint8)] for _ in rows]
        model = training.Network()
        cfg = training.Config(epochs=1, batch=8, balance=True, triplet_weight=.1)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)
            self.assertEqual(training.fit(model,rows,groups,cfg,path), 1)
            self.assertTrue((path/"best.pt").is_file())
            check = training.convert(model,[g[0] for g in groups[-2:]],path)
            self.assertEqual(check["cases"], 2)
            self.assertLessEqual(max(check["max_abs_error"]), 1e-4)

    def test_pair_mining_requires_other_writer_and_training_only(self):
        rows = [row("ba","A"), row("ba","A"), row("ba","B"),
                row("ba","C",False), row("bo_bu","D"), row("na","E"),
                row("ba","F",split="validation"), row("no_class","G",False)]
        groups = training.pair_pools(rows)
        self.assertEqual(set(groups), {0,1,2})
        self.assertEqual(set(groups[0][0]), {2})
        self.assertEqual(set(groups[0][1]), {3,4})

    def test_train_only_four_diverse_writers(self):
        rows = [row("ba", x) for x in "AABCD"] + [
            row("ba","E",False), row("ba","F",split="validation")]
        matrix = np.eye(len(rows),dtype=np.float32)
        selected = training.references(rows, matrix, "ba")
        self.assertEqual({rows[i]["writer_id"] for i in selected}, set("ABCD"))
        with self.assertRaises(ReviewError):
            training.references(rows[:4], matrix[:4], "ba")

    def test_equal_writer_selection_weight_and_fixed_raw_floor(self):
        report = training.summary([row("ba","A"),row("ba","A"),row("ba","B"),
                                   row("ba","B",False),row("no_class","C",False)],
                                  np.array([2,2,2,2,59]), np.array([.80,.95,.799,.80,.9]),
                                  np.array([.8,.9,.9,.5,.9]), np.array([1.,1.,2.,4.,5.]))
        self.assertEqual(report["writer_loss"], 3)
        self.assertEqual(report["valid"], {"n":3,"accepted":2})
        self.assertEqual(report["invalid"], {"n":2,"accepted":1})
        self.assertEqual(report["by_class"]["ba"]["invalid_matching"], {"n":1,"accepted":1})
        self.assertEqual(len(report["by_class"]), len(CLASSES))
        self.assertEqual(report["by_class"]["ka"]["valid"]["n"], 0)

    def test_untouched_cohort_rejects_writer_overlap_or_missing_reservation(self):
        for roster in ([], ["A"], [" a "], ["A","B","B"], ["a"], ["X","x"]):
            with self.assertRaises(ReviewError):
                training.check_reserved([row("ba","A")], roster)
        training.check_reserved([row("ba","A")], ["X","Y"])

    def test_checkpoint_tie_preserves_first_minimum(self):
        self.assertEqual(training.best_epoch([.4,.3,.3,.5]), 2)
        with self.assertRaises(ReviewError):
            training.best_epoch([.4,float("nan")])

    def test_conversion_rejects_shape_mismatch_raw_gate_flip_and_nan(self):
        z = np.zeros((1,64), np.float32)
        z[0,0] = 1
        logits = np.zeros((1,60), np.float32)
        good = (logits, z, np.zeros((1,1), np.float32))
        for bad in ((logits,z.T,good[2]),(logits,z,good[2]-1e-7),(logits,z,good[2]+np.nan)):
            with self.assertRaises(ReviewError):
                training.parity(good, bad)
        self.assertEqual(training.parity(good, good), [0.,0.,0.])

    def test_preflight_fails_before_model_construction_or_artifact_creation(self):
        with tempfile.TemporaryDirectory() as tmp:
            manifest = Path(tmp)/"adjudicated.json"
            manifest.write_text("[]")
            out = Path(tmp)/"output"
            with self.assertRaises(ReviewError):
                training.run(manifest, ["X"], out, training.Config())
            self.assertFalse(out.exists())
