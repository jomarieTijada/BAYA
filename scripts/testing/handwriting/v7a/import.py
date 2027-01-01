"""Import a private V7A export. Run from the repository root."""
import hashlib
import json
import shutil
import sys
from pathlib import Path

run = "20261229T075554_722767Z"
src = Path(sys.argv[1])
notebook = Path(sys.argv[2])
mobile = Path("apps/mobile/model-bundles/v7a-standard")
research = Path("ml/research/v7a-standard")
manifest = src / "model/SHA256SUMS.json"
def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def check(ok, p):
    if not ok:
        raise ValueError(str(p))

check(digest(manifest) == "94074d0a07d3ecc449d4ff53813ebf738d3a010d917e2a5000dbf63564b96fb7", manifest)
check(run in notebook.read_text("utf8") and digest(notebook) == "159affb5ea6d1902e29c07783e0fe96f530bc2d05b16a432a30017e362bda787", notebook)
files = json.loads(manifest.read_bytes())
runtime = {}
plan = [(manifest, research/"manifests"/manifest.name), (notebook, research/"notebooks"/notebook.name)]
for key, expected in files.items():
    name = key.removeprefix("model/")
    local = "modelv7.tflite" if name == "model.tflite" else name
    source = src/key
    if name == "model.tflite" and not source.exists():
        source = src/"model"/local
    check(digest(source) == expected, source)
    if name.startswith("reports/"):
        dest = research/name
    elif name.endswith((".pt", ".onnx")):
        dest = research/("exports" if name.endswith(".onnx") else "checkpoints")/name
    elif name in ("README.md","RELEASE_STATUS.json","tflite_conversion_check.json","frozen_candidate.json"):
        dest = research/("documentation" if name == "README.md" else "manifests")/name
    else:
        runtime[local] = expected
        dest = mobile/local
        if Path(local).is_file():
            check(digest(Path(local)) == expected, local)
            source = Path(local)
    plan.append((source, dest))
for source, dest in plan:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not dest.exists():
        shutil.copyfile(source, dest)
    check(digest(dest) == digest(source), dest)
out = mobile/"runtime.sha256.json"
out.write_bytes((json.dumps(runtime, indent=2)+"\n").encode())
print(len(files), "export files verified,", len(runtime), "runtime assets")
