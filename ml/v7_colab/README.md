# BAYA V7 notebook sources

The two notebooks under `ml/notebooks` run independently. The Python files here maintain shared cells and verify the generated notebooks locally. They are unnecessary in Colab.

## New_datasets review updates

For the notebooks in `ml/notebooks/New_datasets`, follow the [current auditor instructions](../review/README.md). The older collection's snapshot has different sample bindings.

## Rebuild from a legacy review snapshot

From the project root, use a Python environment with the existing BAYA review tools and nbformat. Keep the private review workspace in its original location.

```powershell
python -m ml.v7_colab.snapshot
python -m ml.v7_colab.snapshot --check
python -m ml.v7_colab.build
```

The embedded supervision snapshot records exclusions, review status and source bindings. Rerun the check after changes in the gallery. Frozen experimental partition digests in the builder are deliberate. If a reviewed decision changes an exclusion or its evidence, check the new private manifests before pinning the revised digests for both notebooks. Alternatively supply the same refreshed `tmp/v7-colab/supervision.json` as SNAPSHOT in each notebook. The comparison still requires matching split, evaluation and template digests.

For reviewed training, first finish independent adjudication, verify writer identities and reserve a disjoint writer roster. Run `python -m ml.v7_colab.snapshot --reserved path/to/roster.json` locally using a JSON list of verified reserved codes. Supply the resulting private snapshot to both notebooks and select reviewed mode. Keep the roster local. The adjudication preflight and split coverage guards must pass. A new review cannot make historically inspected cohorts independent.

## Verify

Use the two original ZIPs in the current user's Downloads directory, a Jupyter Python kernel with the notebook dependencies, and the ImageNet ResNet18 cache or access to the official weights. The builder prepares an optional V6 ZIP from hash-checked registry assets. On the original audit workstation the LiteRT and FlatBuffers modules are available under `tmp/v6-python`.

```powershell
$env:PYTHONPATH = "$PWD\tmp\v6-python;$PWD"
python -m unittest discover -s ml/v7_colab -v
python -m ml.v7_colab.smoke A B
python -m ml.v7_colab.verify
node apps/mobile/scripts/select-model.mjs --check
```

The second kernel uses the first kernel’s package. Local executed copies, source manifests, training checkpoints and candidate ZIPs remain under `tmp/v7-colab`. Treat this directory and all handwriting templates as private. Smoke packages test execution and conversion only. They are ineligible for deployment.
