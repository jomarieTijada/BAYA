"""Synthetic contracts only. No learner images, private records or labels."""
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image

from ml.review import review as source
from ml.v7.review import preflight, validate, ReviewError


class ReviewTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.folder = Path(self.temp.name)
        (self.folder / "images").mkdir()

    def example(self, sample=1, **extra):
        png = self.folder / "images" / f"img{sample}.png"
        img = Image.new("L", (48, 48), 255)
        img.putpixel((sample, 1), 0)
        img.save(png)
        row = dict(sample_id=f"img{sample}", session_id=f"s{sample}", participant_id="same",
                   writer_id=f"w{sample}", writer_confirmed=True, split="train",
                   target="ba", observed="be_bi", valid=True, ambiguous=False,
                   acceptable_variation=True, modifier="above", defect="none",
                   decision="accept", reviewers=["rev1", "rev2"], reviewed_at="2026-10-03T00:00:00Z",
                   expert_confirmed=True, source="original", image_path=f"images/img{sample}.png",
                   image_sha256=hashlib.sha256(png.read_bytes()).hexdigest(),
                   strokes=[[[.2, .3], [.3, .5], [.4, .4]], [[.3, sample/20]]], width=200, height=200)
        row.update(extra)
        try:
            row["review_digest"] = source.sample_digest(row)
        except ValueError:
            row["review_digest"] = None  # A malformed coordinate cannot be signed off.
        return row

    def test_empty_and_sparse_manifests_do_not_authorize_training(self):
        manifest = self.folder / "reviews.json"
        for data in [[], [self.example()]]:
            manifest.write_text(json.dumps(data))
            with self.assertRaises(ReviewError):
                preflight(manifest)

    def test_export_cannot_relabel_a_path_or_bypass_vote_consensus(self):
        from ml.v7.review import verify_export
        r = self.example(writer_id="author1")
        keys = ("decision","valid","ambiguous","observed","modifier","defect","acceptable_variation")
        vote = {key:r[key] for key in (*keys,"reviewed_at","sample_id","expert_confirmed","image_sha256",
                                       "review_digest")}
        votes = {r["sample_id"]:[dict(vote,reviewer=reviewer.upper()) for reviewer in r["reviewers"]]}
        base = {k:v for k,v in r.items() if k not in (*keys,"source","expert_confirmed","reviewers",
                "writer_id","writer_confirmed","reviewed_at","review_digest")}
        queue = [dict(base,flags=[],group="test")]
        authors = {r["session_id"]:r["writer_id"].upper()}
        verify_export([r],queue,votes,authors)
        for change in (dict(strokes=[]), dict(observed="na"),dict(writer_id="other")):
            with self.assertRaises(ReviewError):
                verify_export([{**r, **change}],queue,votes,authors)
        with self.assertRaises(ReviewError):
            verify_export([r],queue,{},authors)
        votes[r["sample_id"]][0]["review_digest"] = "0"*64
        with self.assertRaises(ReviewError):
            verify_export([r],queue,votes,authors)

    def test_live_export_round_trip_reaches_class_coverage_gate(self):
        # Four disposable originals meet the reference requirement for exactly one class.
        records = [self.example(i, writer_id=f"writer{i}") for i in range(1,5)]
        keys = (*source.VOTE_KEYS,"sample_id","reviewed_at","expert_confirmed","image_sha256","review_digest")
        votes = [{key:r[key] for key in keys} for r in records]
        samples = {r["sample_id"]:dict({key:r[key] for key in source.SAMPLE_KEYS},
                                        flags=[],group="fixture") for r in records}
        (self.folder/"queue.json").write_text(json.dumps(list(samples.values())))
        (self.folder/"votes.jsonl").write_text("\n".join(
            json.dumps(dict(vote,reviewer=n)) for vote in votes for n in ("Rev1","Rev2")))
        (self.folder/"writers.json").write_text(json.dumps(
            {r["session_id"]:r["writer_id"].upper() for r in records}))
        with patch.object(source, "WORK", self.folder), patch("ml.v7.review.WORK", self.folder):
            source.publish(samples, source.collect(samples))
            path = self.folder/"adjudicated.json"
            self.assertEqual(json.loads(path.read_bytes()),records)
            with self.assertRaisesRegex(ReviewError,"58/59 classes"):
                preflight(path)

    def test_known_invalid_retains_observed_identity_and_unknown_is_distinct(self):
        cases = [self.example(), self.example(2, valid=False, defect="bridge", decision="reject", acceptable_variation=False),
                 self.example(3, observed="no_class", modifier="not_applicable",
                              valid=False, decision="reject", defect="unrelated", acceptable_variation=False)]
        records = validate(cases, self.folder)
        self.assertEqual([r["observed"] for r in records], ["be_bi", "be_bi", "no_class"])
        self.assertEqual([r["valid"] for r in records], [True, False, False])

    def test_unrelated_inputs_have_distinct_observation_and_modifier(self):
        for defect, observed, modifier in [("unrelated","ba","none"), ("bridge","no_class","not_applicable"),
                                           ("unrelated","no_class","above")]:
            record = self.example(defect=defect, observed=observed, modifier=modifier,
                                  decision="reject", valid=False, acceptable_variation=False)
            with self.subTest(defect=defect,observed=observed,modifier=modifier), self.assertRaises(ReviewError):
                validate([record], self.folder)

    def test_bound_digest_rejects_post_review_path_or_split_changes(self):
        r = self.example()
        for edits in [dict(review_digest="0"*64),dict(width=201),dict(split="validation"),
                      dict(strokes=[[[.2,.2],[.4,.4]]])]:
            with self.subTest(change=list(edits)), self.assertRaises(ReviewError):
                validate([{**r, **edits}], self.folder)

    def test_image_binding_matches_review_interface_name(self):
        record = self.example(sample_id="different")
        with self.assertRaises(ReviewError):
            validate([record], self.folder)

    def test_review_gate_rejects_unverified_or_inconsistent_evidence(self):
        for bad in [dict(writer_confirmed=False), dict(writer_id=""), dict(expert_confirmed=False),
                    dict(ambiguous=True), dict(reviewers=["rev1", "REV1"]), dict(reviewed_at=""),
                    dict(observed="ra"), dict(observed="no_class"), dict(modifier="below"),
                    dict(valid=False), dict(source="synthetic"), dict(decision="uncertain"),
                    dict(acceptable_variation=False), dict(defect="uncertain",valid=False,
                                                          acceptable_variation=False,decision="reject"),
                    dict(image_sha256="0"*64), dict(image_path="../other"), dict(split="test"),
                    dict(strokes=[[[.1, float("nan")]]]), dict(width=0)]:
            with self.subTest(change=list(bad)), self.assertRaises(ReviewError):
                validate([self.example(**bad)], self.folder)

    def test_writer_session_image_and_stroke_leakage_blocked(self):
        row = self.example()
        for conflict in [dict(writer_id="w1"), dict(writer_id="W1"), dict(session_id="s1"), dict(sample_id="img1"),
                         dict(strokes=row["strokes"]),
                         dict(image_sha256=row["image_sha256"],image_path=row["image_path"])]:
            with self.subTest(conflict=list(conflict)), self.assertRaises(ReviewError):
                validate([row, self.example(2, split="validation", **conflict)], self.folder)
