"""Match authorized BAYA archive images to previously split diagnostic strokes in memory."""
import base64
import hashlib
from io import BytesIO
import json
from pathlib import Path
import zipfile

BASE = Path("tmp/baya-opt")
BASE.mkdir(exist_ok=True, parents=True)
config = json.loads(Path("docs/verification/handwriting-optimization/baseline.json").read_bytes())
assign = json.loads(Path("ml/models/v6-final/reports/run_config.json").read_bytes())["participant_assignments"]


def member(z, name, limit):
    info = z.getinfo(name)
    if info.file_size > limit or info.flag_bits & 1:
        raise ValueError("Unsupported archive member")
    return z.read(info)


def key(target, paths):
    return target, hashlib.sha256(json.dumps(paths).encode()).digest()


for split, partition in (("frozen","validation"), ("replay","test"), ("external",None)):
    wanted = {}
    seen = set()
    for i, line in enumerate(Path("tmp/recognition-audit-20261227",split,"common.jsonl").read_bytes().splitlines()):
        row = json.loads(line)
        if row["variant"]=="original" and row["target"] not in seen:
            wanted[key(row["target"],row["lines"])] = i
            seen.add(row["target"])
    assert len(wanted)==59
    source = Path.home()/"Downloads"/("BAYA_NEW_DATASETS.zip" if partition else "BAYA_DATASETS_new_real.zip")
    if source.is_symlink() or not source.is_file() or source.stat().st_size>100_000_000:
        raise ValueError("Invalid source")
    assert hashlib.sha256(source.read_bytes()).hexdigest()==config["data"][source.name]
    pairs = []
    with zipfile.ZipFile(source) as archive:
        names=sorted(n for n in archive.namelist() if n.lower().endswith(".zip"))
        for j,name in enumerate(names):
            if partition and assign[f"P{j+1:02}"]!=partition:
                continue
            with zipfile.ZipFile(BytesIO(member(archive,name,32<<20))) as inner:
                for a in json.loads(member(inner,"attempts.json",32<<20)):
                    w,h=a["canvasWidth"],a["canvasHeight"]
                    raw=[[(p["x"],p["y"]) for p in s["points"]] for s in a["strokes"] if s["points"]]
                    path=[[(x/max(w,h),y/max(w,h)) for x,y in l] for l in raw]
                    token=key(a["targetClass"],path)
                    if token not in wanted:
                        continue
                    common=dict(id=wanted.pop(token), target=a["targetClass"], width=w,height=h,
                                lines=[[(x/w,y/h) for x,y in l] for l in raw], dpr=a.get("pixelRatio"))
                    pairs.append(dict(common,variant="runtime"))
                    for field,kind in [("imageUri","stored"), ("normalizedImageUri","normalized")]:
                        if a.get(field):
                            png=member(inner,a[field],2<<20)
                            assert png.startswith(b"\x89PNG\r\n\x1a\n") and max(int.from_bytes(png[i:i+4],"big") for i in (16,20))<=4096
                            pairs.append(dict(common,variant=kind,png=base64.b64encode(png).decode()))
                    if a.get("strokeWidth"):
                        pairs.append(dict(common,variant="recorded",pen=a["strokeWidth"]))
    assert not wanted, len(wanted)
    (BASE/(split+"-pairs.json")).write_text(json.dumps(pairs))
    print(split,len(pairs),"images and rendered controls")
