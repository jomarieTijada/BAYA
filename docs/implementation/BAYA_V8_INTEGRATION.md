# BAYA V8 handwriting integration

**31 December 2026 · Local evaluation only**

## Fresh checkout

This branch selects `v8` with profile `F-review-1`. Git excludes the runtime
weights, reference embeddings and 236 template images in
`apps/mobile/model-bundles/v8/`, plus the verification archive under
`ml/research/v8/`. Use the authorized full fixed_02 export ZIP whose
`SHA256SUMS` digest is listed under [artifact compatibility](#artifact-compatibility-and-cleanup).
With project dependencies installed, run these commands from the repository root.

```powershell
$archive = Read-Host "Full path to the fixed_02 export ZIP"
python scripts/testing/handwriting/v8/import.py "$archive"
node apps/mobile/scripts/select-model.mjs --check
npm run build
```

Expect `v8-6fdedfc9d34191d9 F-review-1`. The build verifies the offline package
in `apps/mobile/dist` and stops. Upload that folder manually only when authorized
to distribute the model and its references. Git-based builds require the same
private inputs. Missing or inconsistent files stop the build.

## Local review profile

The development and USB preview now use `F-review-1` with key `v8-6fdedfc9d34191d9`. The original stage F evaluation below uses `v8-4b7de87d618bfb50`. Its test results apply only to that original profile. The weights and training raster settings are unchanged. Only a near miss with OCR at least 0.99, learned validity at least 0.95, and matching component, hole, endpoint, junction and branch counts against the same reference may use fusion 0.71. The first pass remains 0.72. All other vetoes still apply. Single-character canvases show the vector path and scale the pen with the character.

From the repository root, select the candidate with `node apps/mobile/scripts/select-model.mjs v8 F-review-1` or restore stage F with `node apps/mobile/scripts/select-model.mjs v8`. Run `node apps/mobile/scripts/select-model.mjs --check`, then rebuild with `npm run preview:v8 --workspace=apps/mobile` after switching. For a USB preview, start `python scripts/testing/handwriting/v8/serve.py --port 8788` and run `adb reverse tcp:8788 tcp:8788` in another shell. Check for the correct model in the offline manifest. Reload after the new offline version installs.

V8 quiz failures now store a compact check locally with the failure reason, subtype, target, prediction, available scores, canvas and stroke statistics. For optional raw practice and quiz capture, visit `http://127.0.0.1:8788/?bayaAudit=1` in a private test session and confirm. In the **same tab**, use `?bayaAudit=export` to download before closing, then `?bayaAudit=0` to stop and clear the session buffer. The buffer retains at most 100 checks and 1.5 million serialized characters. Exported downloads contain handwriting and must be handled privately. No previous missing strokes are reconstructed.

Use `scripts/testing/handwriting/v8/oracle.py --development` for validation and generated cases only. Follow with `recheck.py --controls`, `check_thresholds.py` and `raster_probe.py` from the same directory, running Python from the repository root. The optional paired phone replay (`recheck.py`) requires the original private read-only database snapshot. Run `report_review.py` with its corresponding local `all_v8.csv`. Keep these outputs private. Use the original stage F profile for historical frozen checks below.

## Original frozen evaluation

The original stage F cache key was `v8-4b7de87d618bfb50`. At the time of this evaluation the production build selected V6 Final with topology. V7A Standard remains available for rollback. No training, deployment, database migration or new scored word activity was performed.

**Recommendation.** Keep V8 in evaluation. Across the same 884 test attempts it gave credit to 79 fewer incorrect examples and rejected 20 more intended-correct examples than V7A. The application matched the V8 reference implementation on all 2,291 comparisons. The reference policy itself still accepts some extra branches and gaps. The export marks release approval false, calibration provisional and verified writer sessions zero. Android hardware and independent adjudication remain outstanding.

## Private preview and Android

To build and serve a separate private preview of the active V8 profile, run these commands in PowerShell and leave the server running.

```powershell
Set-Location C:\BAYA
node apps/mobile/scripts/select-model.mjs --check
npm run preview:v8 --workspace=apps/mobile
python scripts/testing/handwriting/v8/serve.py --port 8788
```

To reproduce the original stage F evaluation, stop the earlier server with Ctrl+C first. Run from a local shell with `CI` and `NETLIFY` unset. The expected selector output is `v8-4b7de87d618bfb50 F`.

```powershell
Set-Location C:\BAYA
node apps/mobile/scripts/select-model.mjs v8
node apps/mobile/scripts/select-model.mjs --check
npm run preview:v8 --workspace=apps/mobile
python scripts/testing/handwriting/v8/serve.py --port 8788
```

The server checks the selected package, cache identity and file hashes, binds to loopback and supplies cross-origin isolation headers. Open [the local preview](http://127.0.0.1:8788/) on the PC. For Metro development use `npm run web --workspace=apps/mobile -- --localhost --clear` after selection. Use the built preview for offline testing.

Connect the phone by USB, enable USB debugging and accept the computer key on the unlocked phone. Use a **second PowerShell window**. Wait for one authorized row with state `device`. For multiple phones use `adb -s SERIAL` in place of `adb` on the reverse and launch commands.

```powershell
adb devices -l
adb reverse tcp:8788 tcp:8788
adb reverse --list
adb shell am start -a android.intent.action.VIEW -d http://127.0.0.1:8788/ -p com.android.chrome
```

1. Use Chrome on Android and a test learner. Confirm the BAYA page loads. Prepare offline resources through BAYA, wait for verification and install the PWA. Confirm an unmodified base, upper and lower kudlit, and krus-kudlit example work in practice.
2. Try a wrong target, no ink, missing and extra marks, altered curves and a partial word. Verify rejected attempts give no stars. Check the quiz hides incorrect readings and percentages, then correct one word box and confirm the other position stays intact. Repeat with English and Filipino feedback.
3. Close all preview windows. Remove only this test port with `adb reverse --remove tcp:8788`, disconnect USB and turn on airplane mode. Launch the installed icon again. Check recognition and saved progress, finger and pen input, orientation changes, response time and recovery after closing the app. The manifest requests landscape. Also check portrait in a browser tab.
4. Restore connectivity and stop the PC server with Ctrl+C. Recreate the reverse mapping for the next online run. Keep existing learner storage. Each port is a separate web origin with its own storage and service worker.

The optional automated Android comparison below exercises 118 validation cases. It complements the physical drawing and installation checks.

## Rollback

Stop the running preview or Metro before switching. Use the existing local V7A Standard package and verify `v7a-standard-800dd6ff89d5dbaf standard`.

```powershell
Set-Location C:\BAYA
node apps/mobile/scripts/select-model.mjs v7a-standard
node apps/mobile/scripts/select-model.mjs --check
npm run preview:v7a --workspace=apps/mobile
python scripts/testing/handwriting/v8/serve.py --port 8787
```

The preview server supports either private selection. Repeat the Android commands substituting 8787 for 8788. Close older tabs and verify the matching offline package before disconnecting. An installed copy on 8788 continues to contain V8. To return to V8, run the V8 rebuild block. The [V7A guide](BAYA_V7A_ROLLBACK.md) covers recovery of its private package and historical models.

To select V6 explicitly, run `node apps/mobile/scripts/select-model.mjs v6-final ocr_validity_snn_ssim_spatial_topology`. To restore the current profile, run `node apps/mobile/scripts/select-model.mjs v8 F-review-1`. Both local and Netlify exports preserve the selection. Build success does not establish production approval.

## Artifact compatibility and cleanup

The root delivery contained the deployable files. The matching full export in Downloads supplied the Python implementation, original manifests, frozen rule, reports and provenance. The import verified all 309 listed export entries and the 252-entry model inventory against the original manifests. The original name `model.tflite` maps to `modelV8.tflite` only after byte verification. The alternate research archive with a similar run name has different weights and was excluded, as were smoke exports.

| Identity | Verified value |
| --- | --- |
| Run, recipe, training trial, policy | `BAYA_V8_Full_01`, `BAYA_V8_fixed_02`, C, F |
| Build | `7c6bc89c30ad6821a072d7d3743df22a97d071ba4929e95b57994023bb92c2cb` |
| Export SHA256SUMS digest | `8bd5c52f2fd3096f2ddc13e91a87d944d5e6ccfde48d84fbcc32f46df9fe2118` |
| 44,951,376-byte TFLite SHA-256 | `993ffb783fcb811109332965d262923e6ab53c2ecaaee7e6e0b59c3ba994a5a1` |
| Python runtime SHA-256 | `9cf3dce5255844c4fba2fdd1632f54deb0eff763a9c2518e1ebc94c190442b0e` |
| Reference embeddings SHA-256 | `776db14a7bad0df8689a36c4e8995c9afc559cc53c8e26e3e6f7c77cb12a1ced` |

The selector verifies the registry, original digests, implementation identity, conversion report, label order, frozen rule, normalized embeddings, reference count and profile coverage. The supplied conversion report passed all 118 real probes. Missing files, incompatible settings and unexpected bytes are errors. The local runtime manifest preserves the original digests.

| Location | Contents and changes |
| --- | --- |
| `apps/mobile/model-bundles/v8/` | One active bundle of 247 runtime files comprising weights, 10 JSON artifacts and four PNGs for each of 59 targets. `runtime.sha256.json` indexes that set. The selector generates `ml/bayaBundle.ts` and `ml/bayaActiveModel.json` together. |
| `apps/mobile/model-bundles/v7a-standard/` | Independent V7A weights, bank, preprocessing and profiles. The registry retains earlier supported selections. |
| `apps/mobile/ml/shared/` | Shared vector and raster operations, masks, skeleton utilities with their license, inference worker and client. V7A and V8 retain separate comparison and scoring logic. |
| `apps/mobile/scripts/private-preview.mjs` | Replaces the V7A-only preview script. Private builds, worker names, manifests and storage keys are versioned. |
| `ml/notebooks/` and `ml/research/v8/` | Preserved notebooks including `BAYA_V8_fixed.ipynb`, original SHA256SUMS files, identity, release status, Python, frozen candidate, reports, training checkpoints and ONNX. Research material stays outside the web asset tree. |
| `scripts/testing/handwriting/v8/` and `v7a/` | Import, oracle, common loopback replay, stress cases, report generator, offline browser tests and preview server. Raw attempts and generated probes stay in ignored local storage. |
| `tmp/v8-check/original-delivery/` | Recovery copy of the 247 verified root files moved out of the project root. No application or build reads this copy. Training archives, review records, historical evaluations and unrelated working-tree edits were preserved. |

The private weights, bank, templates, research files, raw QA and previews are excluded from Git following the local model convention. A fresh checkout needs the matching archive before private selection. To restore missing V8 files from the original zip, use the following command. It verifies existing bytes before copying and stops on conflicts.

```powershell
Set-Location C:\BAYA
python scripts/testing/handwriting/v8/import.py "$HOME\Downloads\BAYA_V8_BAYA_V8_Full_01.zip"
node apps/mobile/scripts/select-model.mjs v8
node apps/mobile/scripts/select-model.mjs --check
```


## Three-tier design and learner behavior

| Tier | Responsibility |
| --- | --- |
| Presentation | The existing writing canvas collects learner strokes apart from guides, grids and overlays. The writing screens consume an assessment result, localize practice feedback in English and Filipino, and preserve existing controls, retries, mascot and quiz privacy. No model thresholds live in the views. |
| Application | `ml/writingRecognition.ts`, `ml/recognitionReliability.ts` and `content/writingMastery.ts` coordinate eligibility and full credit. `ml/handwritingShape.ts` dispatches to `ml/v8/` for the selected policy. `application/wordRecognition/` invokes the same grading path per segment, then aligns verified tokens. |
| Data and runtime adapters | The generated bundle, `ml/bayaModel.web.ts`, the worker and `ml/referenceBank.ts` load the selected contract, LiteRT, weights and reference data. The service worker verifies offline files. Existing repositories persist quiz evidence and progress through the existing database and sync interfaces. |

- The 59 known labels keep the exact V8 order. Output 59 (zero-based) is `no_class` and has no lesson or reference bank. `bayaClassLabels.ts` resolves historical and display aliases. D/R maps to `d`, DA/RA to `da_ra`, DE/DI/RE/RI to `de_di` and DO/DU/RO/RU to `do_du`. No separate R classifier is created. Lesson IDs and word tokens retain their existing roles.
- Vowels, consonant families, their modifier forms, Pantig, applicable values activities, practice and quizzes consume the shared decision. Only a complete pass earns graded credit. Stored V8 evidence carries the frozen rubric for rechecking. The achievement query recognizes the V8 rubric. Previous quiz versions and learner records remain readable without rewriting them.
- Wrong or uncertain attempts receive a retry. Specific mark feedback requires supporting evidence. Quiz failures hide predictions and confidence. Diagnostic measurements stay out of ordinary learner messages.
- Guided character boxes and segmented freehand words preserve unresolved positions. A dictionary or expected word cannot fill a failed position. Selective retry reuses unchanged evidence within the same model, input geometry and drawing. Editing ink, geometry or model invalidates the match. Free writing remains ungraded. Existing gates on scored word progression remain in force.
- Recognition runs through the web/PWA LiteRT path. The native Expo fallback continues to report unavailable recognition. An unavailable engine, damaged bank, missing metric or processing error cannot earn credit.

## What stage F actually runs

The model is a ResNet18 encoder with global average pooling. Python LiteRT inspected the native tensor table. The browser exposed logical slots in the following order. All values are FP32 with no quantization parameters.

| Tensor | Native index | Browser slot | Shape | Interpretation |
| --- | ---: | ---: | --- | --- |
| `image` | 0 | input 0 | 1 × 3 × 160 × 160 | NCHW normalized RGB |
| `logits` | 87 | output 0 | 1 × 60 | Raw classifier logits, external softmax |
| `embedding` | 91 | output 1 | 1 × 64 | Unit vector, L2 normalization in the graph |
| `validity` | 94 | output 2 | 1 × 1 | Raw binary logit, external sigmoid |

There is no inference prompt tensor or separate neural modifier, curvature or target head. Prompt compatibility is training-only. The external runtime supplies all remaining evidence.

### Input and normalization

Normalized stroke coordinates must be finite in [0,1]. V8 checks canvas dimensions, at most 4,000 samples, at least three meaningful points with step 0.002, travel at least 0.07 and physical extent at least 10% of the shorter side. The app retains the input integrity check for optional timestamps, requiring monotonic values and a positive elapsed interval when supplied. The Python comparison consumes coordinate paths without timestamps.

Vector capture converts to physical canvas coordinates, centers all ink at 79.5 and scales the longest extent to 112 pixels without stretching. The renderer uses 3× supersampling, nearest-even rounding, open LINE_8 polylines, tap disks and area downsampling. Width is 6.954635100383024. A 5.5-pixel witness guards against changes in component or hole counts at ink > 100. The unrounded paths in the same frame support cross detection. There is no tracing overlay, compulsory stroke count, order check or gap filling.

Raster capture composites alpha on white and uses 255 minus luminance. It needs at least 10 pixels above 30, a centered 1.34 × max(width, height, 10) crop and bilinear sampling. Skeleton distance normalization preserves the original when it changes topology. Bank PNGs are decoded in their existing frame. Both paths replicate `1 - ink/255` across RGB and normalize by means (0.485, 0.456, 0.406) and deviations (0.229, 0.224, 0.225).

### Decision order

1. Stop on insufficient input. Run independent OCR. Reject `no_class`, then raw top probability below 0.80, then a mismatched requested target. Temperature 0.9107891618501451 applies to reported softmax confidence only. The release record identifies grouped development out-of-fold calibration and marks it provisional.
2. Require sigmoid validity ≥ 0.35. Strong OCR cannot waive this gate. The model exports no additional validity calibrator.
3. Verify the expected modifier from the family profile. Connected components, relative offset, area, span, skeleton crossings and vector intersections distinguish above, below and virama marks. Additional, missing or incorrect marks veto credit. A modifier outside its profile limit of 4 yields uncertainty. Vowels have no modifier test.
4. Reject as incomplete when **all four** references have missing fraction > 0.55. Return uncertainty if either maximum standardized geometry or curvature deviation exceeds 9.
5. In export order, accept the **first single reference** with topology and curvature each ≥ 0.15, local SSIM and centerline each ≥ 0.15, and weighted total ≥ 0.72. Otherwise retry. All four pairs must be present and finite. Neither a high total assembled from different references nor an older spatial veto is part of stage F.

Per-class profiles cover 17 geometry and 23 curvature features. They include components, holes, endpoints, junctions, branches, mark position, spacing, open chains and endpoint and fork positions. Arc sampling, turning angles, direction distributions, inflections, reversals, local turns and hook measures include smoothing scales 1.6 and 4.0. The scorer applies the exported medians, scales and bounded per-feature losses.

Each pair shares a bounded integer alignment (±6 pixels) and spatial tolerance of 7 pixels. SNN is one minus half the Euclidean distance between unit embeddings. Foreground SSIM uses the 11 × 11 Gaussian window with sigma 1.5 and maps the result to [0,1]. Additional measurements include the 10th percentile across eligible 32 × 32 tiles, body and mark regions, half-resolution SSIM, bidirectional foreground distances, chamfer and the 95th percentile of centerline distances. Shared learner fields are computed once per comparison. Reference descriptors are cached by reference identity.

| Signal | SNN | SSIM | Spatial | Topology | Curvature | Local | Centerline | Body | Mark | Multiscale | Chamfer | Distance |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| F weight | .16 | .14 | .10 | .13 | .12 | .11 | .10 | .04 | .05 | .02 | .02 | .01 |

V7A Standard also has learned validity. Its validity floor is 0.70 and its five equally weighted similarities use a 0.64 threshold. V8 changes the trained outputs and bank, uses its own calibration and profiles, and adds explicit modifier and local checks with twelve weights. The new 0.35 and 0.72 thresholds belong to this particular export. No threshold was tuned on the test split.


## Python and browser verification

The [parity report](../verification/v8/integration/parity.json) compares the pinned Python `reference_runtime.py` and the actual browser implementation. Both read the same TFLite and V8 bank. Python used LiteRT on CPU. Chrome used LiteRT.js 2.6.0 on WASM. Classification, rejection reason, credit and accepted reference index matched on every applicable case. There were 2,291 inputs, 15 early insufficiency stops, 2,276 inferences, 1,859 known-class descriptions, 7,436 reference pairs and 1,252 accepted cases across all splits. The combined acceptance count is a parity check only.

| Measurement | Required absolute error | Observed maximum |
| --- | ---: | ---: |
| Canonical ink and NCHW tensor SHA-256, OCR identity, outcome, accepted reference | Exact | 0 differences |
| 60 logits and raw validity logit | 2e−4 | 0 |
| Unit embeddings | 1e−6 | 0 |
| Class probabilities and temperature-adjusted confidence | 1e−6 | 3.58e−7 |
| Sigmoid validity | 1e−6 | 4.34e−19 |
| Geometry and curvature features | 1e−8 | 1.08e−13 |
| Modifier measurements and tags | 1e−8 for numbers, exact tags | 0 |
| SNN | 1e−6 | 6.55e−8 |
| Foreground and local SSIM | 1e−8 | 3.89e−15 |
| Centerline, chamfer and foreground distance | 1e−6 | 1.43e−7 |
| Weighted fusion | 1e−6 | 1.59e−8 |

The table rounds small maxima up. Remaining double-precision pair fields use 1e−8. The replay checks raw evidence even when an earlier gate would reject the input. Timing excludes that second diagnostic pass. The first replay exposed equal-area component ordering and an edge discrepancy in local SSIM. Matching OpenCV component order and the reflected border for local windows fixed them. The final run used the original tolerances. Unit tests also cover thresholds, invalid and missing metrics, coherence, aliases, stored evidence, and exact tap and cross raster hashes.

### Paired real attempts

[Overall counts, validation, review subset, rejection reasons and timing](../verification/v8/integration/comparison.json) · [All 59 test classes](../verification/v8/integration/held-out-classes.csv) · [Modifier groups](../verification/v8/integration/modifier-families.csv)

The replay used the original archive hashes, split manifest and review records. It excluded training rows and one curator-rejected test primary. The test contains 589 intended-correct and 295 incorrect attempts across 59 classes. The labels describe the collection cohorts. Only 49 positives and 24 negatives in this test subset have curator decisions. There are two primary test sessions and one incorrect test session. The export verifies no independent writer identities. These results describe the named split and do not establish performance on new learners.

| Test measure | V7A Standard | V8 F |
| --- | ---: | ---: |
| OCR top-1 on primary | 588 / 589 (99.83%) | 588 / 589 (99.83%) |
| Primary accepted | 584 / 589 (99.15%) | 564 / 589 (95.76%) |
| Primary rejected, FRR | 5 / 589 (0.85%) | 25 / 589 (4.24%) |
| Incorrect rejected | 203 / 295 (68.81%) | 282 / 295 (95.59%) |
| Incorrect accepted, FAR | 92 / 295 (31.19%) | 13 / 295 (4.41%) |
| FAR on sufficient inputs | 92 / 280 (32.86%) | 13 / 280 (4.64%) |
| Curator subset, positive accepted | 48 / 49 | 46 / 49 |
| Curator subset, negative accepted | 5 / 24 | 0 / 24 |

Both pipelines stopped 15 insufficient negatives. V8 denied 18 incorrect attempts even though the requested label won with at least 99% raw confidence. Of 25 primary misses, 14 were uncertain, eight failed learned validity, two failed modifier checks and one matched a different target. LA and LO/LU had three misses each. NE/NI had two incorrect accepts. Each class has only five incorrect test examples. The CSV provides both the counts and rates so small denominators remain visible.

| Expected family | V8 primary accepted | V7A incorrect accepted | V8 incorrect accepted |
| --- | ---: | ---: | ---: |
| Base consonant | 133 / 140 | 26 / 70 | 2 / 70 |
| Above | 134 / 139 | 15 / 70 | 4 / 70 |
| Below | 133 / 140 | 24 / 70 | 5 / 70 |
| Virama | 135 / 140 | 22 / 70 | 2 / 70 |
| Vowels | 29 / 30 | 5 / 15 | 0 / 15 |

The separate validation sample used the first usable example in each cohort for each class. Both accepted 59 of 59 primary samples. V7A accepted 38 of 59 incorrect examples and V8 accepted four. These 118 probes are a deterministic integration subset. The archive's conversion check is separate. No training accuracy was used as generalization evidence.

### Templates, raster and synthetic cases

[Results by defect and transformation](../verification/v8/integration/stress.csv) · [Results by class and defect](../verification/v8/integration/stress-classes.csv)

Each column counts accepted inputs. Images for both models came from the same V8 templates. The template checks are regression tests, and their source favors V8. Synthetic edits are reproducible probes with no human adjudication. Added lines can overlap existing ink. The topology guard may preserve a source raster during a width change. Some wrong marks also change placement. These counts measure behavior under those transformations.

| Probe | Count | V7A accepted | V8 accepted |
| --- | ---: | ---: | ---: |
| Four unmodified templates per class | 236 | 235 | 227 |
| Alpha raster path | 59 | 59 | 55 |
| Thin / thick | 59 each | 59 / 59 | 59 / 57 |
| Smaller / larger | 59 each | 59 / 59 | 57 / 56 |
| Translated | 59 | 59 | 59 |
| Additional stroke | 59 | 7 | 1 |
| Additional branch | 59 | 31 | 33 |
| Local break | 59 | 6 | 8 |
| Erased band, loop, hook, excessive curves, scribble, wrong target | 59 each | 0 each | 0 each |
| Missing or misplaced modifier | 42 each | 0 each | 0 each |
| Duplicated modifier | 42 | 42 | 0 |
| Wrong modifier type | 42 | 14 | 0 |

V8 rejected nine of its own templates across D/R, GE/GI, KA, NG, S, WA and Y. These are reproducible policy outcomes. Extra branches and small breaks are the priority for expert review alongside false rejection of ordinary variants. All 42 duplicate marks reached the modifier veto. Only 14 wrong-type cases reached that veto because earlier gates also reject drawings. Per-defect names for the synthetic edits are known. The real incorrect cohort lacks independently verified defect labels, so its decision reasons should not be treated as expert diagnoses.

### Timing and offline verification

Chrome on Windows ran WASM with an emulated mobile viewport. These are local observations with other work running. Load time is one initialization per model. Median and p95 use the 869 sufficient test attempts, exclude UI, and include reference loading when applicable in the full path.

| Metric in ms | V7A | V8 |
| --- | ---: | ---: |
| Load | 954.7 | 1,373.5 |
| Inference median / p95 | 50.5 / 56.2 | 59.4 / 90.5 |
| Preprocessing through decision median / p95 | 77.6 / 94.4 | 103.4 / 168.5 |

V8 was slower here. Measure cold start, memory and repeated input on low-end phones before release.

| Check | Result |
| --- | --- |
| TypeScript, ESLint and architecture | Passed. 463 mobile sources, zero architecture violations. |
| Mobile Jest | 130 suites and 1,574 tests passed. |
| Offline worker | Eight Node tests passed, covering preparation, integrity, repair, activation and updates. |
| Private V8 web export | `baya-pwa-c7cd90c9a9652a81`, 490 verified files, 111,537,101 bytes. One TFLite, V8 only. |
| Production path built locally | `baya-pwa-6b90327496597a8d`, 485 verified files, 111,468,613 bytes. One TFLite, V6 topology only. Private local release guard refused V8. V8 was restored after the check. |
| V7A rollback | Selector and TypeScript passed. Two suites with 80 tests passed under rollback. Tap, cross and raster fixture differences were zero. The paired replay ran actual V7A inference. |
| [Canvas and failure controls](../verification/v8/integration/controls.json) | 177 identical ink reprojections, 59 original primary passes, three invalid inputs stopped. Missing and corrupted weights and a missing and corrupted fourth BA template all stopped grading. |
| Chrome and Edge desktop | Fresh browser profiles verified all 490 files. BA and TA worked online, then after browser restart with the origin stopped and network disabled. Guided BA–TA, unresolved second box, selective correction, freehand segmentation and a BA quiz passed offline. |
| Desktop installed PWA | Chrome installed into a disposable profile, closed, launched offline with standalone display mode and a controlling worker, recognized BA and TA, then uninstalled. |
| Responsive and practice | Checked 390 × 844 and 844 × 390 layouts, wrong-target retry without reward, then accepted correction. Chrome mouse and Edge simulated touch and pen were exercised. |
| Android and real handwriting hardware | Pending. `adb devices -l` returned no attached device. No physical Chrome, finger, stylus, hardware rotation, Android installation, iOS or low-memory result is claimed. |

The system tests sample specific activities. They do not represent a physical walkthrough of every lesson or a new word-level accuracy benchmark.


## Reproduce the checks

Run from the repository root with Node dependencies installed and both private bundles available. Use the V8 preview build above before offline testing. The offline check verifies its model key and requires generated cases. The preview and production build scripts regenerate their own offline manifests.

```powershell
Set-Location C:\BAYA\apps\mobile
node scripts/select-model.mjs --check
npx tsc --noEmit
npm run lint
npm run check:architecture
npm test -- --runInBand --silent
node --test scripts/offline-worker.test.mjs
$env:BAYA_WEB_OUTPUT_DIR = '.v8-preview'
node scripts/generate-pwa-service-worker.mjs --check
Remove-Item Env:BAYA_WEB_OUTPUT_DIR
Set-Location C:\BAYA
```

The local replay used Python 3.12, NumPy, SciPy, scikit-image, Pillow, OpenCV, ai-edge-litert 2.5.0, Python Playwright, Chrome and Edge. The oracle also searches `tmp/v8-deps/` for LiteRT. Put the original `New_datasets.zip` and `BAYA_INCORRECT_DATASETS.zip` in `tmp/baya-v8/`. The oracle checks their digests against the export identity. Keep these private. V7A and V8 snapshots use the same ordered cases without changing the active model.

```powershell
Set-Location C:\BAYA
python -u scripts/testing/handwriting/v8/oracle.py
# This workstation has a local Playwright install. Skip this line in a configured virtual environment.
$env:PYTHONPATH = 'C:\BAYA\tmp\v7a-check\deps'
python -u scripts/testing/handwriting/v7a/replay.py v7a-standard --v8-suite
python -u scripts/testing/handwriting/v7a/replay.py v8 --v8-suite
python scripts/testing/handwriting/v8/report.py
python -u scripts/testing/handwriting/v7a/replay.py v8 --stress
python -u scripts/testing/handwriting/v7a/offline.py v8
$env:BAYA_INSTALL_TEST = '1'
python -u scripts/testing/handwriting/v7a/offline.py v8
Remove-Item Env:BAYA_INSTALL_TEST
$env:BAYA_BROWSER = 'msedge'
$env:BAYA_POINTER_TEST = '1'
python -u scripts/testing/handwriting/v7a/offline.py v8
Remove-Item Env:BAYA_BROWSER, Env:BAYA_POINTER_TEST
```

The oracle regenerates private cases and golden measurements under `tmp/v8-check/`. The report compares exact ordered rows and records maximum errors, counts and file digests. Timings and the hashes of timed browser output can differ between runs. Numerical discrepancies leave a private `parity-failure.json` and stop the report. The [integration results directory](../verification/v8/integration/) contains aggregate evidence only.

For an attached physical phone with Chrome open and debugging authorized, first generate the cases and golden measurements as above. Set the serial shown by `adb devices -l` and run the following from the project root. The harness creates a temporary port mapping and removes it after the run. It runs the validation subset and writes local device data to `tmp/v8-check/phone-parity.json`. A numerical or decision mismatch must be investigated before promotion.

```powershell
adb devices -l
$env:BAYA_ANDROID_SERIAL = 'REPLACE_WITH_DEVICE_SERIAL'
python -u scripts/testing/handwriting/v7a/replay.py v8 --v8-suite --phone
python scripts/testing/handwriting/v8/report.py --phone
Remove-Item Env:BAYA_ANDROID_SERIAL
```

Before reconsidering release, independently review the false accepts and false rejects, collect writer-separated sessions including additional real incorrect attempts, validate calibration and verify the installed Android path. Keep the current export frozen for comparison.
