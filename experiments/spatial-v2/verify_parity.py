"""Compare browser output with the release's Python LiteRT and SciPy/OpenCV equations."""
import json
from pathlib import Path
import sys
import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.special import expit, softmax
from ai_edge_litert.interpreter import Interpreter

ROOT = Path(__file__).resolve().parents[2] / "ml/models/resnet18-spatial-v2"
def config(name):
    return json.loads((ROOT / name).read_text(encoding="utf8"))

cfg = config("preprocessing.json")
labels = config("labels.json")
policy = config("geometry_policy.json")
size = cfg["input_size"]


def prepare(path):
    with Image.open(path) as source:
        rgba = source.convert("RGBA")
        white = Image.new("RGBA", rgba.size, "white")
        white.alpha_composite(rgba)
        gray = np.asarray(white.convert("L"))
    y, x = np.where(gray < 225)
    side = max(np.ptp(x)+1, np.ptp(y)+1, 10) * 1.34
    scale = size / side
    matrix = np.float32([[scale, 0, size/2-scale*(x.min()+x.max())/2],
                         [0, scale, size/2-scale*(y.min()+y.max())/2]])
    resized = cv2.warpAffine(gray, matrix, (size, size), flags=cv2.INTER_LINEAR, borderValue=255)
    ink = (255-resized.astype(np.float32))/255
    rgb = np.repeat((1-ink)[None], 3, axis=0)
    x = (rgb-np.float32(cfg["rgb_mean"])[:, None, None])/np.float32(cfg["rgb_std"])[:, None, None]
    return ink, x[None]


def geometry(ink, label):
    mask = ink > policy["mask_ink_threshold"]
    dl = distance_transform_edt(~mask)
    best = None
    shift = policy["alignment_shift_px"]
    tol = policy["tolerance_px"]
    for i, path in enumerate(sorted((ROOT/"reference_templates"/label).glob("*.png"))):
        ref = (cv2.imread(str(path), cv2.IMREAD_GRAYSCALE) == 0).astype(np.uint8)
        for dx, dy in [(0,0),(-shift,0),(shift,0),(0,-shift),(0,shift)]:
            aligned = cv2.warpAffine(ref, np.float32([[1,0,dx],[0,1,dy]]), (size,size),
                                     flags=cv2.INTER_NEAREST).astype(bool)
            dr = distance_transform_edt(~aligned).astype(np.float32)
            p, r = np.mean(dr[mask] <= tol), np.mean(dl[aligned] <= tol)
            f = 2*p*r/max(1e-9,p+r)
            cham = (dr[mask].mean()+dl[aligned].mean())/2
            if best is None or (f,-cham) > (best["fscore"],-best["chamfer_px"]):
                extra = (mask & (dr > tol)).astype(np.uint8)
                stats = cv2.connectedComponentsWithStats(extra,connectivity=8)[2]
                best = dict(precision=p,coverage=r,fscore=f,chamfer_px=cham,
                            extra_component_fraction=max(stats[1:,4],default=0)/mask.sum(),
                            template=i,dx=dx,dy=dy)
    return best


def runner(name):
    model = Interpreter(model_path=str(ROOT/f"BAYA_ResNet18_{name}.tflite"),num_threads=2)
    model.allocate_tensors()
    return model.get_signature_runner()


def main():
    spatial, validity = runner("spatial"), runner("validity")
    rows = json.loads(Path(sys.argv[1]).read_text())
    assert [r["target"] for r in rows] == labels["classes"]
    for row in rows:
        label = row["target"]
        ink, x = prepare(ROOT/"reference_templates"/label/"00.png")
        result = spatial(args_0=x)
        heads = [result[f"output_{i}"][0] for i in range(5)]
        assert row["label"] == labels["classes"][heads[0].argmax()]
        assert row["base"] == labels["bases"][heads[1].argmax()]
        assert row["modifier"] == labels["modifiers"][heads[2].argmax()]
        np.testing.assert_allclose(row["confidence"],softmax(heads[0]).max(),atol=1e-5)
        np.testing.assert_allclose(row["validity"],expit(validity(args_0=x)["output_0"].item()),atol=1e-5)
        np.testing.assert_allclose(row["box"],heads[4],atol=1e-5)
        if row["xy"] is not None:
            np.testing.assert_allclose(row["xy"],heads[3],atol=1e-5)
        metrics = geometry(ink,label)
        for key,value in metrics.items():
            np.testing.assert_allclose(row["geometry"][key],value,atol=1e-5,err_msg=label+" "+key)
    print(f"Browser/Python parity on {len(rows)} classes, including template selection and both networks.")


if __name__ == "__main__":
    main()
