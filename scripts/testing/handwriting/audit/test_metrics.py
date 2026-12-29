"""Run with python -m unittest discover -s scripts/testing/handwriting/audit."""
import unittest
from audit_metrics import summarize, pair


def row(variant="original", accepted=False, predicted="a", confidence=.9, validity=.9):
    return dict(target="a", predicted=predicted, variant=variant, accepted=accepted,
                confidence=confidence, validity=validity, ms=10.0)


class AuditTests(unittest.TestCase):
    def test_records_only_original_stroke_counts_by_form(self):
        from audit_metrics import capture_stats
        mapping = {"k": ["ka", "virama"], "ko_ku": ["ka", "below"], "h": ["ha", "virama"]}
        cases = [("k", "ko_ku", [1, 3]), ("h", "no_class", [2, 2, 2])]
        self.assertEqual(capture_stats(cases, mapping).get("virama"),
                         dict(n=2, median_points=5, single_point_stroke=1,
                              predicted_form={"below": 1, "no_class": 1}, same_base_below=1))

    def test_excludes_ambiguous_and_keeps_insufficient(self):
        rows = [row(), row("touch-gap", True), row("pose", True), row("bridge", True),
                dict(target="a", variant="omit", accepted=False, reason="insufficient-input", ms=1),
                dict(row("scribble", True), target="no_class")]
        d = summarize(rows)
        self.assertEqual(d["groups"]["invalid"], [2, 3])
        self.assertEqual(d["groups"]["matched_structure"], [1, 1])
        self.assertEqual(d["groups"]["variations"], [1, 1])
        self.assertEqual(d["groups"]["ambiguous"], [1, 1])

    def test_funnel_requires_same_row_and_inclusive_thresholds(self):
        d = summarize([row(predicted="ba"), row(confidence=.79), row(validity=.84),
                       row(), row(accepted=True, confidence=.8, validity=.85)])
        self.assertEqual(d["funnel"], [5, 4, 3, 2, 1])
        self.assertEqual(d["confusions"], [["a", "ba", 1]])
        self.assertEqual(d["groups"]["invalid"], [0, 0])

    def test_rejects_unrecognized_or_inconsistent_evidence(self):
        for bad in [row("unregistered"), row(accepted=True, predicted="ba"),
                    row(confidence=float("nan")), row(validity=2), row(accepted="false")]:
            with self.assertRaises(ValueError):
                summarize([row(), bad])

    def test_pairing_rejects_different_inputs_and_counts_both_directions(self):
        a = dict(sha256="same", rows=[row(), row("bridge", True)])
        b = dict(sha256="same", rows=[row(accepted=True), row("bridge")])
        self.assertEqual(pair(a, b), {"original": [1, 0], "bridge": [0, 1]})
        for bad in [dict(b, sha256="other"), dict(b, rows=b["rows"][::-1]), dict(b, rows=[])]:
            with self.assertRaises(ValueError):
                pair(a, bad)

