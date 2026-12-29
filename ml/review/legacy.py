"""Fingerprint earlier BAYA archives. Never import any legacy record into development."""
from collections import Counter, defaultdict
import csv
import io
import json
from pathlib import Path
import re
from zipfile import ZipFile

from .inventory import (SOURCES, NEW, EXTERNAL, KNOWN, LABELS, WORK, OUT, MIB, member,
                        archive_info, sessions, save_json, png, observation_keys, sha)


def inner_image(path):
    match = re.search(r"(?:^|/)(images/[A-Za-z_0-9-]+/[A-Za-z_0-9-]+\.png)$",path)
    if not match:
        raise ValueError("Unexpected legacy file")
    return match.group(1)


def summarize_archive(file, recent, seen):
    info = archive_info(file)
    # Skip pinned inputs already fully audited in inventory.
    if file.name in (NEW, EXTERNAL):
        return info
    images, paths, keys = [], [], []
    labels = Counter()
    missing = Counter()
    if file.name in ("BAYA_DATASETS_1.1.zip","BAYA_STUDENT_ORIGINAL.zip"):
        with ZipFile(file) as z:
            data = member(z,"split_manifest.csv").decode("utf-8-sig")
            manifest = list(csv.DictReader(io.StringIO(data)))
            groups = defaultdict(set)
            for r in manifest:
                raw = member(z,inner_image(r["image_path"]))
                png(raw)
                digest = sha(raw)
                if r.get("image_sha256") and r["image_sha256"]!=digest:
                    raise ValueError("Unexpected legacy image hash")
                images.append(digest)
                labels[r["label"]] += 1
                groups[r["source_group"]].add(r["split"])
            info.update(source_type=Counter(r["source_type"] for r in manifest),
                        split=Counter(r["split"] for r in manifest),source_groups=len(groups),
                        multi_split_source_groups=sum(len(g)>1 for g in groups.values()))
    else:
        for z in sessions(file):
            data = json.loads(member(z,"attempts.json",64*MIB))
            for a in data:
                labels[a["targetClass"]]+=1
                raw = member(z,a["imageUri"])
                png(raw)
                images.append(sha(raw))
                k = observation_keys(a)
                paths.append(k["path"])
                keys.append(k["id"])
                for field in ("strokeWidth","guideSource","participantId","reviewStatus"):
                    missing[field] += int(a.get(field) is None)
        info.update(missing=missing)
    info.update(rows=len(images),classes=len(labels),min_count=min(labels.values()),max_count=max(labels.values()),
                legacy_r=sum(labels[x] for x in LABELS["label_aliases"]),
                unmapped=sum(n for k,n in labels.items() if k not in KNOWN and k not in LABELS["label_aliases"]))
    for key,items in (("image_sha256",images),("path",paths),("id",keys)):
        if not items:
            continue
        info[key]=dict(distinct=len(set(items)),matched_primary=len(set(items)&recent["primary"][key]),
                       matched_external=len(set(items)&recent["external"][key]),
                       matched_prior_legacy=len(set(items)&seen[key]))
        seen[key].update(items)
    return info


def main():
    rows = json.loads((WORK/"queue.json").read_bytes())
    recent = {source:{key:{r[key] for r in rows if r["cohort"]==source}
                    for key in ("image_sha256","path","id")} for source in ("primary","external")}
    stats = {}
    seen = defaultdict(set)
    for file in sorted(SOURCES.glob("*.zip")):
        if file.name.lower().startswith(("baya_dataset","baya_new_dataset","baya_student","datasets baya")):
            if file.is_symlink() or file.stat().st_size > 512*MIB:
                raise ValueError("Invalid archive")
            info = summarize_archive(file,recent,seen)
            # No timestamped archive name in tracked aggregate output.
            key = file.name if file.name in (NEW,EXTERNAL) else "legacy-"+info["sha256"][:10]
            stats[key] = info
            print(key,info.get("rows"),flush=True)
    save_json(OUT/"dataset-sources.json",stats)


if __name__=="__main__":
    main()
