# BAYA V8 research report

> Historical pre-training study. See the [fixed_02 integration and replay](../implementation/BAYA_V8_INTEGRATION.md) for the final exported candidate, local selection, release restrictions and measured comparison.

[Training notebook](../../ml/notebooks/BAYA_V8_ResNet18_SNN_SSIM_RealNegatives.ipynb) · [Colab instructions](../../ml/v8_colab/README.md) · [Mobile contract](../../ml/v8_colab/guide.md) · [Measured results](v8/evidence.json)

**Decision — keep V7A deployed.** The V8 pipeline is executable and separately versioned. The local measurements below cover data quality, a V7A replay, a fixed-weight validation experiment and engineering smoke tests. A fully trained V8 model still needs evaluation. No final V8 test inference, phone benchmark or production replacement was performed.

## Source and scope

The supplied V7A notebook contained 72 cells. Its SHA-256 was `159affb5ea6d1902e29c07783e0fe96f530bc2d05b16a432a30017e362bda787`. I used the unsuffixed downloads and the existing V7A Standard checkpoint and runtime assets from run `20261229T075554_722767Z`. The preparation script checks artifact hashes against the repository manifest. The builder reuses the original preprocessing, augmentation, ResNet-18, reference selection, external geometry and FP32 lowering source. The generated notebook has no local module dependency.

The separate Gemini analysis was unavailable. The technical assessment below evaluates the hypotheses in the request directly. Attribution to Gemini and a recommendation-by-recommendation comparison against its original text remain open.

## Inventory and audit

| Archive | Nested ZIPs | Original drawings | Excluded legacy R | Retained | Per retained class | Capture eligible |
|---|---:|---:|---:|---:|---:|---:|
| New_datasets.zip | 15 | 4,725 | 300 | 4,425 | 75 | 4,425 |
| BAYA_INCORRECT_DATASETS.zip | 6 | 1,890 | 120 | 1,770 | 30 | 1,599 |
| Total | 21 | 6,615 | 420 | 6,195 | 105 | 6,024 |

Every session had 63 original targets and five attempts per target. The four separate legacy R tokens were excluded. Shared D/R, DA/RA, DE/DI/RE/RI and DO/DU/RO/RU remain. The network has 59 known classes and one separate No Class output. No input was edited.

- The audit flagged 2,011 distinct rows. Flags overlap. It found 171 capture failures, 35 vector/raster discrepancies within the failures, 181 clipping risks, seven unusual complexity flags and one unusual stroke geometry flag. All rows remain in the manifest. Ineligible inputs receive no credit.
- No exact duplicates were detected. Two candidate pairs had thumbnail cosine at least 0.98. The full mask overlaps were 0.846 and 0.858, below the 0.94 quarantine rule. One pair stayed within one session. The cross-partition HA pair had 90 versus 68 points and different starts. They remain flagged. There is no proof these are the same writer.
- There were 997 modifier checks and 1,422 lateral-position flags. These broad geometry cues are triage aids. A naturally off-center mark can be legitimate. Inspect the class sheets before promoting flags to labels.
- The replay bound 531 curator decisions to sample identities, image and stroke content. The primary set had 408 accepts and three rejects. The latter conflict with cohort intent and are masked. All 120 reviewed incorrect attempts were rejected for their prompt. There were 5,664 unreviewed drawings, zero independently adjudicated samples and zero verified writer links. These data cannot support an expert-validated accuracy claim.
- Session groups are based on nested ZIP digests. The training split contains 3,245 primary and 1,180 intended incorrect drawings. Validation and test each contain 590 and 295. The split reuses the verified V7A validation and diagnostic provenance. The first four incorrect sessions used for exploration remain in training. The two reserved negative sessions have only one session each, so a between-session uncertainty interval for rejection is unavailable. The previous V7A diagnostic set is historical and cannot substitute for a new external cohort.

## What failed in V7A

The V7A batch sampler and loss in source cells 31 and 37 use paired views, weighted validity BCE and a batch-hard unit-margin loss. There was no training distribution from the supplied real-negative archive. The synthetic edit screen avoids assigning many potential alternative readings a negative label. This protects label semantics but leaves gaps in real modifier and malformed-character examples. Earlier [mobile validation](BAYA_V7A_VALIDATION.md) reported 404 of 407 synthetic defect rejections. That benchmark did not demonstrate reliable rejection of these real attempts.

[The reproducible replay](../../ml/v8_colab/audit_v7.py) applied the original model and its own four-template bank to the four exploratory incorrect sessions.

| Sequential V7A condition | Remaining |
|---|---:|
| Intended incorrect drawings | 1,180 |
| Valid vector capture | 1,034 |
| OCR top-1 matches prompt | 755 |
| Raw probability ≥ 0.80 | 646 |
| Sigmoid validity ≥ 0.70 | 406 |
| Best coherent reference score ≥ 0.64 | 373 |

Of those 373 accepts, 316 had raw confidence of at least 0.99. The best-scoring reference had a spatial, topological or curvature component below 0.64 in 139 cases. That comparison is diagnostic because the old 0.64 cutoff applies to the mean. For 34 accepts, removing SNN and averaging the remaining four components of that same reference brought the score below 0.64. A different reference could still pass. This demonstrates compensation inside a reference and cannot prove any individual drawing malformed.

| Hypothesis | Evidence and design consequence |
|---|---|
| Data and negative quality | Strong synthetic results coexisted with substantial acceptance of intended errors. Train from real attempts and bound synthetic volume. Keep a separate stress set. |
| Label semantics | A different valid mark may spell a different character. Mask absent OCR and global labels. Counterfactual prompts retain their original valid reading. |
| Preprocessing | Vector fitting retains aspect, relative mark displacement and a thinner topology witness. The 171 capture failures show why eligibility must be counted. The 373 accepts survived eligibility. There is no evidence that smoothing or stronger recentering would cure these cases. |
| Learned embeddings | Unit-vector similarity can raise the average across the cutoff. Train on independent positive pairs and mine same-family and target-matched negatives. A strong embedding cannot override a mark or local veto. |
| Structural discrimination | The old profile penalizes capped deviations through a mean. An extreme localized error can be diluted. V8 checks modifier evidence, large residuals, structural and turning outliers and weak local regions separately. Uncertain observations receive no credit. |
| Reference coverage | The original bank uses a medoid and diversity selection. Four exemplars cannot establish coverage of all legitimate writers. Keep coherent matching and test refitting separately. |
| Calibration | OCR is a separate gate. It is absent from the equal-weight similarity sum. Original reporting temperature was about 0.25. Temperature did not change the raw gate. Raising the OCR floor alone leaves many high-confidence cases. |
| Application mismatch | The earlier app replay matched all 112 top classes and decisions, with a maximum logit difference of 0.000028611. That reduces suspicion of conversion drift for these paths. The exact learner devices, screenshots and captures were not replayed here. |
| Architecture | Retain the supported graph. Test auxiliary modifier prediction and focal loss separately. No demonstrated gain warranted changing early downsampling, adding spatial pooling or introducing a new mobile operator. |

## Paired validation experiment with frozen V7A weights

[The host diagnostic](../../ml/v8_colab/diagnostic.py) used the original unmodified neural checkpoint for every row below. After the first row, it used new training-only reference selection and profiles. Thresholds were fixed at their initial settings. This isolates verifier behavior before full V8 training. Eligible denominators are 590 intended positives and 285 intended negatives. Ten additional negative attempts failed capture and were excluded from this comparison. OCR matched all 590 positive prompts.

| Cumulative change | Positive accepts | Negative accepts | Positive acceptance | Negative rejection |
|---|---:|---:|---:|---:|
| Original V7A | 588 | 94 | 99.66% | 67.02% |
| Refit references and profiles | 588 | 94 | 99.66% | 67.02% |
| Add modifier gate | 588 | 51 | 99.66% | 82.11% |
| Add structure and curvature gates | 566 | 46 | 95.93% | 83.86% |
| Add local evidence and revised weights | 566 | 44 | 95.93% | 84.56% |

**The mark gate had the largest observed benefit.** The structure gate cost 22 positive accepts while preventing five additional negative accepts. This is a reason to calibrate the limits and inspect legitimate outliers. The final fixed setting missed the 95% rejection target by 10.44 percentage points. Of 59 classes, 38 missed at least one target. E/I accepted 5 of 10 intended positives. KA and SA each accepted 4 of 5 intended negatives. See [all class counts](v8/fixed_weight_classes.csv). Samples per class are too sparse to support 59 separate thresholds.

On 771 eligible validation cases whose OCR prediction matched the prompt, the maximum per-feature score over references produced these exploratory ROC areas for separating the two intended cohorts. The SNN alone had 0.980, the local centerline measure 0.930, distance similarity 0.928, mark SSIM and Chamfer each about 0.918, multiscale SSIM 0.893, foreground SSIM 0.886, body SSIM 0.870 and the lower-tail tile measure 0.758. A discriminative feature can still mask a localized fault in a mean. These single-feature diagnostics do not combine independent best references for grading.

Median incremental CPU time per pair on this host was 2.33 ms for foreground SSIM, 2.49 ms for the local map and tiles, 1.06 ms for body and mark regions together, 0.88 ms for a second scale, 0.77 ms for the two centerline measures together and 0.65 ms for distance similarity. The comparisons share intermediate values. Four references, alignment, skeletonization, model inference and app overhead must all be accounted for on a phone.

## How V8 learns

The observed identity, global structural label, target match and review status are separate. An adjudicated valid alternative retains its actual class and a positive validity label. A recognizable malformed example may keep its observed class. Verified unrelated drawings use No Class. Missing OCR labels, disputed identities and ambiguous examples cannot supply positive pairs. Incorrect intent alone supplies a discounted prompt miss without assigning an identity or a global negative.

The full training-partition screen found 1,034 usable intended errors. It assigned 464 weak structural negatives from multiple outlying features after screening for alternative readings. The other 570 remain prompt-only. Of the 373 prior passes, 124 received weak global-negative labels and 249 remained prompt-only. These are hypotheses derived from the training profiles and V7A predictions. They may reinforce the teacher's mistakes. The 249 prior passes are a priority for independent adjudication.

The core graph stays at FP32 NCHW [1,3,160,160] with 60 logits, a 64-element unit embedding and one raw validity logit. A training-only compatibility head compares embeddings against actual and counterfactual prompts. The optional modifier classifier is also removed at inference. Pair sampling uses distinct training groups, same-family contrasts and harder real negatives. Weak malformed samples have discounted loss weights. Synthetic defects require a changed graph and a conservative ambiguity screen. The audit and training paths never change an original file.

## Reproducible comparison

- Train B with real-negative supervision on the V7A graph. C adds mining. Compare balanced BCE with focal loss and test auxiliary modifier prediction separately. Use AdamW, weight decay, clipping, cosine scheduling, early stopping and best-checkpoint restoration.
- Use up to three grouped development folds with fresh training profiles. The original teacher is omitted in those folds. The fold score is an early-stopped neural-stage diagnostic. It does not estimate the final gated policy. The held-out test remains outside all model selection.
- Compare D, E and F on the same C outputs. D adds modifier checks. E adds extended structure and curve terms and vetoes. F adds local evidence and validation calibration. Compare the fully gated training variants using the worse of acceptance and rejection plus their mean. Require the final gates for every candidate. Temperature affects reported confidence only. The raw floor remains 0.80.
- Freeze the selected weights, reference identities, cutoffs and manifest fingerprint before any final test inference. Evaluate A and the selected V8 candidate on matched cases. Report separate cohort, adjudication, observed class, target, modifier and defect slices. The interval routine resamples groups and returns no interval with fewer than two. Unreviewed rejection estimates measure collection intent. Independent global-validity AUROC and precision-recall AUC are unavailable here.

## Engineering verification and release limits

- All 33 executable cells in the 23-section notebook compiled. A clean sequential CPU execution from the two original archives and companion completed in 170.8 seconds. The original smoke run completed zero CV folds. The current notebook defaults to full GPU training with manual file uploads and a local results download. The recorded smoke hash identifies the earlier test build. A separate engineering check exercised three group folds at two batches per fold, tested both optional training controls and reloaded their checkpoints with identical weights. No full-length fold or full A–F training series has been completed.
- All 59 classes have structural, curvature and modifier configuration and four references each. The package included 236 images, the best and final epoch state dictionaries for the chosen trial, ONNX, TFLite, a Python reference verifier, reports and checksums. The training-only auxiliary heads are in the private resume checkpoint.
- The smoke candidate trained for just two batches without ImageNet weights. It returned No Class for **all 118** real conversion probes. It is unusable as a recognizer. PyTorch, ONNX and TFLite agreed on the top class. Maximum TFLite absolute errors were 0.00000215 for logits, 0.000000477 for embeddings and 0.00000143 for validity. Runtime parity for this model alone cannot establish acceptance quality.
- Separate controlled fixtures exercised all ten outcomes, contradictory reference evidence and five rendered modifier conditions with and without vector paths. Injected high-confidence heads exercised downstream checks on one real positive per class. The reloaded implementation agreed on 57 accepts and two abstentions. Those heads were deliberately injected and cannot count as model predictions.
- The FP32 model was 44,951,388 bytes. Host TFLite inference on two CPU threads took 20.78 ms median and 22.87 ms p95. The external verifier took about 40 ms median on the known-class diagnostic. Phone timings and application-level V8 parity remain unmeasured. The ONNX exporter issued a deprecation warning for the explicit legacy path and the resulting graph passed the checker and runtime comparison.
- The most valuable next data are independently adjudicated intended errors, correctly formed alternative readings, true unrelated samples, difficult legitimate handwriting and additional negative sessions from verified unseen writers. Preserve the locked test. Scope any follow-up for E/I, KA and SA to data collection and review, without fitting individual exceptions.

Full training, review and on-device checks are required before a release recommendation. Use the [Colab run instructions](../../ml/v8_colab/README.md) and the complete [offline inference contract](../../ml/v8_colab/guide.md).
