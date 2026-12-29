"""Run with python -m unittest ml.v7_colab.test_vectors."""
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import numpy as np
import cv2
from PIL import Image, ImageDraw


def sample(label="be_bi", split="train", ident="1"):
    png = io.BytesIO()
    im = Image.new("RGBA", (200, 100))
    draw = ImageDraw.Draw(im)
    draw.line([(50, 75), (100, 38), (150, 75)], width=6, fill="black")
    draw.ellipse((97, 7, 103, 13), fill="black")
    im.save(png, format="PNG")
    return dict(id=ident, split=split, paths=[[[.25,.75],[.5,.38],[.75,.75]], [[.5,.1]]],
                w=200, h=100, pen=6, png=png.getvalue(), target=label,
                y=3, kind="provisional", weight=.2, valid=1, group=ident, writer=None)


class VectorPipeline(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        scope = dict(MAP={"be_bi": ["b","above"], "b":["b","virama"], "ba":["b","none"]},
                     DISPLAY=["A","B","BA","BE/BI"])
        for name in ["render.py", "edits.py"]:
            path = Path(__file__).with_name(name)
            if path.exists():
                exec(compile(path.read_text(encoding="utf-8"), str(path), "exec"), scope)
        cls.f = scope

    def setup_render(self, temp):
        self.assertIn("choose_render", self.f.keys())
        return self.f["choose_render"]([sample(), sample(split="validation",ident="2")], temp)

    def test_v6_uses_white_composite_and_exact_inverse_affine(self):
        self.assertIn("v6_png", self.f.keys())
        row = sample()
        mask = np.array(Image.open(io.BytesIO(row["png"])))[:,:,3]
        y,x=np.where(mask)
        k=1.34*(x.max()-x.min()+1)/160
        expected = Image.fromarray(mask).transform((160,160),Image.Transform.AFFINE,
            (k,0,(x.max()+x.min())/2-80*k,0,k,(y.max()+y.min())/2-80*k),
            resample=Image.Resampling.BILINEAR)
        np.testing.assert_array_equal(self.f["v6_png"](row), np.array(expected))

    def test_ignore_diagnostics_and_preserve_physical_aspect_taps_and_raster(self):
        with TemporaryDirectory() as td:
            cfg = self.setup_render(Path(td))
            rows=[sample(),sample(split="validation",ident="2"),dict(sample(),split="diagnostic",png=None,pen=500)]
            self.assertEqual(json.loads(json.dumps(cfg)),self.f["choose_render"](rows,Path(td)))
            self.assertTrue(list(Path(td).glob("*.csv")))
            for row in [sample(),dict(sample(),paths=[])]:
                im=self.f["render"](row,cfg)
                self.assertEqual(im.dtype,np.uint8)
                self.assertEqual(im.shape,(160,160))
                y,x=np.where(im>100)
                self.assertAlmostEqual(np.ptp(x)/np.ptp(y),1.5,delta=.12)
                self.assertEqual(cv2.connectedComponents((im>100).astype("uint8"))[0],3)
                self.assertLess(abs(float(x.max()+x.min())-159),3)

    def test_augment_changes_images_without_merging_taps_or_clipping(self):
        with TemporaryDirectory() as td:
            cfg = self.setup_render(Path(td))
            self.assertIn("augment",self.f.keys())
            rng=np.random.default_rng(42)
            batch=[self.f["augment"](sample(),cfg,rng) for _ in range(16)]
            self.assertGreater(len({im.tobytes() for im in batch}),6)
            for im in batch:
                self.assertEqual(cv2.connectedComponents((im>100).astype("uint8"))[0],3)
                self.assertFalse(im[[0,-1],:].any() or im[:,[0,-1]].any())

    def test_synthetic_fixtures_replay_without_private_inputs(self):
        with TemporaryDirectory() as td:
            cfg = self.setup_render(Path(td))
            folder=Path(td)/"preprocessing_fixtures"
            self.assertTrue((folder/"inputs.json").is_file())
            fixtures=json.loads((folder/"inputs.json").read_text())
            self.assertGreaterEqual(len(fixtures),2)
            for key,row in fixtures.items():
                self.assertNotIn("id",row)
                if not row["paths"]:
                    row["png"]=(folder/(key+"_input.png")).read_bytes()
                expected=np.asarray(Image.open(folder/(key+"_output.png")))
                np.testing.assert_array_equal(expected,self.f["render"](row,cfg))

    def test_ambiguous_modifier_excluded_and_no_supervision_on_validation(self):
        with TemporaryDirectory() as td:
            cfg = self.setup_render(Path(td))
            self.assertIn("variants",self.f.keys())
            rng=np.random.default_rng(0)
            row=sample(split="validation")
            out={key:(im,kind) for key,im,kind in self.f["variants"](row,cfg,rng)}
            self.assertEqual(out["missing_kudlit"][1],"ambiguous")
            self.assertEqual(out["scribbles"][1],"unrelated")
            self.assertFalse(self.f["negative"](row,cfg,rng)[2])
            self.assertGreater(self.f["unrelated"](cfg,rng).sum(),0)
            for key in ("portrait","landscape","reversed_direction","stroke_order","pen_lift"):
                np.testing.assert_array_equal(out[key][0],self.f["render"](row,cfg))
            cross=dict(sample("b"),paths=[[[.25,.35],[.75,.35]], [[.45,.8],[.55,.8]], [[.5,.7],[.5,.9]]])
            out={key:kind for key,_,kind in self.f["variants"](cross,cfg,rng)}
            self.assertEqual(out["missing_pangkaltas"],"ambiguous")
            self.assertIn("malformed_pangkaltas",out)

    def test_benchmark_repeats_and_distinguishes_synthetic_groups(self):
        with TemporaryDirectory() as td:
            cfg = self.setup_render(Path(td))
            self.assertIn("variants",self.f.keys())
            def benchmark():
                return {k:(im.tobytes(),kind) for k,im,kind in
                        self.f["variants"](sample(),cfg,np.random.default_rng(13))}
            out=benchmark()
            self.assertEqual(out,benchmark())
            self.assertEqual(out["duplicate_kudlit"][1],"structural")
            self.assertNotEqual(out["thin"][0],out["thick"][0])
            self.assertNotEqual(out["large"][0],out["small"][0])
            self.assertEqual({key for key,(_,kind) in out.items() if kind=="unrelated"},
                             {"scribbles","random_lines","zigzags","unrelated_symbols"})
            rng=np.random.default_rng(41)
            eligible=[self.f["negative"](sample(),cfg,rng) for _ in range(12)]
            self.assertTrue(any(ok for im,key,ok in eligible))
            self.assertFalse(any(key=="missing_kudlit" and ok for im,key,ok in eligible))

    def test_thin_benchmark_still_stresses_a_thin_selected_model(self):
        with TemporaryDirectory() as td:
            cfg=self.setup_render(Path(td))
            cfg["width"]=cfg["augmentation"]["widths"][0]
            row=sample()
            thin=next(im for key,im,kind in self.f["variants"](row,cfg,np.random.default_rng(0))
                      if key=="thin")
            self.assertLess(int(thin.sum()),int(self.f["render"](row,cfg).sum()))


if __name__ == "__main__":
    unittest.main()
