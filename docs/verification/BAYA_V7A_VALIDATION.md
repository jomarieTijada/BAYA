# V7A Standard local verification

**PARTIAL** overall. Numerical parity, model switching, offline restart, rejection safety, regression tests and physical Chrome recognition passed. [Comparative results](BAYA_V7A_MODEL_COMPARISON.md) identify substantial external and freehand word limitations. This is a private research candidate. No external deployment was performed.

## Integrity and numerical parity

**PASS** for the 44,951,388-byte model and mapped original digest `8182516de1e6ff5d8f3b27ccf2abd009d25e6dbbeee2e71cadeb2f7a6d8ddffe`. The original manifest covered 292 entries. The runtime manifest covers 246. Physical Float32 input index 0 and output indices 87, 91 and 94 match the [implementation contract](../implementation/BAYA_V7A_IMPLEMENTATION.md). LiteRT JS reported output slots 0, 1 and 2. Names and dimensions matched.

**PASS** for reproducing the conversion input selection. The pinned notebook's inference and evaluation definitions reconstructed 5,014 evaluation cases. Their evaluation SHA-256 `02acca9c0cd95d4bf869c6cc43392cc8e37a34abc88e96915d16aa526dd31cb8` matched the original comparison input. The notebook's selection order recovered 59 validation originals, one No Class and 52 structural probes. No training cells ran. The CPU PyTorch oracle used the original best checkpoint. Chrome ran the selected TFLite bytes through the app service. A separate repeat of the 112 probes also passed.

| Status | Verification | Observed difference |
|---|---|---|
| PASS | 59 source vectors, physical coordinates, bounding boxes, widths and guard decisions | Zero coordinate difference. Five used the thin witness. |
| PASS | 112 canonical images, masks and NCHW tensors | Zero differing pixels. Exact mask and tensor hashes. |
| PASS | Classification logits and unit embeddings | Maximum absolute errors 2.8611 × 10⁻⁵ and 2.5332 × 10⁻⁷ |
| PASS | Raw, calibrated and validity probabilities | Maximum absolute errors 8.3447 × 10⁻⁷, 1.5498 × 10⁻⁶ and 6.0347 × 10⁻⁷ |
| PASS | 111 feature vectors and 444 reference comparisons | Feature error ≤ 5.31 × 10⁻¹⁴. Alignment exact. SNN error ≤ 2.97 × 10⁻⁷. Raw and mapped SSIM, spatial, topology and curvature errors < 10⁻¹². |
| PASS | Fusion, top class and final decision | Fusion error ≤ 5.94 × 10⁻⁸. All 112 classes and decisions agree. |
| PASS | Exported tap, cross and raster fixtures | Zero pixel differences. All checked features and comparison scores within 10⁻⁸. |

The network bounds use the conversion contract, absolute 0.0002 and relative 0.00001. Rendering and tensor digests require equality because the transforms are deterministic. Geometry and SSIM allow 10⁻⁸ absolute error for differences in double-precision reductions. SNN and fusion allow 10⁻⁶ for accumulated Float32 embedding error. These checks never affect application acceptance. Diagnostic comparisons for rejected known-class probes run separately from grading. No Class has no reference bank. The [machine-readable parity report](v7a-standard/parity.json) includes maxima.

Historical export measurements were 99.66% OCR, 584/590 original accepts, 840/842 variation accepts, 404/407 defect rejections, 236/236 unrelated rejections and 112/112 conversion agreement. The actual browser replay recomputed these counts independently from 2,506 diagnostics and 112 validation probes. The aggregate counts matched. The other cases in the reconstructed input set were not all run in Chrome.

## Regression, offline and device matrix

| Status | Executed check | Evidence |
|---|---|---|
| PASS | Jest application suites | 126 suites, 1,530 tests. Includes mastery, quiz history, local persistence, progress, rewards, retry, words, model validation, all labels, alias handling and inclusive thresholds at 0.80, 0.70 and 0.64 with ±Number.EPSILON. |
| PASS | Static checks | TypeScript for V7A and restored V6 topology, Expo lint and architecture scan of 446 sources with zero violations |
| PASS | Model and cache controls | 10 Node checks. Missing and corrupted model and reference downloads failed safely in Chrome. Blank and stationary-only input received no credit. |
| PASS | Rollback | Activated and checked V4, V5 Hybrid, V6 spatial, V6 topology and V7A again. Separate release-mode selection and isolated web export yielded V6 topology alone, 477 assets and 111,127,492 bytes. |
| PASS | Private package | `baya-pwa-295dc333cfcc0e61` contained 481 assets and 111,428,961 bytes. Exactly one model and all 246 runtime hashes verified. No research notebooks, checkpoints, ONNX, datasets or old weights. |
| PASS | Complete desktop Chrome restart offline | 481/481 verified ready. Closed the browser, stopped the loopback server, relaunched the profile offline. The exported worker recognized BA and TA, then guided BA–TA. The writing UI rejected BA for A, allowed retry and recognized A. |
| PASS | Desktop Chrome mobile layout | 390 × 844 and 844 × 390 landing views, landscape writing screen and controls. Offline click-to-feedback times were 199.17 ms for retry and 337.63 ms for correction. |
| PASS | Physical Android Chrome, SM-S911B | 59/59 validation originals accepted with correct top class. Service median 1,055.10 ms, P95 1,247.35 ms. Observed JS heap at completion 27,998,663 bytes. [Device aggregate](v7a-standard/android.json) |
| PASS | Physical Android Chrome practice screen | On the rebuilt preview, wrong BA for A produced retry in 153.75 ms and no achievement. A after retry produced success in 232.41 ms. The automation's corresponding total waits were 290.9 and 365.4 ms. |
| PARTIAL | Device coverage and performance | Automated input and a controlled 844 × 390 viewport on the phone. Two end-to-end examples do not yield a reliable latency distribution. No crash or frozen canvas was observed in the final checks. |
| NOT TESTED | Remaining coverage | Physical offline browser restart, installed Android PWA relaunch, hardware rotation, natural finger input, low-end Android, iOS, native inference, peak process memory and prolonged leak testing. No independently reviewed valid or invalid cohorts. |

The [machine-readable run summary](v7a-standard/verification.json) records the build identities, automated checks and screen timings. The device service timer includes preprocessing, inference, comparisons and the returned decision on one original per class. Different classes require cold reference fetches over ADB. The writing-screen timer measures button click to feedback DOM mutation, including the UI submission flow, in a separate run with the exported worker. The screen check uses a disposable test learner and in-memory prerequisites. Account creation and lesson progression are outside that fixture. Heap is a point sample and excludes native allocations.

Two failures discovered during testing were resolved. Partial WebGPU compilation failed during Android dispatch, so V7A runs WASM there. First Stroke initially counted an invalid writing attempt. A failing database regression test reproduced the star and now passes. The phone retry flow was repeated after the fix. The restored V6 build also passed after making optional temperature access safe.

## Reproduction in PowerShell

Run from the workspace root with installed npm dependencies, local Chrome and the authorized private materials. See [activation, rollback and Android commands](../implementation/BAYA_V7A_ROLLBACK.md). The current workspace uses Python 3.12 with PyTorch 2.13.0, torchvision 0.28.0, NumPy 2.5.1, OpenCV 4.14.0.94, Pillow 13.0.0, SciPy 1.18.0, scikit-image 0.26.0, scikit-learn 1.9.0 and Matplotlib 3.11.1. For a separate environment also install Playwright 1.66.1, tflite 2.18.0 and their dependencies. This workspace has those helper packages in `tmp/v7a-check/deps`.

```powershell
Set-Location C:\BAYA
$qa = 'scripts/testing/handwriting/v7a'
$env:PYTHONUTF8 = '1'
$env:PYTHONPATH = 'tmp/v7a-check/deps'
node apps/mobile/scripts/select-model.mjs v7a-standard
node apps/mobile/scripts/select-model.mjs --check
python "$qa/signature.py"
python -u "$qa/oracle.py" "$HOME\Downloads\New_datasets.zip"
node "$qa/fixtures.mjs"
python -u "$qa/external.py" "$HOME\Downloads\New_datasets.zip" "$HOME\Downloads\BAYA_DATASETS_new_real.zip"
python -u "$qa/replay.py"
python -u "$qa/replay.py" --probes
python -u "$qa/replay.py" --stress
python -u "$qa/replay.py" --external
python -u "$qa/replay.py" v6-final
python -u "$qa/replay.py" v6-final --topology
python -u "$qa/replay.py" v6-final --external
python -u "$qa/replay.py" v6-final --external --topology
```

Run the Android commands in the rollback guide to supply the phone replay. Then regenerate summaries and run the remaining checks.

```powershell
python "$qa/report.py"
python "$qa/comparison_plot.py"
$env:BAYA_FORCE_WASM = '1'
node scripts/testing/verify-v4.mjs v7a-standard
$env:BAYA_WORD_PROBE = '1'
node scripts/testing/verify-v4.mjs v7a-standard
Remove-Item Env:BAYA_WORD_PROBE, Env:BAYA_FORCE_WASM
npm test --workspace=apps/mobile -- --maxWorkers=3 --silent
node node_modules/typescript/bin/tsc --noEmit -p apps/mobile
npm run lint --workspace=apps/mobile
node apps/mobile/scripts/check-architecture.mjs
node --test apps/mobile/scripts/offline-worker.test.mjs scripts/testing/handwriting/optimization/selector.test.mjs
npm run preview:v7a --workspace=apps/mobile
python -u "$qa/offline.py"
```

Word replay also needs the existing private `tmp/recognition-audit-20261227` inputs for frozen, replay and external sets. Set `BAYA_OPT_INPUTS` to the equivalent authorized directory if it has moved. The harness checks the hashes against the prior audit. Use the same input archives and notebook. Stop on a failed assertion. The offline and phone fixtures are local QA utilities. Never upload the contents of `tmp/v7a-check` or the private preview.
