"""Aggregate BAYA V6 replay evidence. Never publish strokes or individual predictions."""
from collections import Counter, defaultdict
import hashlib
import json
import math
from pathlib import Path
import platform
import sys

import numpy as np
import sklearn
from sklearn.metrics import accuracy_score, f1_score

VARIATIONS = set("pose gentle thin bold reverse retrace small-offset spacing angular".split())
DEFECTS = set(("bridge break cross extra loop truncate flatten bend omit multiple duplicate "
               "misplaced wrong-mark missing-above missing-below missing-virama").split())
UNKNOWN = {"scribble", "unrelated"}
VARIANTS = VARIATIONS | DEFECTS | UNKNOWN | {"touch-gap", "original"}
ACTIVE = "v6-final-306fae950ecb018e"
ROOT = Path(__file__).resolve().parents[4]
OUT = ROOT / "docs/verification/handwriting-audit"


def pair(before, after):
    if before["sha256"] != after["sha256"]:
        raise ValueError("Replay inputs differ")
    counts = defaultdict(lambda: [0, 0])
    for a, b in zip(before["rows"], after["rows"], strict=True):
        if any(a[k] != b[k] for k in ("target", "variant")):
            raise ValueError("Case order differs")
        if a["accepted"] != b["accepted"]:
            counts[b["variant"]][int(a["accepted"])] += 1
    return dict(counts)


def stages(row):
    matched = row.get("predicted") == row["target"]
    confident = matched and row["confidence"] >= .8
    valid = confident and row["validity"] >= .85
    return [True, matched, confident, valid, row["accepted"]]


def summarize(rows):
    for r in rows:
        v = r["variant"]
        if v not in VARIANTS or type(r["accepted"]) is not bool:
            raise ValueError("Unexpected variant or decision")
        if (v in UNKNOWN) != (r["target"] == "no_class"):
            raise ValueError("Unexpected negative target")
        if not math.isfinite(r["ms"]) or r["ms"] < 0:
            raise ValueError("Invalid duration")
        if "predicted" not in r:
            if r.get("reason") != "insufficient-input" or r["accepted"] or v == "original":
                raise ValueError("Unexpected missing prediction")
            continue
        if not all(0 <= r[k] <= 1 for k in ["confidence", "validity"]):
            raise ValueError("Invalid model probability")
        if r["accepted"] and (r["predicted"] == "no_class" or r["confidence"] < .8 or
                              r["validity"] < .85 or (v not in UNKNOWN and not stages(r)[1])):
            raise ValueError("Acceptance contradicts early gates")

    def count(subset):
        return [sum(r["accepted"] for r in subset), len(subset)]

    def select(kinds):
        return [r for r in rows if r["variant"] in kinds]

    originals = select({"original"})
    if not originals:
        raise ValueError("Missing originals")
    labels = sorted({r["target"] for r in originals})
    truth = [r["target"] for r in originals]
    pred = [r["predicted"] for r in originals]
    bad = Counter((t, p) for t, p in zip(truth, pred) if t != p)
    groups = dict(originals=originals, variations=select(VARIATIONS),
                  invalid=select(DEFECTS | UNKNOWN), structure=select(DEFECTS),
                  matched_structure=[r for r in select(DEFECTS) if stages(r)[1]],
                  unknown=select(UNKNOWN), ambiguous=select({"touch-gap"}))
    bins = []
    for lo, hi in [(0, .5), (.5, .8), (.8, .9), (.9, .99), (.99, 1)]:
        sample = [r for r in originals if lo <= r["confidence"] and
                  (r["confidence"] < hi or hi == 1)]
        bins.append(dict(lower=lo, upper=hi, n=len(sample),
                         matches=sum(stages(r)[1] for r in sample),
                         mean_confidence=sum(r["confidence"] for r in sample)/len(sample) if sample else None))

    def funnel(group):
        return [sum(col) for col in zip(*(stages(r) for r in group))]

    return dict(n=len(rows), groups={k: count(v) for k, v in groups.items()},
                funnel=funnel(originals), top1=accuracy_score(truth, pred),
                macro_f1=f1_score(truth, pred, labels=labels, average="macro", zero_division=0),
                by_class={k: funnel([r for r in originals if r["target"] == k]) for k in labels},
                variants={v: count(select({v})) for v in sorted({r["variant"] for r in rows})},
                confusions=[[t, p, n] for (t, p), n in bad.most_common()],
                insufficient=sum("predicted" not in r for r in rows),
                confidence_bins=bins,
                timing_ms_p50_p95=np.percentile([r["ms"] for r in rows], [50, 95]).tolist())


def capture_stats(cases, mapping):
    groups = defaultdict(list)
    for target, predicted, lengths in cases:
        base, form = mapping[target]
        guess, modifier = (None, "no_class") if predicted == "no_class" else mapping[predicted]
        groups[form].append((sum(lengths), 1 in lengths, modifier, base == guess and modifier == "below"))
    stats = {}
    for form, rows in groups.items():
        points, taps, modifiers, same_base = zip(*rows)
        stats[form] = dict(n=len(rows), median_points=float(np.median(points)),
                           single_point_stroke=sum(taps), predicted_form=dict(Counter(modifiers)),
                           same_base_below=sum(same_base))
    return stats


def load_set(source, current, labels, mapping):
    name = "v6-final-topology.json"
    previous = json.loads((source / name).read_bytes())
    active = json.loads((current / name).read_bytes())
    raw = (current / "common.jsonl").read_bytes()
    if hashlib.sha256(raw).hexdigest() != active["sha256"] or active["bundle"] != ACTIVE:
        raise ValueError("Wrong capture set or model")
    if previous["bundle"] != ACTIVE:
        raise ValueError("Expected pre-alignment topology archive")
    changes = pair(previous, active)
    originals = set()
    captures = []
    for line, row in zip(raw.splitlines(), active["rows"], strict=True):
        item = json.loads(line)
        if any(item[k] != row[k] for k in ("target", "variant")):
            raise ValueError("Row differs from source")
        if row["target"] not in labels or row.get("predicted", "no_class") not in labels:
            raise ValueError("Unexpected label")
        if row["variant"] == "original":
            captures.append((item["target"], row["predicted"], list(map(len, item["lines"]))))
            points = [[[round(x, 5), round(y, 5)] for x, y in stroke] for stroke in item["lines"]]
            originals.add(hashlib.sha256(json.dumps(points).encode()).digest())
    report = summarize(active["rows"])
    if set(report["by_class"]) != set(labels[:-1]) or any(
            f[0] != 10 for f in report["by_class"].values()):
        raise ValueError("Expected ten originals per known class")
    report.update(input_sha256=active["sha256"], backend=active["device"]["backend"],
                  forms=capture_stats(captures, mapping),
                  historical_changes_gained_lost=changes, distinct_originals=len(originals),
                  top1_changed=sum(a.get("predicted") != b.get("predicted")
                                   for a,b in zip(previous["rows"], active["rows"], strict=True)),
                  words={m: dict(Counter(w["status"] for w in active["words"] if w["mode"] == m))
                         for m in ("guided", "freehand")})
    if any(sum(statuses.values()) != 17 for statuses in report["words"].values()):
        raise ValueError("Expected all lesson words")
    return report, originals


if __name__ == "__main__":
    archive, fresh = map(Path, sys.argv[1:])
    contract = json.loads((ROOT / "apps/mobile/public/assets/models/baybayin/v6-final/labels.json").read_bytes())
    labels = contract["classes"]
    if len(set(labels)) != 60 or labels[-1] != "no_class":
        raise ValueError("Expected V6 label map")
    data, seen = {}, set()
    for split, folder in [("Validation", "frozen"), ("Regression", "replay"), ("External", "external")]:
        report, paths = load_set(archive/folder, fresh/folder, labels, contract["base_modifier_mapping"])
        report["overlap_with_prior_sets"] = len(paths & seen)
        seen.update(paths)
        print(split, report["funnel"], report["groups"], report["words"])
        data[split] = report
    files = [ROOT / "apps/mobile" / f for f in (
        "ml/bayaActiveModel.json", "ml/referenceBank.ts", "ml/handwritingAlignment.ts",
        "ml/writingRecognition.ts", "ml/v6Topology.ts", "ml/recognitionReliability.ts",
        "application/characterActivities/modifierValidation.ts", "application/wordRecognition/service.ts",
        "content/writingMastery.ts")]
    files.append(ROOT / "scripts/testing/handwriting/v6-replay.mjs")
    result = dict(bundle=ACTIVE, sets=data, python=platform.python_version(), sklearn=sklearn.__version__,
                  numpy=np.__version__, source_sha256={f.relative_to(ROOT).as_posix():
                  hashlib.sha256(f.read_bytes()).hexdigest() for f in files})
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT/"summary.json").write_text(json.dumps(result, indent=2, allow_nan=False)+"\n", encoding="utf-8")
