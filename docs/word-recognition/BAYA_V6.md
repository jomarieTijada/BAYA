# BAYA V6 Final recognition model

**Local development and Netlify export use the checked-in V6 topology selection.** The default V6 policy accepted 589 of 590 unreviewed originals and 118 of 781 invalid proxies. The [separate topology experiment](BAYA_V6_TOPOLOGY.md) keeps the original policy and network intact. The supplied release metadata still marks V6 as unapproved for production. These earlier replay results describe the original profile and do not validate the current build.

[Detailed per-class and subtype results](../verification/word-recognition/v6-comparison.json) · [Exported policy](../../apps/mobile/public/assets/models/baybayin/v6-final/similarity_policy.json) · [Training and evaluation reports](../../ml/models/v6-final/reports)

## Activation and Android Chrome

Run these PowerShell commands from the repository root. Model selection generates a complete build contract. Restart Metro or rebuild the export and reopen the app. Keep the same browser origin to retain learner data.

~~~powershell
Set-Location C:\BAYA
node apps/mobile/scripts/select-model.mjs v6-final ocr_validity_snn_ssim_spatial_topology
node apps/mobile/scripts/select-model.mjs --check
npm.cmd run export:web --workspace=apps/mobile
node apps/mobile/scripts/generate-pwa-service-worker.mjs --check
~~~

For an Android phone, connect one USB debugging device, authorize it and confirm `adb devices` shows `device`. Run this in a fresh PowerShell window. The preview flag allows early word practice and diagnostics. Omit it in ordinary builds, where word practice unlocks after all lessons.

~~~powershell
Set-Location C:\BAYA
adb devices
node apps/mobile/scripts/select-model.mjs v6-final ocr_validity_snn_ssim_spatial_topology
$env:EXPO_PUBLIC_BAYA_WORD_PREVIEW = '1'
$env:BAYA_WEB_OUTPUT_DIR = Join-Path $env:TEMP 'baya-v6-phone'
$env:BAYA_QA_PORT = '5074'
npm.cmd run export:web --workspace=apps/mobile -- --output-dir "$env:BAYA_WEB_OUTPUT_DIR"
if ($LASTEXITCODE) { throw 'Web export failed' }
adb reverse tcp:5074 tcp:5074
node scripts/serve-dist.mjs
~~~

Open [BAYA in Android Chrome](http://127.0.0.1:5074), close older preview tabs, complete offline preparation and grade a new drawing. Disconnect USB, turn off networking and reopen the same address. Do not clear site storage. For the automated benchmark, reconnect the phone, stop the preview server and run the following in the same shell.

~~~powershell
$env:BAYA_ANDROID_SERIAL = (adb get-serialno).Trim()
$env:BAYA_VERIFY_OFFLINE = '1'
node scripts/testing/verify-v4.mjs
~~~

## Rollback

Stop the server and use one selection command in a fresh PowerShell window.

~~~powershell
Set-Location C:\BAYA
# Historical V4 fallback
node apps/mobile/scripts/select-model.mjs v4
# Alternatively, default V5 hybrid
node apps/mobile/scripts/select-model.mjs v5-hybrid
# Alternatively, the previous V5 development selection
node apps/mobile/scripts/select-model.mjs v5-hybrid ocr_snn_ssim_structure
~~~

After the chosen command, run `node apps/mobile/scripts/select-model.mjs --check` and `npm.cmd run export:web --workspace=apps/mobile`. For the phone, rerun the preview block with the desired selection. The available V5 profiles are `ocr_snn_ssim`, `ocr_snn_ssim_spatial`, `ocr_snn_ssim_structure`, `ocr_snn_ssim_local` and `ocr_snn_ssim_generalized`. The classifier-only baseline cannot grade. Netlify exports the checked-in selection. After testing a rollback, restore the thesis profile with `node apps/mobile/scripts/select-model.mjs v6-final ocr_validity_snn_ssim_spatial_topology`.

## Files and compatibility

- The [registry](../../apps/mobile/model-bundles/registry.json), [selector](../../apps/mobile/scripts/select-model.mjs) and [243 SHA-256 entries](../../apps/mobile/model-bundles/v6-final.sha256.json) bind the selected weights, signatures, labels, preprocessing, policy, bank, templates and release metadata. V6 occupies [its own public directory](../../apps/mobile/public/assets/models/baybayin/v6-final). The V4 root and V5 subdirectory retain their original bytes.
- The [notebook](../../ml/notebooks/BAYA_V6_Final_ResNet18_Validity_SNN_SSIM.ipynb), [checkpoint, original README, provisional lexicon and ten reports](../../ml/models/v6-final) are research files. The [archive hashes](../../ml/models/v6-final/sha256.json) cover those copies. The versioned notebook preserves all cell sources and omits execution outputs containing handwriting and attempt identifiers. The original notebook remains local. Private replay inputs and individual predictions stay outside the production tree.
- Generated `bayaBundle.ts` and `bayaActiveModel.json` bind one contract per build. The worker generator prunes inactive models from the export, excludes provisional vocabularies, checks the selected hashes and versions the cache from the build and selection. Fetch integrity protects model and reference reads. A failed load cannot award credit. Session caches include bundle identity or belong to the selected build. Switching models requires no database reset.
- V4 uses 63 logits and a unit embedding with fusion 0.74, spatial and legacy checks. V5 adds No Class at 63, uses two 64-value heads and defaults to fusion 0.74. Its spatial profile uses 0.72. V6 has a separate validity output. No V5 branch, local or skeleton veto runs in V6.

## V6 contract

The LiteRT interpreter confirmed signature `serving_default` and input `args_0` at index 0, float32 NCHW `[1,3,160,160]`. The shared ResNet18 outputs are float32. Browser inference matches signature names, data types and shapes independently of enumeration order.

| Position | Tensor index | Full tensor name | Signature | Shape | Use |
|---:|---:|---|---|---|---|
| 0 | 93 | serving_default_output_0_output | output_0 | [1,60] | softmax |
| 1 | 99 | serving_default_output_1_output | output_1 | [1,64] | unit vector |
| 2 | 101 | serving_default_output_2_output | output_2 | [1,1] | sigmoid |

Training order comes from `labels.json`. No Class at 59 cannot be taught. Legacy `r`, `ra`, `re_ri` and `ro_ru` resolve to `d`, `da_ra`, `de_di` and `do_du` in V6. Approved lessons already use shared traditional targets. D/R, E/I and O/U readings remain available. Original quiz indices are checked against the stored rubric's [frozen schema](../../apps/mobile/ml/bayaQuizHistory.json). Resume counts use a canonical key and the existing two-success cap. Earned receipts stay keyed by milestone. Historical rows remain intact.

1. Validate canvas and capture only active learner paths, including taps and disconnected marks. V6 renders vectors isotropically at the training median path extent of 123.4 pixels and pen width of 7.2 pixels, measured across 3,245 training attempts. The backing surface supplies blank margins. This operates on vectors before rasterization. No guide layer, stroke deletion or second bitmap resize is involved.
2. Composite onto white and use Pillow RGB-to-L. Invert to ink, find the bounds of every pixel above 30/255, require at least 10 foreground pixels before and after resizing, and use `1.34 × max(width,height,10)`. Apply one inverse affine bilinear transform centered at (80,80). Convert back to white-background grayscale, repeat over RGB and normalize with the exported float32 ImageNet values. Stored reference PNGs are already normalized.
3. Reject invalid tensors, No Class, raw top probability below 0.80, a different canonical target or sigmoid validity below 0.85, in that order. At exactly 0.80 all subsequent gates still apply. Classification alone cannot pass.
4. Evaluate each of four references independently. Align by zero or nearest-even rounded centroid shift bounded to ±6 pixels per axis. Disallow clipped foreground. Minimize worst unmatched fraction, sum of fractions, then L1 shift, preferring zero on ties. Foreground pixels more than 7 pixels from the other mask are unmatched. Spans use the largest 8-connected residual bounding-box diagonal divided by 160.
5. Gaussian population SSIM uses sigma 1.5, radius 5, K1 0.01, K2 0.03, range 1 and the 11×11 expanded foreground union within the five-pixel interior. Reflected boundary samples cannot contribute on that interior. SNN is `clamp(1 − ‖z − zref‖₂/2, 0, 1)`. Fusion is `0.5 × SNN + 0.5 × (foreground SSIM + 1)/2`. Compare the aligned template with its original embedding.
6. The exported `ocr_validity_snn_ssim_spatial` policy requires one reference with fusion ≥ 0.76 and extra fraction ≤ 0.26434923201293453, missing fraction ≤ 0.26224489795918365, extra span ≤ 0.5100551440775791 and missing span ≤ 0.40950618127202915. Highest passing fusion wins. No comparisons are pooled across references.
7. Practice, assessment, mastery and word units use the shared decision. Rejections suppress the guess and percentage. Quizzes hide both on success too. Every word position retains ownership and must validate independently. Dictionary and expected-word substitution cannot repair failed ink. Guided retries, whole-word segmentation, cancellation and model-keyed caching remain. Scored word quizzes and progression stay disabled. Pending lexicon mappings require curriculum review.

## Browser comparison

All three builds replayed the same 1,916 inputs in desktop Chrome with WebGPU. The input SHA-256 is in the [aggregate report](../verification/word-recognition/v6-comparison.json). Each model used its own capture and grading contract. This compares application behavior on the V6 data distribution. The 590 originals cover all 59 common targets from two V6 test archives. Prompted identities and handwriting validity are unreviewed. No independently reviewed learner set was available. A first replay informed the capture investigation, so these are regression results. They cannot establish general accuracy or rank the networks independently of capture.

| Measure | V4 | V5 hybrid default | V6 |
|---|---:|---:|---:|
| Top-1 agreement with 590 original prompts | 71.69% | 61.02% | 590/590 |
| Macro precision / recall / F1 on originals | .656 / .717 / .661 | .641 / .610 / .601 | 1 / 1 / 1 |
| Top-1 agreement with 126 unknown proxies included | 59.08% | 67.88% | 99.30% |
| No Class precision / recall on that combined set | No head | .510 / 1 | 1 / .960 |
| Originals accepted | 232/590 | 191/590 | 589/590 |
| Provisional false rejection | 60.68% | 67.63% | 0.17% |
| Variations accepted | 198/486 | 205/486 | 469/486 |
| Invalid proxies accepted, including unknowns | 69/781 (8.83%) | 72/781 (9.22%) | 118/781 (15.11%) |
| Structural edits accepted | 69/655 | 72/655 | 118/655 |
| Structural edits accepted when OCR identity matched | 69/230 | 72/191 | 118/297 |
| Model bytes | 44,993,280 | 44,995,824 | 45,252,064 |
| Selected model assets in bytes | 46,174,048 | 46,179,223 | 46,384,501 |

**Evidence boundaries.** The 486 synthetic variations include position, scale, proportions, mild rotation, curved and angular resampling, thin and bold ink, order reversal, retracing and component spacing. Angular simplification passed only 44/59 and can change identity. The 59 small touch gaps are ambiguous and reported separately (57 accepted). The 781 negative proxies combine 655 structural or prompt defects with 63 scribbles and 63 unrelated drawings. Some edits can preserve a valid shape or create a different legitimate character. Structural negatives use the original target and unknowns are evaluated without a target. V4 and V5 reject many originals, which also depresses their negative acceptance rates.

| V6 defect | Accepted | V6 defect | Accepted |
|---|---:|---|---:|
| Major break | 47/59 | Added bridge | 30/59 |
| Connected loop | 13/59 | Crossing | 4/59 |
| Disconnected extra | 0/59 | Truncation | 8/59 |
| Omitted body | 0/53 | Flattened region | 5/59 |
| Severe bend | 0/59 | Multiple characters | 0/59 |
| Duplicate modifier | 10/19 | Wrong mark | 1/19 |
| Misplaced mark | 0/19 | Missing upper / lower / virama | 0/6, 0/5, 0/3 |
| Scribble | 0/63 | Unrelated | 0/63 |

LA had the sole original retry (OCR .9234, validity .6087). W had the lowest variation acceptance, 7/9. NGA, L, K and DA/RA each accepted 4/10 structural defects. These small samples do not justify character-specific rules.

### Why release is blocked

- With the old high-resolution stroke rasterizer, V6 accepted 110/590 originals, despite accepting 59/59 small offset drawings. The supplied raster images agreed with the notebook. The discrepancy arose upstream in the vector capture path. Matching the collector's training medians restored 57/59 originals on a validation subset and 589/590 on replay. This change affects all V6 paths uniformly. V4 and V5 retain their renderers. All exported thresholds remain fixed.
- On V6, 228 structural edits survived identity and the raw OCR floor. Validity rejected 53 and the coherent reference checks rejected 57 more. The remaining 118 passed every gate. The validity head alone passed 41.22% of structural edits. Even the [notebook regression report](../../ml/models/v6-final/reports/method_comparison.csv) records 11.44% acceptance among 857 OCR-matched structural negatives, despite 1.17% overall negative acceptance on its different mix of proxies.
- The validation-only threshold study used one original, crossing, break and detached addition per class. Increasing validity from .85 to .90 retained 57/59 originals and still accepted 47/177 edits. At .95 it retained only 56/59 originals and accepted 44/177 edits. Even .9999 retained just 22/59 originals while accepting 3/177 edits. No stricter validity setting tested met both targets. These are offline sensitivity measurements only. No experimental policy was activated and no untouched confirmatory set was available.
- Collect independently adjudicated real positives, hard negatives, valid angular forms, detached marks and paired defects from new writers on different phones. Prioritize breaks, incorrect connections and duplicated marks. Distinguish wrong prompts, invalid structure and unrelated input. Review reference diversity, train with observed validity labels and reserve a writer-disjoint test set before further calibration.

### Word checks

Seventeen approved lesson words were composed from single-character stroke recordings in the two modes. Each mode has 48 expected character tokens. A withheld interpretation counts as one word error and a deletion of the full token sequence. These are synthetic compositions with token-level CER and exact word scoring. Natural continuous handwriting remains unmeasured.

| Model | Boxed correct | CER / WER | Whole correct | CER / WER |
|---|---:|---:|---:|---:|
| V4 | 1/17 | .958 / .941 | 1/17 | .958 / .941 |
| V5 hybrid | 2/17 | .917 / .882 | 4/17 | .833 / .765 |
| V6 | 10/17 | .500 / .412 | 10/17 | .500 / .412 |

Every other composition was uncertain. No missing token was filled from the dictionary.

## Verification

- 104 mobile Jest suites passed, 1,245 tests. TypeScript and targeted ESLint passed. V4 and V5 each passed TypeScript and six rollback suites with 66 tests. All V5 selections were exercised. Production-mode web exports succeeded for V4 and V6. Metro warned about the existing Expo SQLite web import and used file-based resolution.
- Private conversion fixtures were absent. The [independent oracle](../../scripts/testing/handwriting/v6-oracle.py) loads the pinned notebook's inference definitions only and the saved checkpoint with weights-only loading. It checks interpreter metadata and numerical outputs, then uses one raw test image and a transparent colored edit per class. Regeneration reproduced the same 118 cases. The browser matched every normalized ink and float32 tensor hash, top class, winner where applicable, and decision (59 accepts, 59 retries). Maximum absolute errors were 1.34e-5 logits, 3.33e-7 embedding component, 2.01e-5 validity logit, 2.69e-6 confidence, 1.38e-7 validity probability, 2.52e-7 SNN, 2.61e-15 foreground SSIM, 1.26e-7 fusion and below 6e-17 spatial. This checks implementation consistency.
- Every one of the 236 reference images was associated with its original embedding. Maximum L2 discrepancy was 2.01e-6 for PyTorch and 1.59e-6 for WebGPU. Blank input and missing or corrupted assets failed safely. A blank middle word position remained unresolved.
- V6 build `v6-final-58ba715c3a263403` prepared 503 verified offline files totaling 116,106,003 bytes. Cold model reload and grading passed with the origin unavailable. V4 exported 519 files totaling 115,915,077 bytes. The V6 export contained only its own TFLite weights and no private dataset, provisional lexicon, checkpoint, notebook or CSV reports.
- Desktop Chrome WebGPU inference on the 236 normalized inputs took 76.98 ms median and 143.32 ms p95. The subsequent Samsung SM-S911B run in Android Chrome passed all 236 checks (47.93 ms median, 51.26 ms p95), 118 notebook parity cases and a cold offline inference check with 503 verified assets. The harness disconnected its local server. Device radios stayed unchanged. This covers Web/PWA only.

## Reproduce

Use Node 22 with the workspace dependencies, Chrome, Python with PyTorch, torchvision, NumPy, Pillow, SciPy and ai-edge-litert. Use a fresh PowerShell window. The private dataset must match the archived run configuration hash. Keep the generated files private. The browser harness keeps the legacy filename for compatibility.

~~~powershell
Set-Location C:\BAYA
# Historical replay uses the exported spatial profile.
node apps/mobile/scripts/select-model.mjs v6-final
node apps/mobile/scripts/select-model.mjs --check
node node_modules/typescript/bin/tsc --noEmit -p apps/mobile
npm.cmd test --workspace=apps/mobile -- --maxWorkers=2 --silent
npm.cmd run export:web --workspace=apps/mobile
$src = "$HOME/Downloads/BAYA_NEW_DATASETS.zip"
$tools = "scripts/testing/handwriting"
$work = Join-Path $env:TEMP ("baya-v6-" + [guid]::NewGuid())
python "$tools/v6-oracle.py" $src $work
$env:BAYA_V6_ORACLE = Join-Path $work 'oracle.json'
$env:BAYA_VERIFY_OFFLINE = '1'
node scripts/testing/verify-v4.mjs
Remove-Item Env:BAYA_VERIFY_OFFLINE,Env:BAYA_V6_ORACLE
$env:BAYA_COMMON_REPLAY = Join-Path $work 'validation'
python "$tools/v6-cases.py" $src $env:BAYA_COMMON_REPLAY validation
node scripts/testing/verify-v4.mjs v6-final
$env:BAYA_COMMON_REPLAY = $work
python "$tools/v6-cases.py" $src $work
foreach ($id in 'v4','v5-hybrid','v6-final') {
  node scripts/testing/verify-v4.mjs $id
  if ($LASTEXITCODE) { throw "Replay failed for $id" }
}
python "$tools/v6-report.py" $work "$work/comparison.json"
Remove-Item Env:BAYA_COMMON_REPLAY
node apps/mobile/scripts/select-model.mjs v6-final ocr_validity_snn_ssim_spatial_topology
~~~

The comparison uses verified in-memory selections and leaves the development build unchanged. The historical capture result is included only when the earlier private replay is available. Without the dataset, run the selector, tests, export and browser harness with only `BAYA_VERIFY_OFFLINE` enabled for reference, asset and offline checks.
