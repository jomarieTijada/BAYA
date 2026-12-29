"""Synthetic fixtures only. Run from the repository root."""
import io
import json
import tempfile
import zipfile
import unittest
from unittest.mock import patch
from datetime import datetime, timezone
from ml.review import review


class ReviewTests(unittest.TestCase):
    def test_duplicate_group_cannot_be_assigned_across_partitions(self):
        sessions = [{"session_id": "a", "split": "train"}, {"session_id": "b", "split": "validation"}]
        with self.assertRaises(ValueError):
            review.check_writers(sessions, {"a": "writer-A", "b": "writer-A"})

    def test_cross_platform_archive_names_never_escape(self):
        for name in ("../secret", "C:\\file", "/escape", "a/../../b"):
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w") as z:
                z.writestr(name, b"x")
            with zipfile.ZipFile(buf) as z, self.assertRaises(ValueError):
                review.check_zip(z)

    def test_review_rounds_cover_every_target_and_decision(self):
        rows = [{"target": t, "group": g, "sample_id": str(i)+t+g}
                for t in ("a", "ta", "b") for g in ("pass", "retry", "unscored") for i in range(3)]
        q = review.balanced(rows)
        self.assertEqual(len({r["target"] for r in q[:3]}), 3)
        self.assertEqual(len({(r["target"], r["group"]) for r in q[:9]}), 9)
        self.assertEqual(len(q), 27)

    def test_one_reviewer_never_confirms_a_label(self):
        self.assertIsNone(review.consensus([self.annotation("expert-A")]))

    def test_case_variants_are_one_reviewer_and_one_writer(self):
        with self.assertRaises(ValueError):
            review.consensus([self.annotation("expert-A"), self.annotation("EXPERT-a")])
        sessions = [{"session_id": "a", "split": "train"}, {"session_id": "b", "split": "validation"}]
        with self.assertRaises(ValueError):
            review.check_writers(sessions, {"a": "Writer-A", "b": "writer-a"})
        row = dict(sample_id="s",target="ba",group="pass")
        self.assertFalse(review.pending({"s":row},{"s":[self.annotation("EXPERT-a")]},"expert-A"))

    def test_unrelated_requires_no_class_and_inapplicable_modifier(self):
        reject = dict(self.annotation("expert-A"), valid=False, acceptable_variation=False,
                      decision="reject", observed="no_class", defect="unrelated")
        review.validate(reject)
        review.validate(dict(reject, observed="ta", defect="bridge", modifier="none"))
        for override in (dict(observed="ta"),dict(defect="bridge"),dict(defect="other"),dict(modifier="below")):
            with self.subTest(override=override), self.assertRaises(ValueError):
                review.validate(dict(reject, **override))

    def test_distinct_expert_votes_and_arbitration(self):
        a = self.annotation("expert-A")
        b = self.annotation("expert-B")
        c = self.annotation("expert-C")
        with self.assertRaises(ValueError):
            review.consensus([a, a])
        b.update(observed="ta", modifier="none")
        self.assertIsNone(review.consensus([a, b]))
        self.assertEqual(review.consensus([a, b, c])["observed"], "a")
        c.update(observed="pa", modifier="none")
        self.assertIsNone(review.consensus([a, b, c]))

    def test_no_prompt_override_invalid_or_ambiguous_status(self):
        for override in (dict(expert_confirmed=False), dict(observed="no_class"),
                         dict(ambiguous=True), dict(valid=False), dict(modifier="above"),
                         dict(defect="bridge"), dict(acceptable_variation=False)):
            with self.assertRaises(ValueError):
                review.validate({**self.annotation("expert-A"), **override})
        vote = self.annotation("expert-A")
        vote.update(observed="no_class", valid=False, acceptable_variation=False,
                    decision="reject", defect="unrelated")
        review.validate(vote)

    @staticmethod
    def annotation(reviewer):
        return dict(reviewer=reviewer, observed="a", modifier="not_applicable", decision="accept",
                    valid=True, defect="none", ambiguous=False, acceptable_variation=True,
                    expert_confirmed=True, reviewed_at=datetime.now(timezone.utc).isoformat())


class ReviewExportTests(unittest.TestCase):
    @staticmethod
    def sample(sid):
        return dict(sample_id=sid, image_sha256=review.sha(b"test"), session_id=sid,
                    participant_id="P01", split="train", target="ta",
                    image_path=f"images/{sid}.png", strokes=[[[.1,.2],[.3,.4]]],
                    width=240, height=300, flags=["duplicate"] if sid=="flagged" else [])

    @staticmethod
    def votes(row):
        return [dict(ReviewTests.annotation(name), sample_id=row["sample_id"],
                     image_sha256=row["image_sha256"], review_digest=review.sample_digest(row))
                for name in ("expert-A","expert-B")]

    def test_bind_review_to_original_drawing_and_partition(self):
        row=self.sample("normal")
        votes=self.votes(row)
        self.assertEqual(review.sample_digest(dict(reversed(list(row.items())))), votes[0]["review_digest"])
        with tempfile.TemporaryDirectory() as directory, patch.object(review,"WORK",review.Path(directory)):
            path=review.WORK/"votes.jsonl"
            path.write_text("".join(json.dumps(v)+"\n" for v in votes))
            self.assertEqual(len(review.collect({"normal":row})["normal"]),2)
            for override in (dict(strokes=[[[.2,.1]]]),dict(width=250),dict(height=100),
                             dict(sample_id="other"),dict(image_path="images/other.png"),
                             dict(image_sha256="a"*64),dict(session_id="other"),dict(participant_id="P02"),
                             dict(target="ka"),dict(split="validation")):
                changed = {"normal":dict(row, **override)}
                with self.subTest(field=list(override)):
                    with self.assertRaises(ValueError):
                        review.collect(changed)
                    with self.assertRaises(ValueError):
                        review.publish(changed,{"normal":votes})
            del votes[0]["review_digest"]
            path.write_text(json.dumps(votes[0])+"\n")
            with self.assertRaises(ValueError):
                review.collect({"normal":row})

    def test_display_must_use_the_recorded_image_path(self):
        row=self.sample("normal")
        with tempfile.TemporaryDirectory() as directory, patch.object(review,"WORK",review.Path(directory)):
            (review.WORK/"images").mkdir()
            (review.WORK/row["image_path"]).write_bytes(b"test")
            self.assertEqual(review.image_bytes(row),b"test")
            with self.assertRaises(ValueError):
                review.image_bytes(dict(row,image_path="images/wrong.png"))

    def test_uncertain_modifier_allowed_for_abstention(self):
        v=ReviewTests.annotation("expert-A")
        v.update(observed="uncertain", modifier="uncertain", decision="uncertain",
                 valid=False, acceptable_variation=False, ambiguous=True, defect="uncertain")
        review.validate(v)

    def test_export_requires_verified_writer_and_no_quarantine(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(review,"WORK",review.Path(directory)):
            (review.WORK/"images").mkdir()
            rows, votes = {}, {}
            for sid in ("normal","flagged","unknown"):
                (review.WORK/"images"/(sid+".png")).write_bytes(b"test")
                rows[sid]=self.sample(sid)
                votes[sid]=self.votes(rows[sid])
            (review.WORK/"writers.json").write_text(json.dumps({"normal":"Writer1","flagged":"writer2"}))
            review.publish(rows,votes)
            output=json.loads((review.WORK/"adjudicated.json").read_bytes())
            self.assertEqual([r["sample_id"] for r in output],["normal"])
            self.assertEqual((output[0]["target"],output[0]["observed"]),("ta","a"))
            self.assertEqual(output[0]["review_digest"],review.sample_digest(output[0]))
            self.assertEqual(output[0]["writer_id"],"writer1")
            self.assertEqual(output[0]["reviewers"],["expert-a","expert-b"])


if __name__ == "__main__":
    unittest.main()
