"""Isolated reviewer and curator journals. Never write to the live queue."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from ml.review import review as r
from ml.review.screen import screen, display_name


def row(i, target="da_ra"):
    sid=f"x{i}"
    return dict(sample_id=sid, image_path=f"images/{sid}.png", image_sha256=r.sha(b"fixture"),
                target=target, width=100,height=100,strokes=[[[0,0],[.4,.7]]],
                group="pass",session_id="fixture",participant_id="fixture",split="train",flags=[])


class GalleryTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        folder=Path(tmp.name)
        work=patch.object(r,"WORK",folder)
        work.start()
        self.addCleanup(work.stop)
        (folder/"images").mkdir()
        self.rows={x["sample_id"]:x for x in (row(1),row(2),row(3,"d"))}
        for item in self.rows.values():
            (folder/item["image_path"]).write_bytes(b"fixture")

    def session(self, mode="curator", who="person"):
        s=r.Gallery(self.rows,mode,who)
        self.addCleanup(s.db.close)
        return s

    def test_complete_display_and_guides(self):
        targets=r.LABELS["classes"][:-1]
        self.assertEqual(len(targets),59)
        self.assertEqual(len(set(map(display_name,targets))),59)
        expected={"da_ra":"DA/RA","d":"D/R","de_di":"DE/DI/RE/RI","do_du":"DO/DU/RO/RU"}
        for t in targets:
            self.assertEqual(display_name(t),expected.get(t,t.replace("_","/").upper()))
            self.assertTrue((r.GUIDES/(t+".png")).read_bytes().startswith(b"\x89PNG"))
        self.assertNotIn("r",targets)

    def test_screen_all_classes_prioritizes_flags_and_retry_without_decisions(self):
        items=[row(i,t) for i,t in enumerate(r.LABELS["classes"][:-1])]
        items.extend([dict(row(70),group="retry"),dict(row(71),flags=["duplicate_path"])])
        scores=screen(items)
        self.assertEqual(len(scores),61)
        self.assertGreater(scores["x70"][0],scores["x6"][0])
        self.assertGreater(scores["x71"][0],scores["x6"][0])
        self.assertTrue(all("decision" not in x for x in items))

    def test_bulk_undo_resume_and_isolation(self):
        s=self.session()
        s.apply(["x1","x2"],"accept")
        with self.assertRaises(ValueError):
            s.apply(["x1","x3"],"reject")
        s.apply(["x1"],"uncertain")
        s=self.session()
        self.assertEqual(s.current["x1"]["decision"],"uncertain")
        s.undo()
        self.assertEqual(s.current["x1"]["decision"],"accept")
        self.assertFalse(self.session("expert").current)
        self.assertFalse(r.collect(self.rows))
        s.undo()
        self.assertFalse(self.session().current)

    def test_independent_requires_session_attestation_and_never_guesses_identity(self):
        s=self.session("expert")
        with self.assertRaises(ValueError):
            s.apply(["x1"],"accept")
        s.attested=True
        with self.assertRaises(ValueError):
            s.apply(["x1","x2"],"accept")
        s.apply(["x1"],"accept")
        self.assertNotIn("observed",s.current["x1"])
        self.assertFalse(r.collect(self.rows))
        s.apply(["x1"],"accept",observed="ta")
        self.assertEqual(r.collect(self.rows)["x1"][0]["observed"],"ta")
        other=self.session("expert","other")
        self.assertFalse(other.current)
        other.attested=True
        other.apply(["x1"],"accept",observed="ta")
        self.assertEqual(r.consensus(r.collect(self.rows)["x1"])["observed"],"ta")
        self.assertNotIn("x1",self.session("expert","third").available)
        other.undo()
        self.assertIsNone(r.consensus(r.collect(self.rows)["x1"]))

    def test_old_votes_are_preserved_and_read_only(self):
        vote=dict(sample_id="x1",reviewer="Person",expert_confirmed=True,observed="a",
                  modifier="not_applicable",defect="none",decision="accept",valid=True,
                  acceptable_variation=True,ambiguous=False,reviewed_at="2026-12-27T00:00:00+00:00",
                  image_sha256=self.rows["x1"]["image_sha256"],review_digest=r.sample_digest(self.rows["x1"]))
        path=r.WORK/"votes.jsonl"
        path.write_text(json.dumps(vote))
        original=path.read_bytes()
        s=self.session("expert")
        self.assertIn("x1",s.locked)
        s.attested=True
        with self.assertRaises(ValueError):
            s.apply(["x1"],"reject")
        s.apply(["x2"],"uncertain")
        s.undo()
        self.assertEqual(path.read_bytes(),original)
        self.assertEqual(r.collect(self.rows)["x1"],[vote])

    def test_changed_drawing_and_stale_windows_fail_closed(self):
        s=self.session()
        stale=self.session()
        s.apply(["x1"],"reject",defect="loop")
        with self.assertRaises(ValueError):
            stale.apply(["x1"],"accept")
        (r.WORK/"images/x2.png").write_bytes(b"changed")
        with self.assertRaises(ValueError):
            s.apply(["x2"],"accept")
        self.assertNotIn("x2",s.current)
