"""Replay the release's held-out images locally without adding learner data to the app."""
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

bundle, manifest = map(Path, sys.argv[1:3])
release = json.loads(Path("ml/models/resnet18-spatial-v2/evidence/RELEASE_STATUS.json").read_text())
with bundle.open("rb") as stream:
    assert hashlib.file_digest(stream, "sha256").hexdigest() == release["source_zip_sha256"]
with manifest.open(encoding="utf8") as stream:
    rows = sorted((r for r in csv.DictReader(stream) if r["split"] == "test"), key=lambda r:r["label"])
by_digest = {r["image_sha256"]:i for i,r in enumerate(rows)}
assert len(rows) == len(by_digest) == 630
with tempfile.TemporaryDirectory(prefix="baya-heldout-") as tmp, zipfile.ZipFile(bundle) as outer:
    root = Path(tmp)
    for part in outer.namelist():
        if not part.lower().endswith(".zip"):
            continue
        with zipfile.ZipFile(io.BytesIO(outer.read(part))) as inner:
            for name in inner.namelist():
                if name.lower().endswith(".png"):
                    data = inner.read(name)
                    i = by_digest.pop(hashlib.sha256(data).hexdigest(),None)
                    if i is not None:
                        (root/f"{i}.png").write_bytes(data)
    assert not by_digest, "Source archive does not cover the declared split"
    (root/"targets.json").write_text(json.dumps([r["label"] for r in rows]))
    subprocess.run(["node","experiments/spatial-v2/verify-browser.mjs"],check=True,
                   env={**os.environ,"BAYA_V2_HELDOUT":tmp})
