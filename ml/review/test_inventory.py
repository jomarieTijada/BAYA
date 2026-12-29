import unittest
import numpy as np
from ml.review import inventory


class InventoryTests(unittest.TestCase):
    def test_scale_independent_path_fingerprint(self):
        self.assertEqual(inventory.path_digest([[[.1, .2]]]), inventory.path_digest([[[.10000001, .2]]]))
        self.assertNotEqual(inventory.path_digest([[[.1, .2]]]), inventory.path_digest([[[.3, .2]]]))

    def test_empty_raster_not_normalized_as_a_character(self):
        self.assertIsNone(inventory.normalize(np.zeros((120, 130), np.uint8)))

    def test_normalized_image_retains_disconnected_modifier(self):
        ink = np.zeros((80,100), np.uint8)
        ink[12:16, 40:44] = 255
        ink[40:48, 30:55] = 255
        out = inventory.normalize(ink)
        self.assertEqual(out.shape,(160,160))
        self.assertTrue((out[:40] > 30).any())
        self.assertTrue((out[120:] > 30).any())

    def test_near_duplicate_cross_partition_distinguished_from_same_session(self):
        data = np.array([[1.,0.],[1.,.01],[1.,.02],[0.,1.]])
        meta = [dict(split="train", session_id="one", target="a"),
                dict(split="train", session_id="one", target="a"),
                dict(split="validation", session_id="two", target="ta"),
                dict(split="validation", session_id="three", target="a")]
        s = inventory.near(data,meta)["0.995"]
        self.assertEqual(s["pairs"], 3)
        self.assertEqual(s["cross_partition"],2)
        self.assertEqual(s["cross_label"],2)
        self.assertEqual(s["cross_session"],2)

    def test_same_modifier_shape_does_not_authorize_relabelling(self):
        lines = [[(.05,.5),(.87,.5)],[(.4,.7),(.6,.7)],[(.5,.6),(.5,.8)]]
        self.assertEqual(inventory.mark_geometry(lines,"virama")["screen"], "separate")
        self.assertEqual(inventory.mark_geometry(lines,"above")["screen"], "not_separate")
        self.assertNotIn("valid", inventory.mark_geometry(lines,"virama"))

    def test_reused_evaluation_and_external_never_train(self):
        self.assertEqual(inventory.partition("primary", "P01"), "train")
        self.assertEqual(inventory.partition("primary", "P13"), "validation")
        self.assertEqual(inventory.partition("primary", "P09"), "diagnostic")
        self.assertEqual(inventory.partition("external", "P01"), "diagnostic")

    def test_duplicate_quarantine_includes_all_partitions(self):
        rows = [{"flags": [], "path": "same", "split": s, "target": "a"}
                for s in ("train", "diagnostic")]
        report = inventory.duplicates(rows, "path")
        self.assertEqual(report["rows"], 2)
        self.assertEqual(report["cross_partition_groups"], 1)
        self.assertTrue(all("duplicate_path" in r["flags"] for r in rows))

    def test_only_matching_prompt_and_replay_path_used_for_queue_strata(self):
        index = {("a","abc"): {"accepted":False}}
        self.assertEqual(inventory.stratum("a","abc",index),"retry")
        self.assertEqual(inventory.stratum("ba","abc",index),"unscored")

    def test_any_shared_path_with_training_excludes_diagnostic_session(self):
        rows = [dict(session_id="ext",cohort="external",flags=["duplicate_path"]),
                dict(session_id="ext",cohort="external",flags=[]),
                dict(session_id="other",cohort="external",flags=[])]
        self.assertEqual(inventory.quarantine(rows), 1)
        self.assertIn("contaminated_session", rows[1]["flags"])
        self.assertFalse(rows[2]["flags"])

    def test_descriptive_reference_curve_excludes_training_and_flagged(self):
        rows = [dict(target=t, split=s, cohort="primary", flags=f)
                for t,s,f in (("a","train",[]),("b","train",[]),("a","validation",[]),
                              ("b","diagnostic",["duplicate_path"]))]
        score=inventory.coverage_curve(np.array([[1.,0.],[0.,1.],[1.,0.],[1.,0.]]),[0,1],rows)
        self.assertEqual(score["1"]["validation"]["n"],1)
        self.assertNotIn("diagnostic",score["1"])

    def test_manifest_paths_mapped_only_to_local_archive_members(self):
        from ml.review.legacy import inner_image
        self.assertEqual(inner_image("/content/input/images/a/001.png"), "images/a/001.png")
        for path in ("images/a/../x.png","outside/a.png","images/a/test.txt"):
            with self.assertRaises(ValueError):
                inner_image(path)
