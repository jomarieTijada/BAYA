"""Read-only inventory of authorized BAYA collector exports. Run python -m ml.review.inventory."""
from collections import Counter, defaultdict
import io
import json
import math
from pathlib import Path
import zipfile

import cv2
import numpy as np
from PIL import Image
from skimage.morphology import skeletonize
from sklearn.preprocessing import normalize as unit_rows
from threadpoolctl import threadpool_limits

from .review import (ASSETS, MAP, LABELS, MIB, WORK, ROOT, balanced, check_zip, sha)

SOURCES = Path.home() / "Downloads"
OUT = ROOT / "docs/verification/handwriting-optimization"
NEW, EXTERNAL = "BAYA_NEW_DATASETS.zip", "BAYA_DATASETS_new_real.zip"
KNOWN = LABELS["classes"][:-1]
CONFIG = json.loads((ROOT / "ml/models/v6-final/reports/run_config.json").read_bytes())
IMAGE_CAP = 8*MIB


def normalized_lines(row):
    w, h = row["canvasWidth"], row["canvasHeight"]
    if not (0 < w < 10000 and 0 < h < 10000):
        raise ValueError("Invalid geometry")
    lines = [[[p["x"]/w, p["y"]/h] for p in line["points"]] for line in row["strokes"]]
    if not lines or not all(lines) or sum(map(len, lines)) > 100000:
        raise ValueError("Invalid path")
    if not all(math.isfinite(x) for line in lines for pt in line for x in pt):
        raise ValueError("Nonfinite input")
    return lines


def square(row):
    scale = max(row["canvasWidth"], row["canvasHeight"])
    return [[[p["x"]/scale, p["y"]/scale] for p in line["points"]] for line in row["strokes"]]


def path_digest(lines):
    return sha(json.dumps([[[round(x, 5), round(y, 5)] for x, y in l] for l in lines]).encode())


def png(data):
    with Image.open(io.BytesIO(data), formats=["PNG"]) as im:
        if im.width * im.height > 4_000_000:
            raise ValueError("Oversized handwriting")
        base = Image.new("RGBA", im.size, "white")
        base.alpha_composite(im.convert("RGBA"))
        return 255 - np.asarray(base.convert("L"))


def normalize(ink):
    # Same inverse affine as the pinned V6 notebook. Do not re-normalize templates.
    yy, xx = np.where(ink > 30)
    if len(xx) < 10:
        return None
    x, y = (xx.min()+xx.max())/2, (yy.min()+yy.max())/2
    scale = 160 / (1.34 * max(np.ptp(xx)+1, np.ptp(yy)+1, 10))
    inv = (1/scale, 0, x - 80/scale, 0, 1/scale, y - 80/scale)
    out = np.asarray(Image.fromarray(ink).transform(
        (160,160), Image.Transform.AFFINE, inv, resample=Image.Resampling.BILINEAR, fillcolor=0))
    return out if np.count_nonzero(out > 30) >= 10 else None


def pixel_hash(ink):
    return sha(str(ink.shape).encode()+ink.tobytes())


def mark_geometry(lines, modifier):
    # Descriptive proxy only. The last strokes need not be the modifier.
    if modifier not in ("above", "below", "virama"):
        return {"screen":"not_applicable"}
    n = 2 if modifier == "virama" else 1
    if len(lines) <= n:
        return {"screen":"unavailable"}
    body_y = [p[1] for l in lines[:-n] for p in l]
    marks = [p[1] for l in lines[-n:] for p in l]
    gap = min(body_y) - max(marks) if modifier == "above" else min(marks) - max(body_y)
    span = max(body_y + marks) - min(body_y + marks)
    return dict(screen="separate" if gap > 0 else "not_separate", gap=gap/max(span,1e-6))


def near(data, meta):
    # Blocked exact cosine search over all pairs. A screen, never proof of lineage.
    x = unit_rows(np.asarray(data, np.float32))
    results = {str(k):dict(pairs=0,cross_partition=0,cross_label=0,cross_session=0)
               for k in (.98,.99,.995)}
    keys = {k:np.array([r[k] for r in meta]) for k in ("target","session_id","split")}
    with threadpool_limits(limits=2, user_api="blas"):
        for start in range(0,len(x),256):
            sim = x[start:start+256] @ x.T
            for threshold, totals in results.items():
                i,j = np.where(np.triu(sim >= float(threshold), k=start+1))
                i += start
                totals["pairs"] += len(i)
                for field, key in [("cross_partition","split"),("cross_label","target"),("cross_session","session_id")]:
                    totals[field] += int((keys[key][i] != keys[key][j]).sum())
    return results


def member(z,name,cap=IMAGE_CAP):
    if z.getinfo(name).file_size > cap:
        raise ValueError("Oversized member")
    return z.read(name)


def sessions(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 512*MIB:
        raise ValueError("Invalid source")
    with zipfile.ZipFile(path) as outer:
        check_zip(outer)
        names = sorted(i.filename for i in outer.infolist() if i.filename.lower().endswith(".zip"))
        if not names and "attempts.json" in outer.namelist():
            yield outer
        for name in names:
            with zipfile.ZipFile(io.BytesIO(member(outer,name,64*MIB))) as z:
                check_zip(z)
                yield z


def summary(values):
    return [round(float(v),4) for v in np.percentile(values,[10,50,90])] if values else None


def archive_info(file):
    with zipfile.ZipFile(file) as z:
        check_zip(z)
        ext = Counter(Path(f.filename).suffix.lower() for f in z.infolist())
        return dict(sha256=sha(file.read_bytes()), nested=ext[".zip"], png=ext[".png"], jpg=ext[".jpg"])


def token(x):
    return sha(str(x).encode())[:20]


def observation_keys(row):
    return {"id":token(row["attemptId"]), "time":token(row["createdAt"]), "path":path_digest(square(row))}


def replay_map():
    keys = {}
    for folder in ("frozen","replay","external"):
        p = ROOT / "tmp/recognition-audit-20261227" / folder
        if not (p / "v6-final-topology.json").exists():
            continue
        results = json.loads((p / "v6-final-topology.json").read_bytes())
        data = (p/"common.jsonl").read_bytes()
        if sha(data) != results["sha256"]:
            raise ValueError("Replay provenance mismatch")
        for l, outcome in zip(data.splitlines(), results["rows"], strict=True):
            r = json.loads(l)
            if r["variant"] == "original":
                if r["target"] != outcome["target"] or outcome["variant"] != "original":
                    raise ValueError("Replay row order mismatch")
                keys[(r["target"],path_digest(r["lines"]))] = outcome
    return keys


def inspect_reference(ink):
    mask = ink > 30
    y,x = np.where(mask)
    dist = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5)
    return float(np.median(2*dist[skeletonize(mask)])), float((np.ptp(x)+1)/(np.ptp(y)+1))


def coverage_curve(x, refs, meta):
    # Compare frozen prefixes. Wrong-class similarity is a competing signal, never a false accept.
    ordered = defaultdict(list)
    for i in refs:
        ordered[meta[i]["target"]].append(i)
    result = {}
    for k in range(1, min(map(len, ordered.values()))+1):
        indices = [i for values in ordered.values() for i in values[:k]]
        cohorts = defaultdict(list)
        for i,r in enumerate(meta):
            if r["split"] != "train" and not r["flags"]:
                key = "external" if r["cohort"]=="external" else r["split"]
                cohorts[key].append(i)
        details = {}
        with threadpool_limits(limits=2, user_api="blas"):
            for cohort, query in cohorts.items():
                sim = (x[query] @ x[indices].T).reshape(len(query),len(ordered),k).max(axis=2)
                true = [list(ordered).index(meta[i]["target"]) for i in query]
                same = sim[np.arange(len(query)),true].copy()
                sim[np.arange(len(query)),true] = -np.inf
                wrong = sim.max(axis=1)
                details[cohort] = dict(n=len(query),same_prompt=summary(list(same)),
                    other_prompt=summary(list(wrong)),ties_or_other_nearer=int((wrong>=same).sum()))
        result[str(k)] = details
    return result


def reference_stats(matched, masks, meta):
    bank = json.loads((ASSETS/"reference_embeddings.json").read_bytes())
    refs, details, sizes, widths, aspects, distances, gaps = [], {}, [], [], [], [], []
    for label in KNOWN:
        authors = set()
        vectors, measures = [], []
        for item in bank[label]:
            data = (ASSETS/item["image"]).read_bytes()
            ink = png(data)
            indices = matched[pixel_hash(ink)]
            if len(indices) != 1 or meta[indices[0]]["target"] != label or meta[indices[0]]["split"] != "train":
                raise ValueError("Template provenance not uniquely train-only")
            i = indices[0]
            authors.add(meta[i]["session_id"])
            refs.append(i)
            sizes.append(len(data))
            w,a = inspect_reference(ink)
            widths.append(w)
            aspects.append(a)
            g = meta[i]["geometry"].get("gap")
            if g is not None:
                gaps.append(g)
            measures.append([round(w,3),round(a,3),round(g,3) if g is not None else None])
            vectors.append(item["embedding"])
        m = np.asarray(vectors)
        d = np.linalg.norm(m[:,None,:] - m[None,:,:],axis=2)[np.triu_indices(len(m),1)]
        distances.extend(d)
        details[label] = dict(sessions=len(authors),width_aspect_gap=measures,embedding_distances=summary(list(d)))
    x = unit_rows(np.asarray(masks, np.float32))
    return dict(templates=len(refs),matching_training_only=len(set(refs)),classes_with_four_sessions=sum(
        r["sessions"]==4 for r in details.values()),png_bytes=sum(sizes),
        embedding_json_bytes=(ASSETS/"reference_embeddings.json").stat().st_size,
        min_memory_bytes=len(refs)*(160*160+64*4), width_px=summary(widths),aspect=summary(aspects),
        relative_gap=summary(gaps),within_class_embedding_l2=summary(distances),
        coverage=coverage_curve(x,refs,meta),by_class=details)


def partition(source, participant):
    if source != "primary":
        return "diagnostic"
    old = CONFIG["participant_assignments"][participant]
    return old if old in ("train", "validation") else "diagnostic"


def duplicates(rows, key):
    groups = defaultdict(list)
    for row in rows:
        groups[row[key]].append(row)
    repeated = [g for g in groups.values() if len(g) > 1]
    for group in repeated:
        for row in group:
            row["flags"].append("duplicate_"+key)
    return dict(groups=len(repeated), rows=sum(map(len,repeated)),
                cross_partition_groups=sum(len({r["split"] for r in g})>1 for g in repeated),
                cross_label_groups=sum(len({r["target"] for r in g})>1 for g in repeated))


def stratum(target, path, replays):
    outcome = replays.get((target, path))
    return ("pass" if outcome["accepted"] else "retry") if outcome else "unscored"


def quarantine(rows):
    contaminated = {r["session_id"] for r in rows if r["cohort"]=="external" and
                    any(f.startswith("duplicate_") for f in r["flags"])}
    for r in rows:
        if r["session_id"] in contaminated:
            r["flags"].append("contaminated_session")
    return len(contaminated)


def scan_capture(z, row, lines, ink):
    flags = []
    if abs(ink.shape[1]/ink.shape[0] - row["canvasWidth"]/row["canvasHeight"]) > .1:
        flags.append("aspect_mismatch")
    if any(not 0 <= v <= 1 for l in lines for p in l for v in p):
        flags.append("out_of_bounds")
    if sum(map(len,lines)) > 4000:
        flags.append("too_many_points")
    for stroke in row["strokes"]:
        times = [p.get("t",p.get("timestamp")) for p in stroke["points"]]
        if None in times or not all(math.isfinite(t) for t in times) or times != sorted(times):
            flags.append("timestamp")
            break
    if row.get("normalizedStrokeUri"):
        n = json.loads(member(z,row["normalizedStrokeUri"]))
        if n["attemptId"] != row["attemptId"] or n["targetClass"] != row["targetClass"]:
            flags.append("metadata_mismatch")
    if row.get("normalizedImageUri") and png(member(z,row["normalizedImageUri"])).shape != (224,224):
        flags.append("normalized_size")
    return flags


def inspect_collector(path, source, replays, rows, masks, matched, *, directory=None, splits=None, aliases_only=False):
    counts, missing, guides, statuses, participants, widths = Counter(), Counter(), Counter(), Counter(), set(), []
    excluded = Counter()
    start = len(rows)
    for j,z in enumerate(sessions(path),1):
        participant = ("P" if source == "primary" else "E")+f"{j:02d}"
        session_id = source+f"_{j-1:02d}"
        split = splits[j-1] if splits is not None else partition(source,participant)
        attempts = json.loads(member(z,"attempts.json",64*MIB))
        if "metadata.json" in z.namelist():
            expected = json.loads(member(z,"metadata.json")).get("attemptCount")
            if expected is not None and int(expected) != len(attempts):
                raise ValueError("Inconsistent attempt count")
        for index,a in enumerate(attempts):
            t = a["targetClass"]
            if (t in LABELS["label_aliases"]) != aliases_only:
                excluded[t]+=1
                continue
            if aliases_only:
                t = LABELS["label_aliases"][t]
            if t not in KNOWN or not a["imageUri"].startswith("images/"):
                raise ValueError("Unexpected class or source path")
            raw = member(z,a["imageUri"])
            ink = png(raw)
            normalized = normalize(ink)
            if normalized is None:
                raise ValueError("Empty handwriting")
            lines = normalized_lines(a)
            flags = scan_capture(z,a,lines,ink)
            keys = observation_keys(a)
            sample = token(session_id+keys["id"]+str(index))
            local_path = "images/"+sample+".png"
            image = (directory or WORK) / local_path
            if image.is_symlink() or (image.exists() and image.read_bytes()!=raw):
                raise ValueError("Queue source changed")
            if not image.exists():
                image.write_bytes(raw)
            for k in ("strokeWidth","guideSource","normalizedStrokeWidth","normalizedImageUri",
                      "normalizedStrokeUri","screenWidth","screenHeight","pixelRatio","layoutMode",
                      "durationMs","canvasWidth","canvasHeight","participantId","createdAt"):
                missing[k] += int(a.get(k) is None)
            if a.get("participantId") is not None:
                participants.add(a["participantId"])
            if a.get("strokeWidth"):
                widths.append(a["strokeWidth"])
            guides[a.get("guideSource","missing")]+=1
            statuses[a.get("reviewStatus","missing")]+=1
            counts[t]+=1
            digest = pixel_hash(normalized)
            matched[digest].append(len(rows))
            rows.append(dict(**keys, target=t, session_id=session_id, participant_id=participant,
                             split=split, cohort=source, image_path=local_path, image_sha256=sha(raw),
                             sample_id=sample, strokes=lines, width=a["canvasWidth"], height=a["canvasHeight"],
                             group=stratum(t,keys["path"],replays), flags=flags, raster=pixel_hash(ink),
                             normalized=digest, geometry=mark_geometry(lines, MAP[t][1])))
            masks.append(cv2.resize(normalized,(32,32),interpolation=cv2.INTER_AREA).ravel())
        print(source,j,len(rows)-start,flush=True)
    sub = rows[start:]
    return dict(raw=sum(excluded.values())+len(sub),removed=excluded,retained=len(sub),
                participant_field_values=len(participants),guides=guides,missing=missing,
                statuses=statuses,widths=summary(widths),classes=counts,split=Counter(r["split"] for r in sub),
                sessions=len(set(r["session_id"] for r in sub)),
                mark_screen={m:Counter(r["geometry"]["screen"] for r in sub if MAP[r["target"]][1]==m)
                             for m in ("above","below","virama")},
                group=Counter(r["group"] for r in sub))


def save_json(path, data):
    draft = path.with_suffix(".draft")
    draft.write_text(json.dumps(data,allow_nan=False,indent=None if path.parent==WORK else 2)+"\n",encoding="utf-8")
    draft.replace(path)


def main():
    (WORK/"images").mkdir(parents=True,exist_ok=True)
    OUT.mkdir(parents=True,exist_ok=True)
    if archive_info(SOURCES/NEW)["sha256"] != CONFIG["source_zip_sha256"]:
        raise ValueError("Expected pinned training source")
    rows, masks, matched = [], [], defaultdict(list)
    replays = replay_map()
    stats = {source:inspect_collector(SOURCES/name,source,replays,rows,masks,matched)
             for name,source in ((NEW,"primary"),(EXTERNAL,"external"))}
    stats["aliases"] = LABELS["label_aliases"]
    stats["duplicates"] = {k:duplicates(rows,k) for k in ("id","path","raster","normalized","image_sha256")}
    stats["contaminated_external_sessions"] = quarantine(rows)
    stats["flags"] = Counter(flag for r in rows for flag in r["flags"])
    stats["flagged_rows"] = sum(bool(r["flags"]) for r in rows)
    stats["by_class"] = {t:Counter(r["group"] for r in rows if r["target"]==t) for t in KNOWN}
    save_json(WORK/"queue.json",balanced(rows))
    stats["references"] = reference_stats(matched,masks,rows)
    stats["near"] = near(masks,rows)
    save_json(OUT/"dataset.json",stats)
    print("Inventory complete",len(rows))


if __name__=="__main__":
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--legacy',action='store_true',help='Refresh the archived V6 inventory')
    if parser.parse_args().legacy:
        main()
    else:
        from ml.review.latest import ensure
        ensure(verify_images=True)
