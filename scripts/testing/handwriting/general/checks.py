"""Summarize the opt-in WebGPU checks without publishing raw paths."""
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path
import numpy as np


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def percentiles(values):
    return dict(zip(("p50", "p95"), np.percentile(values, [50, 95]).round(2).tolist()))


def summary(base):
    form = read(base / "forms.json")
    word = read(base / "words.json")
    profile = form["summary"]["profile"]
    assert profile == "ocr_snn_ssim_generalized"
    with (base / "direct" / (profile + ".jsonl")).open() as handle:
        header = json.loads(next(handle))
        times = [row["ms"] for row in map(json.loads, handle) if row["variant"] == "original"]
    assert len(times) == 630
    web = base / "web"
    entry, = (web / "_expo/static/js/web").glob("entry-*.js")
    bundle = entry.read_bytes()
    assert profile.encode() in bundle and header["bundle"].encode() in bundle
    assets = [web / "index.html", entry, web / "assets/models/baybayin/v5-hybrid/BAYA_model_v5.tflite"]
    variants = {}
    for r in form["strokesReplay"]:
        group = variants.setdefault(r["variant"], {"n": 0, "accepted": 0})
        group["n"] += 1
        group["accepted"] += int(r["accepted"])
    return dict(
        scope="Desktop browser. No device inference measurements.",
        sha256={p.relative_to(web).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest() for p in assets},
        bundle=header["bundle"], browser=form["summary"], originalLatencyMs=percentiles(times),
        additionalReferences=len(form["additionalForms"]),
        additionalAccepted=sum(r["accepted"] for r in form["additionalForms"]),
        controls=form["controls"], strokeRegression=variants,
        words={k: {**{key: n for key, n in result.items() if isinstance(n, int)},
                   "latencyMs": percentiles(result["ms"])} for k, result in word["result"].items()},
        invalidControls=Counter(c["grade"] for c in word["controls"]),
        offline=word["offlineChecks"], verifiedAssets=word["verified"])


if __name__ == "__main__":
    result = summary(Path(sys.argv[1]))
    with Path(sys.argv[2]).open("x", encoding="utf8") as out:
        json.dump(result, out, indent=2, allow_nan=False)
        out.write("\n")
