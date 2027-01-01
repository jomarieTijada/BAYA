# BAYA V7A Standard implementation

**PARTIAL — private candidate for local evaluation.** The web/PWA application uses V7A locally. Release approval and deployment remain disabled. The [verification report](../verification/BAYA_V7A_VALIDATION.md) and [paired comparison](../verification/BAYA_V7A_MODEL_COMPARISON.md) describe the external and word recognition limitations. See [activation and rollback](BAYA_V7A_ROLLBACK.md) for commands.

## Provenance and storage

**PASS** for run `20261229T075554_722767Z`. The downloaded package and executed notebook were matched by run, manifest and digest. Other notebook drafts and V7B work are unchanged. The weights, templates, profiles, calibration and reference embeddings are the original export. No training, threshold changes or reference regeneration took place.

| Item | Location and treatment |
|---|---|
| Executed notebook | `ml/research/v7a-standard/notebooks/`, SHA-256 `159affb5ea6d1902e29c07783e0fe96f530bc2d05b16a432a30017e362bda787` |
| Original evidence | `ml/research/v7a-standard/manifests/` contains frozen candidate, conversion check, release status and original SHA256SUMS. The manifest SHA-256 is `94074d0a07d3ecc449d4ff53813ebf738d3a010d917e2a5000dbf63564b96fb7` |
| Research | Adjacent `checkpoints/` holds best and final PyTorch weights. `exports/` holds ONNX. `reports/` holds original evaluation and fixtures. `documentation/` holds the export README. |
| Runtime | `apps/mobile/model-bundles/v7a-standard/` holds 246 original files and the separate `runtime.sha256.json`. One 44,951,388-byte model, nine JSON files including the bank, and 236 PNG templates. Git excludes private weights, embeddings, templates, research, preview and test intermediates. |
| Model | Original `model/model.tflite` maps explicitly to `modelv7.tflite`. SHA-256 `8182516de1e6ff5d8f3b27ccf2abd009d25e6dbbeee2e71cadeb2f7a6d8ddffe` |
| Policy | `similarity_policy.json` SHA-256 `1bb62172a117c8b709bb9714e2623a9df35362389c0d9fc44b91bd1a829b569e` |
| Selection | `model-bundles/registry.json`, `scripts/select-model.mjs` and `scripts/v7a-bundle.template` generate `ml/bayaActiveModel.json` and `ml/bayaBundle.ts`. Cache key `v7a-standard-800dd6ff89d5dbaf` includes the file hashes, policy and profile. |
| Verification | `scripts/testing/handwriting/v7a/`, `scripts/testing/verify-v4.mjs` and `scripts/testing/handwriting/optimization/words.mjs`. Public reports contain aggregate counts. Private intermediate records stay in ignored `tmp/v7a-check/`. |

The importer verified all 292 entries in the original manifest before use. Ten loose root files matched both source and destination hashes. Their verified originals were consolidated into the runtime directory and rehashed. The empty root template directory tree was moved to temporary staging. All 236 template images came from the verified package. The downloaded package, notebook, user documents and previous bundles remain intact.

## Audit and architecture

V6 drew to an intermediate 512-pixel canvas, used its own raster processing, two-term fusion and optional spatial, alignment and topology checks. Legacy quizzes could recrop before inference. The old label adapter expected embedded aliases, and saved results depended on previous grading rubrics. Those assumptions would change V7A geometry, reject exported matches or reinterpret history. Android Chrome also failed at the first inference with a partially compiled WebGPU graph.

* **Presentation** keeps the existing canvas brush, mascot, English and Filipino retry states, navigation and progress displays. `RecognitionMatchRow` shows calibrated classifier confidence on successful practice. The number is separate from validity and handwriting similarity. Failed or uncertain submissions hide predictions and quiz answers.
* **Application** routes practice, vowels, consonants, modifiers and quiz vectors through `ml/writingRecognition.ts`, `recognitionReliability.ts` and `content/writingMastery.ts`. `application/characterActivities` and `application/wordRecognition/service.ts` own decisions. Busy, drawing version, active target, focus, active learner and cancellation checks protect asynchronous results. The two-success mastery rule remains in place.
* **Data** uses a selected immutable bundle. `modelAssets.ts` verifies fetch integrity. Scoring methods identify V7A attempts separately. `bayaQuizHistory.json` preserves the historical label orders and rubrics, including `v7a-standard-v1`. Saved results are validated with their recorded rubric during rollback. Invalid V7A attempts stay in history but cannot earn the First Stroke star. Existing awards and historical scores are unchanged.

## Deterministic recognition

1. Reject malformed or out-of-range coordinates, empty input, excessive point counts, invalid timestamps and unusable geometry. Require three meaningful points with step 0.002, at most 4,000 points, normalized travel of at least 0.07 and physical extent of at least 10% of the shorter side. Keep stationary modifier taps on eligible shapes.
2. `ml/shared/vector.ts` restores physical coordinates, centers the all-point bounds at (79.5, 79.5) and sets the longest span to 112. Draw open LINE_8 segments with round caps and tap disks at 3×, round to eight decimals then nearest even, and area-downsample to 160 × 160. Compare components and holes at ink > 100. Any difference between widths 6.954635100383024 and 5.5 selects the thin rendering. Visible strokes, borders, guides and UI overlays never enter this render.
3. For raster-only input, `bayaPreprocessing.ts` composites over white, converts luminance to ink and requires ten pixels above 30. Use the centered 1.34× square crop with a ten-pixel minimum extent and Pillow-style bilinear sampling. `v7a/masks.ts` applies the skeleton distance ramp only when component, hole, endpoint and junction counts survive. Convert ink to 1 − ink/255, replicate to RGB, subtract [0.485, 0.456, 0.406] and divide by [0.229, 0.224, 0.225]. No augmentation runs in the application.
4. The ResNet-18 classifier and Siamese network use a Float32 NCHW image. FlatBuffer indices and JavaScript output slots have different meanings. The selector checks the pinned binary and conversion records. `signature.py` reads the graph indices directly. At run time LiteRT binds by exact name, shape and dtype, checks finite values and embedding norm, and releases temporary tensors.

| Tensor | Graph index | Shape | Transform |
|---|---:|---|---|
| image | 0 | [1,3,160,160] | RGB normalized Float32 |
| class_logits | 87 | [1,60] | Softmax for raw probability, softmax of logits divided by 0.25000410566244524 for reporting |
| embedding | 91 | [1,64] | Retain unit vector |
| validity_logit | 94 | [1,1] | Sigmoid |

5. Reject No Class (59), raw probability below 0.80, wrong prompted identity, then validity below 0.70, in that order. Labels retain export order. The shared D/R forms use `d`, `da_ra`, `de_di` and `do_du`. Existing `r`, `ra`, `re_ri` and `ro_ru` aliases resolve to those canonical IDs.
6. Compare four corresponding templates. `handwritingShape.ts` tries zero offset and clipped rounded centroid alignment (±6 pixels per axis), minimizing worst residual, then sum, then maximizing overlap and minimizing shift. Missing and extra ink use a seven-pixel Euclidean radius. Spatial similarity equals one minus the mean of clipped directional fractions and maximum residual component spans divided by 160. Foreground SSIM uses valid 11 × 11 Gaussian windows intersecting the foreground union, sigma 1.5, population moments and constants 0.0001 and 0.0009.
7. `v7a/features.ts` measures the ink > 30 mask with eight-connected components, four-connected holes, Zhang thinning and a graph with redundant diagonals suppressed. Crossings are junction clusters. Secondary marks use relative positions, area, span and spacing. Chains and cycles are traced once. Arcs of at least max(4, 0.04 × scale) are resampled at about 80 points per scale with at least five points. Gaussian smoothing uses sigma 3 and 5 with nearest endpoints or wrap for cycles. Features include normalized arc lengths, chord ratios, turn statistics, bend runs, inflections and eight undirected orientation bins. The lookup table carries its scikit-image license.
8. `v7a/score.ts` uses each family's exported medians and scales. The selector verifies each scale equals `max(1.4826 × MAD, floor × (1 + 1/√groups))`. For each feature compute `d = |input − reference| / scale` and `e = max(0, |input − median| / scale − 1)`. Family similarity is `exp(−mean(min(3, (d + min(d,e)) / 2)))`. SNN is `clamp(1 − ||z − r||₂ / 2, 0, 1)`. Mapped SSIM is `(1 + rawSSIM) / 2`.
9. For each reference sum 0.20 times each of SNN, mapped SSIM, spatial, topology and curvature. Accept if the best complete reference reaches 0.64 using unrounded numbers. No template mixing, additional veto, threshold relaxation, alternate model or dictionary rescue is available. Missing or incompatible evidence fails closed.

## Words, diagnostics and offline behavior

Guided fields use existing ownership checks. Freehand segmentation assigns original strokes before recognition. Both retain original coordinates and group geometry. The cache key includes selected model, policy, geometry and strokes. Unchanged validated slots can survive selective retry. Unresolved positions and extra ink remain visible to grading. Free writing is ungraded and the existing release restrictions on word quizzes and rewards remain.

The web runtime serializes inference, reuses the compiled model and decoded templates, and weakly caches reference features. Local preview runs inference in a dedicated worker beside the LiteRT 2.6 WASM files. Android uses CPU WASM after the observed GPU dispatch failure. Metro serves the private selection only on loopback. The private export directory is separate from `dist`. The service worker checks revisions, sizes and selected model identity. Rebuild before changing devices or model versions.

For an authorized local development session, add `?bayaCapture=1` to a writing practice URL. JSON includes the bundle and policy hashes, input geometry, eligibility, raw points, brush information, prediction, confidence, validity, threshold outcome, available structural features, all evaluated references, selected score and elapsed time. The normalized PNG is available for eligible vectors. Early rejection omits stages that never ran. A failed eligibility check has no normalized image. Keep captures private. Capture controls require `__DEV__` and are absent from release and static preview UI. No submission is sent to a remote recognition service.
