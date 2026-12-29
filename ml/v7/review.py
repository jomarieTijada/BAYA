"""V7 development input gate. A machine cannot attest that a reviewer is an expert."""
from collections import defaultdict
import hashlib
import json
import math
from pathlib import Path

from PIL import Image
from ml.review.review import (
    CODE, WORK, consensus, check_writers, collect, sample_digest, verify_binding, validate as validate_vote,
)

ROOT = Path(__file__).resolve().parents[2]
LABEL_PATH = ROOT / "apps/mobile/public/assets/models/baybayin/v6-final/labels.json"
LABELS = json.loads(LABEL_PATH.read_bytes())
CLASSES = LABELS["classes"]
KNOWN = CLASSES[:-1]
FORMS = LABELS["base_modifier_mapping"]


class ReviewError(ValueError):
    """Do not fit a checkpoint if the development manifest fails these checks."""


def require(condition, message):
    if not condition:
        raise ReviewError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def _number(value):
    return type(value) in (int, float) and math.isfinite(value)


def _ids(values):
    return all(isinstance(x, str) and x.strip() and x == x.strip() for x in values)


def validate(rows, directory):
    require(len(CLASSES) == len(set(CLASSES)) == 60 and CLASSES[-1] == "no_class",
            "Expected the frozen V6 class mapping")
    require(isinstance(rows, list) and len(rows) <= 100_000, "Expected a bounded array")
    sessions, writers, identities, records = {}, {}, {}, []
    unique = defaultdict(set)
    for r in rows:
        require(isinstance(r, dict), "Expected an adjudicated record")
        require(r.get("expert_confirmed") is True and r.get("writer_confirmed") is True and
                r.get("source") == "original" and r.get("ambiguous") is False,
                "Original, adjudicated, unambiguous handwriting from confirmed writers required")
        reviewers = r.get("reviewers")
        require(isinstance(reviewers, list) and _ids(reviewers) and
                2 <= len(reviewers) == len(set(map(str.casefold,reviewers))) <= 3, "Independent reviewer codes required")
        try:
            for reviewer in reviewers:
                validate_vote(dict(r, reviewer=reviewer))
        except (ValueError, TypeError, KeyError):
            raise ReviewError("Inconsistent adjudicated review") from None
        require(_ids(r.get(key) for key in ("writer_id", "session_id", "sample_id", "participant_id", "defect")),
                "Missing pseudonymous provenance or defect")
        writer, session, split = r["writer_id"], r["session_id"], r.get("split")
        require(identities.setdefault(writer.casefold(),writer) == writer, "Resolve inconsistent writer codes")
        require(split in ("train", "validation", "diagnostic"), "Do not open a final test partition")
        require(sessions.setdefault(session, writer) == writer and writers.setdefault(writer, split) == split,
                "Inconsistent writer attribution or split leakage")
        target, observed = r.get("target"), r.get("observed")
        require((target in CLASSES or target in LABELS["label_aliases"]) and observed in CLASSES,
                "Noncanonical observed label or unknown prompt")
        strokes = r.get("strokes")
        require(all(_number(r.get(key)) and 1 < r[key] <= 32768 for key in ("width", "height")),
                "Unsupported capture dimensions")
        require(isinstance(strokes, list) and strokes and all(isinstance(s, list) and s for s in strokes)
                and sum(map(len, strokes)) <= 4000 and all(
                    isinstance(pt, list) and len(pt) == 2 and all(_number(x) and 0 <= x <= 1 for x in pt)
                    for s in strokes for pt in s), "Invalid stroke coordinates")
        physical = [[[round(x*r["width"]/max(r["width"],r["height"]),5),
                      round(y*r["height"]/max(r["width"],r["height"]),5)] for x,y in line]
                    for line in strokes]
        require(CODE.fullmatch(r["sample_id"]) and r.get("image_path")==f"images/{r['sample_id']}.png",
                "Expected the exact review image path")
        image = directory / r["image_path"]
        require(not image.is_symlink() and image.is_file() and image.stat().st_size <= 8*1024**2 and
                image.resolve().is_relative_to(directory.resolve() / "images") and
                sha(image.read_bytes()) == r.get("image_sha256"), "Original image missing or changed")
        require(r.get("review_digest") == sample_digest(r), "Drawing or provenance changed after review")
        with Image.open(image, formats=["PNG"]) as original:
            require(original.width * original.height <= 16_000_000, "Image too large")
            original.verify()
        for key, value in (("sample", r["sample_id"]), ("image", r["image_sha256"]),
                           ("path", sha(json.dumps(physical).encode()))):
            require(value not in unique[key], f"Duplicate {key} requires review before training")
            unique[key].add(value)
        if split != "diagnostic":
            records.append(r)
    return records


def verify_export(rows, queue, votes, authors):
    """Independently reconcile every exported field against the local evidence."""
    check_writers(queue,authors)
    expected = {}
    for sample in queue:
        sid = sample["sample_id"]
        opinions = votes.get(sid, [])
        decision = consensus(opinions)
        writer = authors.get(sample["session_id"])
        if not writer or sample["flags"] or not decision or decision["ambiguous"]:
            continue
        try:
            for vote in opinions:
                verify_binding(sample, vote)
        except ValueError:
            raise ReviewError("Stored vote no longer matches the reviewed original") from None
        original = {k:v for k,v in sample.items() if k not in ("flags","group")}
        expected[sid] = dict(original, **decision, reviewers=[v["reviewer"].casefold() for v in opinions],
                             expert_confirmed=True, reviewed_at=opinions[-1]["reviewed_at"],
                             writer_id=writer.casefold(), writer_confirmed=True,
                             review_digest=sample_digest(sample), source="original")
    require(len(rows) == len(expected) and {r["sample_id"]:r for r in rows} == expected,
            "Export differs from queue, writer mapping or expert consensus")


def preflight(manifest):
    """Require enough train writers for four distinct references and all validation classes."""
    path = Path(manifest)
    require(path.is_file() and not path.is_symlink() and path.stat().st_size <= 512*1024**2,
            "Supply a local reviewed development manifest")
    records = json.loads(path.read_bytes())
    rows = validate(records, path.parent)
    if records:
        require(path.resolve() == (WORK/"adjudicated.json").resolve() and
                all((WORK/name).is_file() for name in ("queue.json","votes.jsonl","writers.json")),
                "Local expert review evidence required")
        queue = json.loads((WORK/"queue.json").read_bytes())
        by_id = {r["sample_id"]:r for r in queue}
        require(len(queue)==len(by_id), "Duplicate queue entries")
        verify_export(records,queue,collect(by_id),json.loads((WORK/"writers.json").read_bytes()))
    for split, writers_needed in (("train", 4), ("validation", 1)):
        selected = [r for r in rows if r["split"] == split]
        valid_writers = defaultdict(set)
        for r in selected:
            if r["valid"]:
                valid_writers[r["observed"]].add(r["writer_id"])
        missing = sum(len(valid_writers[y]) < writers_needed for y in KNOWN)
        require(not missing, f"{split} lacks required reviewed writer coverage in {missing}/59 classes")
        require(any(not r["valid"] and r["observed"] in KNOWN for r in selected),
                f"{split} lacks reviewed recognizable defects")
        require(any(r["observed"] == "no_class" for r in selected),
                f"{split} lacks reviewed unrelated input")
    return rows
