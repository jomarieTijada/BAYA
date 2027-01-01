"""Isolated, local review of the original incorrect-writing collector archive."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from . import review
from .screen import display_name

NAME = "BAYA_INCORRECT_DATASETS.zip"
DIGEST = "a4ac9a83ed0ac0b8cc5e02513c077e4af51fddbbf942cd3d432a86924174c3af"


def build(folder, aliases):
    from . import inventory
    source = Path.home() / "Downloads" / NAME
    if inventory.archive_info(source)["sha256"] != DIGEST:
        raise ValueError("Unexpected incorrect dataset archive")
    (folder / "images").mkdir()
    rows = []
    stats = inventory.inspect_collector(
        source, "incorrect_alias" if aliases else "incorrect", {}, rows, [], defaultdict(list),
        directory=folder, splits=["review"] * 6, aliases_only=aliases)
    stats["duplicates"] = {k: inventory.duplicates(rows, k)
                           for k in ("id", "path", "raster", "normalized", "image_sha256")}
    stats["flags"] = Counter(f for r in rows for f in r["flags"])
    stats["classes"] = {display_name(k): v for k, v in stats["classes"].items()}
    queue = json.dumps(review.balanced(rows), allow_nan=False).encode()
    stats.update(source=NAME, sha256=DIGEST, queue_sha256=review.sha(queue))
    (folder / "queue.json").write_bytes(queue)
    inventory.save_json(folder / "dataset.json", stats)


def load(folder, aliases):
    stats = json.loads((folder / "dataset.json").read_bytes())
    queue = (folder / "queue.json").read_bytes()
    if stats["sha256"] != DIGEST or review.sha(queue) != stats["queue_sha256"]:
        raise ValueError("Collection mismatch. Existing reviews preserved.")
    rows = json.loads(queue)
    targets = review.LABELS["label_aliases"].values() if aliases else review.LABELS["classes"][:-1]
    records = {r["sample_id"]: r for r in rows}
    if len(records) != len(rows) or Counter(r["target"] for r in rows) != Counter({t:30 for t in targets}):
        raise ValueError("Unexpected prompt distribution")
    for sid, row in records.items():
        path = folder / "images" / (sid + ".png")
        if path.is_symlink() or row["image_path"] != f"images/{sid}.png" or review.sha(path.read_bytes()) != row["image_sha256"]:
            raise ValueError("Image does not match the original queue")
    return records


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--aliases", action="store_true", help="Separate legacy R prompts")
    parser.add_argument("--port", type=int)
    parser.add_argument("--no-open", action="store_true")
    parser.add_argument("--curator", default="curator")
    parser.add_argument("--reviewer")
    parser.add_argument("--verify", action="store_true")
    parser.add_argument("--export", action="store_true")
    args = parser.parse_args()
    folder = review.ROOT / "tmp" / ("baya-review-incorrect-r" if args.aliases else "baya-review-incorrect")
    if not folder.exists():
        folder.parent.mkdir(exist_ok=True)
        with TemporaryDirectory(dir=folder.parent) as tmp:
            stage = Path(tmp) / "import"
            stage.mkdir()
            build(stage, args.aliases)
            load(stage, args.aliases)
            stage.rename(folder)
    rows = load(folder, args.aliases)
    review.WORK = folder
    print(len(rows), "verified drawings in", folder, flush=True)
    if args.verify:
        return
    mode = "expert" if args.reviewer else "curator"
    identity = args.reviewer or args.curator
    if args.export:
        gallery = review.Gallery(rows, mode, identity)
        try:
            output = [dict(sample_id=sid, target=r["target"], session=r["session_id"],
                           attempt_token=r["id"], decision=gallery.status(sid).get("decision", "unreviewed"),
                           defect=gallery.status(sid).get("defect"), observed=gallery.status(sid).get("observed"))
                      for sid,r in rows.items()]
            path = folder / f"{mode}-{gallery.reviewer}.json"
            path.with_suffix(".tmp").write_text(json.dumps(output, indent=2), encoding="utf8")
            path.with_suffix(".tmp").replace(path)
            print(path)
        finally:
            gallery.db.close()
        return
    name = "Incorrect handwriting" + (" · Legacy R prompts" if args.aliases else "")
    review.serve(rows, identity, args.port or (5395 if args.aliases else 5394), mode,
                 not args.no_open, name)


if __name__ == "__main__":
    main()
