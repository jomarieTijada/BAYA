"""Import only the pinned fixed_02 export. Original manifests retain model.tflite."""
import hashlib
import json
import sys
from pathlib import Path
from zipfile import ZipFile

ROOT_HASH = "8bd5c52f2fd3096f2ddc13e91a87d944d5e6ccfde48d84fbcc32f46df9fe2118"
app = Path("apps/mobile/model-bundles/v8")
research = Path("ml/research/v8")
runtime = {}
plan = {}


def sha(content):
    return hashlib.sha256(content).hexdigest()


def read_manifest(content):
    return {name: digest for digest, name in
            (row.split("  ") for row in content.decode().splitlines())}


def require(condition, key):
    if not condition:
        raise ValueError(f"Integrity mismatch: {key}")


with ZipFile(sys.argv[1]) as archive:
    original = archive.read("SHA256SUMS")
    require(sha(original) == ROOT_HASH, "SHA256SUMS")
    hashes = read_manifest(original)
    require(len(hashes) == 309 and set(archive.namelist()) == set(hashes) | {"SHA256SUMS"}, "inventory")
    for key, digest in hashes.items():
        require(sha(archive.read(key)) == digest, key)
    model = read_manifest(archive.read("model/SHA256SUMS"))
    require(len(model) == 252 and all(hashes["model/" + k] == h for k, h in model.items()), "model")
    for key in [*hashes, "SHA256SUMS"]:
        name = key.removeprefix("model/")
        dest = research / key
        if name in model and (name.endswith(".tflite") or name.endswith(".png")
                              or (name.endswith(".json") and name != "frozen_candidate.json")):
            local = "modelV8.tflite" if name == "model.tflite" else name
            runtime[local] = model[name]
            dest = app / local
            if Path(local).is_file():
                require(sha(Path(local).read_bytes()) == model[name], local)
        if dest.exists():
            require(sha(dest.read_bytes()) == hashes.get(key, ROOT_HASH), dest)
        else:
            plan[dest] = key
    for dest, key in plan.items():
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(archive.read(key))
        require(sha(dest.read_bytes()) == hashes.get(key, ROOT_HASH), dest)

(app / "runtime.sha256.json").write_bytes((json.dumps(runtime, indent=2) + "\n").encode())
print(len(hashes), "verified export entries,", len(runtime), "runtime assets")
