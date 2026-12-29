# BAYA handwriting recognition · December 28, 2026

**Keep the current V6 selection. Do not release the wider pen, relaxed quiz rule, or a V7 model.** Neither rendering reliably recognizes the external handwriting. No independently reviewed valid or invalid cohort exists. The 95% valid acceptance and 5% invalid acceptance goals remain unverified. The application changes are local, tested changes to eligibility and feedback. No deployment, weight change, threshold change or modification to approved guide artwork was made.

[Executed analysis notebook](../../../ml/notebooks/BAYA_V6_Optimization.ipynb) · [Dataset and reviewer guide](dataset.md) · [Application contract](application.md) · [Word results](words.md) · [V7 preparation](training.md) · [Verification and reproduction](verification.md) · [Changed files and hashes](changes.json)

![External results broken down by gate and character family](gates.png)

## What the paired runs show

The [previous audit](../handwriting-audit/README.md) supplied the fixed order, prompts, controls and pre-change judgments. V6 uses the same 60-way ResNet18, validity head, 64-dimensional embedding, four training references per character and structural policy throughout this comparison. Both captures rasterize the original centerlines. The active capture fits the longest physical span to 123.4 pixels at a 7.2-pixel pen. The selectable trial changes only the internal width to 9 pixels, from 5.83% to 7.29% of path extent. It is the upper endpoint of a symmetric ±25% stress test. The displayed pen is unchanged.

The two profiles each processed **4,108 identical cases**. These comprise 1,770 provisional original prompts, 1,960 structural controls and 378 unrelated or scribble controls. We omitted the previous 1,458 synthetic variations and 177 ambiguous touch gaps from this comparison and ran a separate paired path experiment. Active core decisions reproduced every included baseline decision. These are recognition gates before app-specific eligibility, modifier checks and rewards.

| Collection and capture | Top 1 / 590 | Top 3 / 590 | Macro F1, 59 | Accepted / 590 | Gained / lost | Structural passes | No Class precision / recall |
|---|---:|---:|---:|---:|---:|---:|---:|
| Validation, active | 589 | 589 | .998 | 582 | — | 24/648 | 1.000 / .992 |
| Validation, trial | 588 | 589 | .997 | 585 | 4 / 1 | 33/648 | 1.000 / .595 |
| Regression, active | 590 | 590 | 1.000 | 586 | — | 27/655 | 1.000 / .960 |
| Regression, trial | 590 | 590 | 1.000 | 588 | 4 / 2 | 38/655 | 1.000 / .579 |
| External, active | 392 | 504 | .638 | 166 | — | 4/657 | .705 / .984 |
| External, trial | 377 | 498 | .604 | 181 | 20 / 5 | 7/657 | .646 / .579 |

No Class precision and recall use 590 originals plus 126 synthetic unknowns per collection. No unknown earned a pass under either final policy. Confusing an unsupported drawing with a known class can still be a classification error even if later rejected. Structural passes increased by 10 gained and 1 lost in validation, 13 gained and 2 lost in regression, and 4 gained and 1 lost externally. Structural controls use their intended prompt. Wrong-target predictions fail. They do not measure unrestricted admission as *any* symbol.

### Where the losses arise

* **Classification and confidence come first.** Of 424 external retries, 198 missed the prompted identity, 82 matched below 0.80, 10 more stopped at validity and 134 failed downstream. Even perfect downstream acceptance at the current OCR gate would reach only 310/590. On pangkaltas, 40/140 matched, 8 cleared confidence and validity, and none passed structure. The trial reduced matches to 30 and still accepted none.
* **The external gap spans families.** Active → trial passes were 20 → 22 of 30 vowels, 37 → 38 of 140 bases, 64 → 70 upper, 45 → 51 lower and 0 → 0 virama. Both captures left 30 classes at zero. Only `be_bi` and `na` reached 10/10 with active capture. Each other external class missed the 95% prompt proxy. Trial net losses occurred in external `ba` and `me_mi`, regression `ba` and `n`, and validation `te_ti`.
* **Unsupported confidence is consequential.** Active external predictions between .80 and .90 matched 15/37 prompts despite a mean score of .846. At .99 and higher 238/254 matched. Five-bin expected calibration error rose from .147 to .197 with the trial, versus .0006 on active regression. This is top-label reliability against prompts, never an estimate of learner correctness. No recalibration was fitted.
* **Session dependence matters.** Each external archive contributed 83/295 active passes, rising to 90 and 91. Identities remain unconfirmed. With only two sessions per collection, reporting counts by session is more informative than treating 590 correlated attempts as independent trials. Both external and regression data informed development. Neither can confirm a release.

[Overall metrics](overview.csv) · [Per-class counts, precision, recall, F1 and defect rates](classes.csv) · [All confusion matrices](confusion.csv) · [Family results](families.csv) · [Session counts](sessions.csv) · [Reasons](reasons.csv) · [Calibration](calibration.csv)

![External top-label counts, including unsupported controls](confusion.png)

## Capture parity and invariance

The paired archive experiment used the first original in file order for each class in each collection, matched by full stroke paths and class. It contains 177 anchors and 590 measurements. Re-rendering in the app, decoding the stored PNG, and where present decoding the 224-pixel normalized export or reconstructing with the recorded collector width all feed the same V6 transform. Its threshold is 30/255, minimum ink count 10 and square crop multiplier 1.34. It centers all ink and bilinearly samples 160 × 160 before channel normalization. We treated the stored normalized export as a second input raster and ran the V6 transform on it. The older external records omit width and normalized images. We did not guess either.

| Input, each out of 59 | Validation match / pass | Regression match / pass | External match / pass |
|---|---:|---:|---:|
| Stored PNG | 59 / 59 | 59 / 59 | 18 / 3 |
| Collector normalized | 59 / 59 | 59 / 59 | unavailable |
| Recorded width reconstruction | 59 / 59 | 59 / 59 | unavailable |
| App centerline | 59 / 57 | 59 / 59 | 41 / 19 |
| Thin 5.4 | 59 / 59 | 59 / 59 | 42 / 15 |
| Thick 9 | 59 / 59 | 59 / 59 | 43 / 20 |
| Doubled extent and width | 27 / 9 | 44 / 20 | 10 / 1 |

The first-per-class sample has limited style coverage. The small thick-pen OCR gain on this sample reversed on all 590 external prompts. The app already helps on these external pairs relative to stored PNGs. Different sampling and raster edges matter even with the same centerline ratio. Doubling the rendering dimensions before V6 cropping changed the median external normalized ink intensity by just 2.22 levels of 255 in mean absolute error, yet reduced passes to one. This experiment combines sampling, quantization and crop effects. It does not identify which operation caused the loss.

The separate path experiment contains 3,186 renders, 18 conditions per anchor. At 15%, 60% and 88% of short-side extent, the translated corner, portrait, landscape and tablet geometries, every matched control gave **byte-identical tensors** across all 177 anchors. The [Playwright viewport checks](viewports.json) also matched the combined 59-input digest at 390 × 844 and its reverse at DPR 3, and 768 × 1024 and its reverse at DPR 2. These are controlled transforms. They cannot estimate how handwriting changes when a learner has less room.

External passes fell from 19 to 16 for narrowing to 85% width and mild curvature, 17 for a 7.5° rotation or .12 shear, and 18 for 115% width, a gapless pen lift or partial retrace. Removing alternate samples while keeping endpoints gained and lost one. Thin and thick strokes each changed the component count on one anchor. Endpoint counts changed on 11 and 16 respectively. These checks stress the skeleton and small-mark handling. None of the edits creates reviewed positives. Do not promote mask dilation or synthetic variant labels into training.

[Capture measurements](capture.csv) include raw and normalized bounding boxes, aspect, ink coverage, 2 × area divided by grid perimeter at intensity above 127 as a width **proxy**, relative proxy width, pen settings, recorded source DPR, source points per unit normalized path length, ink and tensor MAE, embedding distance and shape scores. Continuous summaries are medians. Geometry change counts compare against the paired control. Similarities use the selected shape or highest-fusion prompted reference for early failures, only for measurement. [Family breakdown](capture_families.csv) · [Modifier geometry and source coverage](dataset.md)

![Controlled perturbations and confidence reliability](capture.png)

## Recognition ablation

Counts below use the same active tensors. OCR-only admission still requires a supported top prediction, the correct prompt when present and .80 raw probability. Validity uses .85. The SNN-only screen uses .90, foreground SSIM uses .60 after mapping from [−1,1] to [0,1], and equally weighted fusion uses .76. Fusion and spatial evidence must pass on the same template. The single-component and paired screens are diagnostic. The table shows admissions, so fewer structural passes are preferable.

| Rule after OCR | Regression originals | Regression controls | External originals | External controls |
|---|---:|---:|---:|---:|
| No extra gate | 590 | 228 | 310 | 81 |
| Validity | 589 | 175 | 300 | 65 |
| SNN | 589 | 106 | 229 | 27 |
| SSIM | 590 | 219 | 288 | 73 |
| SNN + SSIM | 589 | 126 | 215 | 26 |
| Validity + SNN | 589 | 106 | 228 | 27 |
| Validity + SSIM | 589 | 168 | 282 | 57 |
| Validity + fusion | 589 | 124 | 214 | 25 |
| Exported spatial | 589 | 118 | 184 | 19 |
| Topology before alignment | 586 | 27 | 161 | 4 |
| Active aligned topology | 586 | 27 | 166 | 4 |

* **Keep coherent structural checks.** Spatial alone gains 21 and loses 3 external prompts relative to active topology. Its regression structural passes rise from 27 to 118. Bounded alignment recovered five external prompts after topology with no newly admitted structural controls on active capture. On those five selected successes, median paired foreground SSIM increased .047 and extra-ink fraction fell .110. This conditional statistic cannot predict benefit on unseen writers. Trial alignment admitted one structural control in each primary collection.
* **Validity leaves recognizable defects.** The [V6 training notebook](../../../ml/notebooks/BAYA_V6_Final_ResNet18_Validity_SNN_SSIM.ipynb) weights provisional positive supervision and selected synthetic proxies at .5, with other unsupervised edits masked. A total of 270/655 regression structural controls cleared the validity head alone. The final rate was 27/655, or 27/297 given matching OCR. Validation was 24/648 and 24/271, external 4/657 and 4/126. Low external false admission partly reflects earlier classification failure.
* **Inspect failures by subtype.** Above the 5% control proxy on regression were bridges 12/59, breaks 6/59, duplicates 3/19, flattening 4/59 and wrong marks 1/19. Validation had the same categories at 10/59, 7/59, 1/17, 3/59 and 2/17. The active external subtypes each stayed below 5%. Per-class defect denominators vary, so one example can dominate a rate.
* **Reference diversity warrants review.** Spatial admission with one, two and four existing references reached 109, 158 and 184 external prompts, while admitting 9, 13 and 19 controls. Prefix order is a confound. All 236 references matched training imagery. No evaluation sample was inserted. Compare reviewed, train-only alternatives at fixed bank size before increasing cost.
* **Embeddings track style.** Median same-prompt L2 across archives rose from .054 on regression to .222 externally. External same-base, different-modifier pairs had median 1.151. Nearest same-prompt distances for bridges, duplicated marks and wrong marks were .237, .203 and .791. Nearest confused-class distance was .457. Nearest-neighbor and all-pair distributions use different sampling. These proxies cannot establish reviewed identity or structural validity.

[All ablations with gains and losses](ablation.csv) · [Structural subtypes](subtypes.csv) · [Paired reference alignment](alignment.csv) · [Embedding distances](distances.csv)

## App and word decisions

Practice, quizzes and word inputs now check the path span against **10% of the shorter side before enlargement**, plus the existing minimum points and travel tests. On 400 × 200, the old practice cutoff was 40 pixels while the quiz cutoff was 20. Both now admit a usable 30-pixel path. The 10% boundary is a shared eligibility rule, with controlled invariance evidence starting at 15%. Its suitability for beginners still needs testing. A small unit next to a larger character stays unresolved. Repeated endpoint samples cannot turn a T into a crossing. Practice also detects separated body-level ink even with an extra detached dot. Rejections use localized retry feedback without revealing an assessment answer or granting progress.

[Playwright](paths.json) exercised 1,770 originals plus all 55 previously admitted structural controls. Active practice/quiz original counts remained 582/570, 586/581 and 166/166 in validation, regression and external. Corresponding admitted control counts remained 21/19, 23/23 and 4/4. These fixes address reproduced boundary cases. They do not improve measured external accuracy. Opt-in `detached-cross-v1` recovered all 12 + 5 disputed originals **and one blocked validation defect**. With no expert confirmation it stays off.

On the [same 17 composed lesson words](lessons.json) as the prior audit, the updated active app reproduced 15/8 guided/continuous credits on validation, 10/10 on regression and 0/0 on external, each out of 17. Trial reached 17/10 on validation only. In the [all-class sequence study](words.md), both captures grouped 20/20 nominal external sequences correctly but awarded zero credit. Active CER was 40/59 in both modes and WER 100%. The trial reduced CER to 39/59. All missing, extra and out-of-bounds controls received zero credit. These are composed inputs. Independent continuous word accuracy remains unknown.

## Release gate

There are **zero adjudicated originals** and no reserved verified test writers. Six exact training duplicates in a third external session triggered quarantine of that session and its six training counterparts. The [blinded local workflow](dataset.md) preserves the originals and requires real expert votes plus writer verification. The [executed V7 notebook](../../../ml/notebooks/BAYA_V7_reviewed.ipynb) stopped at the data gate. A synthetic CPU test exercised training, checkpoint reload and ONNX comparison. No handwriting fit, mobile conversion, V7 accuracy estimate or independent evaluation occurred.

Use new confirmed writers, balance guided and independent writing across devices, and include natural defects and continuous words. Freeze all derivatives by writer before augmentation. Compare reviewed ResNet18 variants and train-only references on validation, retain the raw floor and measure review agreement. Lock one candidate before the untouched test. Report writer-clustered paired uncertainty, class and subtype exceptions, device performance and memory. Require evidence for both 95% and 5% goals before recommending release.

Methods credit goes to Kassis et al., [Scientific Agent Skills](https://doi.org/10.48550/arXiv.2609.00065). All recognition measurements come from local BAYA artifacts.
