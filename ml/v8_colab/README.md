# BAYA V8 training and verification

[Open the standalone notebook](../notebooks/BAYA_V8_ResNet18_SNN_SSIM_RealNegatives.ipynb) · [Read the evidence and limitations](../../docs/verification/BAYA_V8_RESEARCH.md) · [Offline inference guide](guide.md)

## Running in Colab

1. Open the notebook in Colab and click **Runtime → Run all**. If no GPU is assigned, choose **Runtime → Change runtime type → GPU** and run all again.
2. Select **New_datasets.zip**, **BAYA_INCORRECT_DATASETS.zip** and **BAYA_V8_inputs.zip** from your computer. You can upload them together or one at a time. The last ZIP supplies the V7A baseline and review snapshot.
3. Check for **GPU connected** and **FULL TRAINING** in section 03. The audit runs first. Sections 15 and 16 show training progress for three grouped folds and the full comparison, with up to 50 epochs per model.
4. Keep the runtime active until the results download finishes. Checkpoints can resume within the same runtime while the files still exist. If the runtime is deleted, its local uploads, checkpoints and outputs can be lost.
5. Inspect the counts, masks, private review queue, near matches and contact sheets. Check reports/training_labels.json and private/training_supervision.csv to see how many real negatives actually contributed to each loss. Review reports/ablation_validation.json before interpreting the locked evaluation. Do not select a second candidate using test performance. Keep observed and provisional labels separate in any publication.
6. The verified ZIP downloads automatically. To try again, rerun only **Download results ZIP** in section 22 or use the Colab Files panel under BAYA_runs. The raw training manifests, reference drawings and checkpoint are sensitive. Private contact sheets, review queue and resume state stay outside the ZIP. The package contains a Python reference for the external stages that must accompany the model on a phone.

## Review and writer provenance

The supplied snapshot represents the original curator decisions. A curator accepting or rejecting a prompt does not establish an observed OCR class or independently verified validity. Update the source auditor journals and regenerate the companion to add adjudicated consensus. Bindings include sample ID, session, prior split, dimensions, target, strokes and PNG digest. A stale record stops the run.

If a contributor is known to have multiple sessions, put the same pseudonymous writer key against every corresponding nested ZIP SHA-256 in a private JSON object. Set LINKS to its filename. No names are needed. The notebook rejects unknown session hashes or conflicts. All linked sessions stay together. Without verified links, describe the results as session-held-out. Clearing COMPANION intentionally skips A and prior reviews. It cannot reproduce the supplied comparison.

## Local maintenance

Run these commands from the repository root in a Python environment with nbformat. The generated notebook includes all required code. The Python files in this directory are notebook cell sources and build utilities.

```powershell
python -m ml.v8_colab.prepare
python -m ml.v8_colab.build
$env:BAYA_V8_INPUT = 'tmp/baya-v8'
$env:BAYA_V8_OUTPUT = 'tmp/baya-v8/runs'
$env:BAYA_V8_NAME = 'new_smoke'
python -u -m ml.v8_colab.verify
python -u -m ml.v8_colab.audit_v7
$env:BAYA_V8_NAME = 'fixed_weights'
python -u -m ml.v8_colab.diagnostic
```

The preparation helper uses the original Downloads archives, existing local auditor workspaces and the validated V7A bundle and checkpoint. It writes only the private companion. For local execution place the two original ZIPs beside it or set INPUT to another folder holding all three inputs. The builder reads the supplied V7A notebook from Downloads and the local preprocessing contract. The host diagnostics replay the existing V7A weights. They never update the app. The external verifier and the final package are documented in [guide.md](guide.md).
