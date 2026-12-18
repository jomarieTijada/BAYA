"""Compose complete glyphs. Run from repository root with the two manifest paths."""
import argparse
import csv
import hashlib
import io
import json
import math
import random
import re
import zipfile
from collections import defaultdict
from pathlib import Path

from PIL import Image, ImageChops


def rows(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def vocabulary():
    source = Path("apps/mobile/content/baybayinCharactersData.ts").read_text(encoding="utf-8")
    examples = re.findall(r"word: '([^']+)', baybayinWord: '([^']+)'", source)
    labels = json.loads(Path("apps/mobile/public/models/baya/resnet18-v1/labels.json").read_text())["classes"]
    glyphs = dict(re.findall(r"id: '([^']+)', category: '[^']+', latinEquivalent: '[^']+', unicodeSymbol: '([^']+)'", source))
    mapping = {}
    for label in labels:
        base = 'ng' if label.startswith('ng') else label[0]
        body = glyphs.get({'d': 'da_ra'}.get(base, base+'a'), 'ᜍ' if base == 'r' else '')
        mark = '᜔' if base == label else 'ᜒ' if 'e_' in label else 'ᜓ' if 'o_' in label else ''
        mapping[glyphs.get(label, body+mark)] = label
    return [(word.lower(), [mapping[u] for u in re.findall('[ᜀ-ᜑ][ᜒ-᜔]?', script)]) for word, script in examples]


def capture_sources(archive, manifest):
    expected = {r["attempt_id"]: r for r in manifest}
    records = []
    with zipfile.ZipFile(archive) as outer:
        for part in outer.namelist():
            if not part.endswith(".zip"):
                continue
            with zipfile.ZipFile(io.BytesIO(outer.read(part))) as inner:
                for a in json.loads(inner.read("attempts.json")):
                    r = expected.get(a["attemptId"])
                    if r is None:
                        continue
                    data = inner.read("images/attempt_" + a["attemptId"] + ".png")
                    digest = hashlib.sha256(data).hexdigest()
                    if digest != r["image_sha256"]:
                        raise ValueError("Source differs from deployed model manifest")
                    strokes = [[(p["x"]/a["canvasWidth"],p["y"]/a["canvasHeight"]) for p in s["points"]]
                               for s in a["strokes"] if s["points"]]
                    records.append(dict(label=r["label"], split=r["split"], sample_id=digest[:16],
                                        image_sha256=digest, source_sha256=digest, image_fingerprint="",
                                        data=data, strokes=strokes, session=r["session"]))
    if len(records) != len(manifest):
        raise ValueError("Incomplete capture archive")
    return records


def generate(args):
    manifest = rows(args.model_manifest)
    paired = args.dataset.is_file()
    original = capture_sources(args.dataset,manifest) if paired else rows(args.dataset / "split_manifest.csv")
    model_seen = set() if paired else {r["image_sha256"] for r in manifest if r["split"] != "test"}
    split_types = defaultdict(set)
    for r in original:
        for key in ("image_sha256", "source_sha256", "image_fingerprint"):
            if r[key]:
                split_types[r[key]].add(r["split"])
    pools = defaultdict(list)
    for r in original:
        if r["image_sha256"] in model_seen or any(len(split_types[r[k]]) > 1 for k in ("image_sha256","source_sha256","image_fingerprint") if r[k]):
            continue
        pools[r["split"], r["label"]].append(r)
    words = vocabulary()
    args.out.mkdir(parents=True, exist_ok=True)
    manifest = []
    for i in range(args.count):
        split = ("train","train","validation","test")[i % 4]
        word, tokens = words[(i//4 + i%4) % len(words)]
        rng = random.Random(args.seed+i)
        canvas = Image.new("L",(len(tokens)*110+24,110),255)
        x, units, strokes = 6, [], []
        for label in tokens:
            r = rng.choice(pools[split,label])
            data = r["data"] if paired else (args.dataset / r["image_path"]).read_bytes()
            if hashlib.sha256(data).hexdigest() != r["image_sha256"]:
                raise ValueError(f"Source hash mismatch for {r['sample_id']}")
            with Image.open(io.BytesIO(data)) as raw:
                rgba = raw.convert("RGBA")
                glyph = Image.new("L",raw.size,255)
                glyph.paste(rgba.convert("L"),mask=rgba.getchannel("A"))
            angle = rng.uniform(-4,4)
            original_w, original_h = glyph.size
            glyph = glyph.rotate(angle,Image.Resampling.BICUBIC,expand=True,fillcolor=255)
            rotated_w, rotated_h = glyph.size
            mask = glyph.point(lambda v: 255 if v < 225 else 0)
            bounds = mask.getbbox()
            glyph = glyph.crop(bounds)
            crop_w, crop_h = glyph.size
            side = rng.randint(45,75)
            glyph = glyph.resize(tuple(max(1,round(n*side/max(glyph.size))) for n in glyph.size),Image.Resampling.LANCZOS)
            y = 15 + (75-glyph.height)//2 + rng.randint(-8,8)
            box = (x,y,x+glyph.width,y+glyph.height)
            canvas.paste(ImageChops.darker(canvas.crop(box),glyph),(x,y))
            oracle = f"unit-{i:05d}-{len(units)}.png"
            glyph.save(args.out/oracle)
            units.append(dict(label=label, box=box, oracle=oracle, sample=r["sample_id"], sha256=r["image_sha256"]))
            if paired:
                units[-1]["session"] = r["session"]
                cos, sin = math.cos(math.radians(angle)), math.sin(math.radians(angle))
                for line in r["strokes"]:
                    points = []
                    for px,py in line:
                        dx,dy = (px-.5)*original_w,(py-.5)*original_h
                        rx,ry = rotated_w/2+cos*dx+sin*dy,rotated_h/2-sin*dx+cos*dy
                        points.append((x+(rx-bounds[0])*glyph.width/crop_w,y+(ry-bounds[1])*glyph.height/crop_h))
                    strokes.append(points)
            x += glyph.width + rng.randint(-5 if i%5==0 else 4,17)
        image = f"word-{i:05d}.png"
        width = max(u["box"][2] for u in units)+8
        canvas.crop((0,0,width,110)).save(args.out/image)
        manifest.append(dict(image=image,word=word,tokens=tokens,units=units,split=split,seed=args.seed+i))
        if paired:
            rng.shuffle(strokes)
            manifest[-1]["strokes"] = [[{"x":round(px/width,5),"y":round(py/110,5)} for px,py in line] for line in strokes]
    (args.out/"manifest.json").write_text(json.dumps(manifest),encoding="utf-8")
    print(f"Generated {len(manifest)} synthetic words, {len(words)} lesson spellings")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("dataset", type=Path)
    parser.add_argument("model_manifest", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--count", type=int, default=2040)
    parser.add_argument("--seed", type=int, default=596)
    generate(parser.parse_args())
