"""Run from the repository root. No external stroke recordings are required."""
import json
import unittest
from pathlib import Path
from types import SimpleNamespace

import numpy as np
from jsonschema import Draft202012Validator

from cases import KNOWN
from extract import variant_of
from geometry import Profile, directed, regions
from study import Study, freeze


class StudyTests(unittest.TestCase):
    def test_distance_direction_and_alignment(self):
        mask = np.zeros((160, 160), dtype=np.uint8)
        mask[40:110, 50] = 1
        full = Profile(mask)
        shifted = Profile(np.roll(mask, 4, axis=1))
        self.assertEqual(directed(shifted, full, 4, 0), (0, 0))
        mask[80:, :] = 0
        short = Profile(mask)
        self.assertEqual(directed(short, full, 0, 0), (0, 0))
        mean, local = directed(full, short, 0, 0)
        self.assertGreater(local, mean)
        self.assertGreater(mean, 0)

    def test_interior_hole(self):
        mask = np.zeros((160, 160), dtype=np.uint8)
        mask[40:120, 40:120] = 1
        mask[60:100, 60:100] = 0
        self.assertEqual(regions(mask), (1, 1))
        mask[70:90, :80] = 0
        self.assertEqual(regions(mask), (1, 0))

    def test_reference_consistency(self):
        study = SimpleNamespace(coherent=np.array([[True, True, False]]),
                                X={"extra": np.array([[0, 9, 0]]), "missing": np.array([[9, 0, 0]])})
        self.assertFalse(Study.passes(study, {"extra": 1, "missing": 1})[0])
        self.assertTrue(Study.passes(study, {"extra": 1, "missing": 9})[0])

    def test_freeze_excludes_holdout(self):
        for split in ("test", "regression"):
            with self.assertRaises(AssertionError):
                freeze(SimpleNamespace(rows=[{"split": "validation"}, {"split": split}]))

    def test_unmodified_band_is_ambiguous(self):
        self.assertEqual(variant_of({"target": "e_i", "variant": "duplicate"}), "ambiguous-band")
        self.assertEqual(variant_of({"target": "bo_bu", "variant": "duplicate"}), "duplicate")

    def test_review_contract(self):
        schema = json.loads(Path("docs/word-recognition/baya-v6-annotation.schema.json").read_text(encoding="utf-8-sig"))
        Draft202012Validator.check_schema(schema)
        check = Draft202012Validator(schema).is_valid
        self.assertEqual(set(schema["$defs"]["character"]["enum"]), set(KNOWN))
        original = dict(sampleId="1", sourceGroupId="a1", writerId="w1", sessionId="s1",
                        source="original", promptMode="independent", intendedCharacter="ba",
                        observedIdentity="a", validity="valid", defects=[], width=160, height=160,
                        strokes=[[dict(x=1, y=1, tMs=0)]], captureVersion="1", reviewerIds=["r1"],
                        reviewStatus="expert_confirmed", rubricVersion="1", partition="test")
        self.assertTrue(check(original))
        self.assertFalse(check(dict(original, source="synthetic_edit")))
        self.assertFalse(check(dict(original, reviewStatus="pending")))
        self.assertFalse(check(dict(original, validity="recognizable_malformed")))
        self.assertTrue(check(dict(original, validity="recognizable_malformed", defects=["extra_stroke"])))
        self.assertFalse(check(dict(original, validity="no_class")))
        self.assertTrue(check(dict(original, validity="no_class", observedIdentity="no_class")))


if __name__ == "__main__":
    unittest.main()
