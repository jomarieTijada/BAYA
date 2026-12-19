# BAYA V5 Profile F — Generalized structural validation

**Experimental only.** Keep D as the development default and V4 for production and rollback. F reduced acceptance of edited challenges from 151 to 102 while recovering 11 original attempts relative to E. The 95% valid / 5% invalid release targets remain unverified. The archive has no expert validity labels and the edited challenge acceptance rate is still 16.16%.

[All character, defect, reference, calibration and replay results](../verification/word-recognition/v5-generalized-20261218.json) · [Browser, timing and offline checks](../verification/word-recognition/v5-generalized-checks-20261218.json) · [Reproduce the study](../../scripts/testing/handwriting/general/README.md) · [V6 annotation schema](baya-v6-annotation.schema.json)

## Why recognition can be misleading

The ResNet18 classifier estimates character identity. A drawing with an added lobe can still be the most plausible BA. V5 has 63 labels plus No Class. A No Class prediction, a raw probability below 0.80 or a wrong target cannot earn credit. The displayed percentage on a successful practice attempt describes OCR confidence only.

The capture excludes the guide. A pen scaled to the drawing renders foreground on white. The shared preprocessing crops ink above 30, pads the extent by a factor of 1.34, resizes to 160 × 160 and normalizes for inference. This makes size and position fairly stable but a stray stroke can also change the crop. A 64-dimensional unit embedding contributes half the fusion score through 1 minus half the Euclidean distance. Foreground SSIM mapped to [0,1] contributes the other half. Alignment considers small translations, with a 7-pixel ink tolerance for spatial residuals.

For accepted E examples, median SNN / SSIM / fusion were .953 / .313 / .804 on positive probes and .929 / .281 / .784 on edited challenges. Their middle 80% fusion ranges overlapped at .775–.815. Even the median extra and missing ink fractions on accepted challenges were only .077 and .068. A short missing curve can leave most pixels aligned. A smooth lobe need not add an endpoint, a fork or a component. The older branch checks can miss it, especially where rejection requires agreement across all four templates. Raising the global score would also exclude valid-looking variations.

Of 47 original E retries, 9 were classified No Class, 18 fell below the floor, 4 had a different high-confidence identity, 14 missed fusion and 2 failed structural checks. This is an ordered breakdown. Improving structure alone cannot fix identification errors.

## Shared decision path

- A requires fusion ≥ .74. B uses the exported .72 spatial policy with maximum extra/missing fractions .26254/.34262 and spans .54361/.45676. D adds structural checks to A. E adds small-gap grouping, region depth, continuity and ink coverage checks to D.
- F uses B's existing spatial policy with E's structural vetoes, including its existing vowel check. It uses the same new geometric limits for every label. No weights, template files, historical policies or prior profile settings changed.
- [generalizedStructure.ts](../../apps/mobile/ml/generalizedStructure.ts) reuses Zhang–Suen thinning and the aligned template coordinates. It measures learner-to-template distance for extra ink and the reverse for missing ink, using mean nearest-skeleton distance and the worst moving 29 × 29 neighborhood centered on ink. A minimum denominator of seven reduces the influence of isolated pixels. Endpoint, clustered junction and enclosed-hole differences allow variation. Holes smaller than 49 pixels are ignored. No exact stroke order, count, direction or component match is required.
- [referenceBank.ts](../../apps/mobile/ml/referenceBank.ts) checks all four references. One aligned reference must pass fusion, spatial, branch, component, connection and all new limits together. The highest-fusion complete pass wins. Existing bank-wide vetoes still apply. Diagnostics retain the selected pair's scores and failure names. [Frozen limits](../../apps/mobile/ml/generalizedLimits.json) are in crop pixels or absolute count differences.
- The shared recognition service handles tracing, independent writing, quizzes, modified characters and recaptured word segments. Guided boxes, whole-canvas and free writing all require reliable individual observations. Dictionary matches cannot repair failing units. Scored word quizzes and progression stay disabled.
- A failed shape can no longer show a stale positive message. Incorrect identities get a prompt to write the requested character. Malformed input gets shape guidance, and low confidence or No Class gets a clarity prompt. Hidden quizzes omit identities and percentages even on success. Stars use the final award check. Practice can require another successful repetition after one star.

## Evidence and calibration

The inputs came from the archive matching the V5 run configuration SHA-256. Each split contains ten recorded attempts per class. Sessions 04 and 12 were used for validation, 01 and 08 for the historical test. Original path hashes were checked across splits and derived edits stayed with their source. Writer identifiers were missing or shared. This is a session split with a previously used test set. There is no trustworthy writer-disjoint, separately labeled tracing versus independent character test here.

Each split contained 630 originals plus one pose/scale, gentle bend, thinner pen, bolder pen, reversed path order/direction and small pen gap per class. Test included 631 challenge edits, 126 synthetic unknowns and 245 separate ambiguous or diagnostic cases, for 2,010 rows. Edited challenges may leave a valid style or produce a different character. They are a sensitivity test, never automatic No Class or validity labels. Retraces, mark substitutions, shifted marks, nominal paired marks, omissions of paired marks and ambiguous vowel bands were kept out of the headline rates. The four screenshot reconstructions were excluded from calibration and all rates.

Calibration used only the 2,007 validation rows. For each feature, the grid used the .90, .95, .97, .98, .99, .995 and 1.0 empirical quantiles of the best eligible reference on positive controls. Each trial then required joint passage against one reference. Eligibility required at least 95% acceptance on originals and on all positives, no more than one percentage point aggregate loss on positives versus E, and at most one net original loss in any class. We minimized accepted challenges among improvements. Adding constraints to E could not reach 95% on originals since E already accepted only 596/630.

On validation, the portable combined configuration selected the maximum observed feature quantiles. It accepted 600/630 originals, 974/1,008 positives and 102/628 challenges compared with E's 596, 968 and 157. These extreme quantiles may be sensitive to atypical samples. Limits were frozen before scoring the holdout and screenshot probes.

## Historical test

FRR is the fraction of positive probes retried. The FAR proxy is the fraction of challenge edits accepted as the prompted character. True false acceptance and rejection rates require independent review.

| Profile | OCR top 1 /630 | Originals /630 | Positive /1,008 | FRR proxy | Challenges /631 | FAR proxy |
|---|---:|---:|---:|---:|---:|---:|
| V4 | 624 (99.05%) | 620 | 992 | 1.59% | 202 | 32.01% |
| A | 613 (97.30%) | 585 | 956 | 5.16% | 218 | 34.55% |
| B | 613 | 596 | 966 | 4.17% | 238 | 37.72% |
| D | 613 | 583 | 953 | 5.46% | 190 | 30.11% |
| E | 613 | 583 | 953 | 5.46% | 151 | 23.93% |
| F | 613 | 594 | 960 | 4.76% | 102 | 16.16% |

F accepted **94.29% of originals** and **95.24% with transformations included**. V4 retained more originals. Across 39,060 alternative prompts every profile would award 3 incorrect matches under the top-1 gate. Each V5 configuration classified all 63 scribbles and 63 unrelated controls as No Class. V4 lacks that output. None accepted those probes in free mode. Without a specified target F accepted 111 challenges as some known label, versus 162 for E.

| Edit | Count | E accepted | F accepted |
|---|---:|---:|---:|
| Added connection | 63 | 58 | 49 |
| Major break | 63 | 27 | 22 |
| Additional loop | 63 | 24 | 7 |
| Truncated stroke | 63 | 16 | 3 |
| Flattened curve | 63 | 9 | 10 |
| Crossing | 63 | 11 | 8 |
| Bend | 63 | 3 | 3 |
| Detached extra | 63 | 0 | 0 |
| Omitted body | 60 | 1 | 0 |
| Duplicated mark on recorded form | 22 | 1 | 0 |
| Duplicate on paired base | 45 | 1 | 0 |

Some bridges overlap existing ink. F accepted all 63 small-gap controls and 60/63 retraces. For all 45 modified labels, paired bases with shifted or omitted marks earned no target credit. Only 19/45 synthetic nominal marks passed F versus 15/45 on E and 25/45 on V4. Mark synthesis and placement need review before treating these as valid examples. Neither profile passed any of the 22 isolated substitutions or 22 misplaced marks.

**Class risks.** S with virama reached just 4/10 originals, NA and NO/NU 6/10, N with virama and WA 7/10. BO/BU accepted 4/11 edited challenges. F lost no original accepted by E but lost five other positives (bold GO/GU, thin KA, gentle LA, pose SE/SI and thin WO/WU). HE/HI, HO/HU, P and Y each rose from one to two accepted challenges. Compared with B, GO/GU and LA lost original acceptance. See `test.profiles.<profile>.byClass` and `byVariant` for all denominators.

### Feature comparison

These offline ablations share B plus E's structural checks and coherent reference selection. Each row used its own validation setting. Python uses distance transforms, skeletonized profiles, gap closing and contour approximations. The portable row uses the actual app implementation.

| Additional features | Originals | Positives | Challenges |
|---|---:|---:|---:|
| None | 594 | 961 | 162 |
| Bidirectional Chamfer | 594 | 961 | 141 |
| Endpoints, junctions, regions, holes | 593 | 958 | 120 |
| Moving neighborhood | 594 | 961 | 138 |
| Simplified contour bends and length | 593 | 960 | 161 |
| Unsupported path length and retracing | 592 | 957 | 138 |
| Distance and neighborhood | 594 | 961 | 134 |
| Topology and contour | 592 | 958 | 134 |
| All image features | 592 | 958 | 108 |
| Images and trajectory | 590 | 954 | 91 |
| Portable F | 594 | 960 | 102 |

The full offline method reduced challenges further at the expense of more retries. It depends on source trajectories and Python image operations unavailable for every recapture path. F uses only common image evidence. Contour complexity alone had little benefit. More aggressive trajectory checks could penalize legitimate retracing.

The bank has four forms per class. All 252 pass F, a consistency check with self-matches. In 54/63 classes the four templates differed in at least one measured topology count. Mean pairwise skeleton distances varied substantially, including LA 7.13, O/U 6.19, GA 5.88, YE/YI 5.65 and KA 5.50 px. Neither topology counts nor self-matches establish adequate coverage of new writers. Prioritize reviewed variants for weak classes before expanding the bank.

## Regression and device evidence

These approximate centerlines were reconstructed from screenshots. Original device paths, capture timing and active profile for those attempts were unavailable. All earlier profiles passed all four reconstructions. The F scores shown are for the winning reference or the highest-fusion failed pair.

| Probe | OCR | Reference | SNN / SSIM / fusion | F outcome |
|---|---:|---:|---|---|
| Angular DA/RA | 99.82% | 0 | .912 / .344 / .792 | Pass. Small local displacement and one endpoint difference |
| Uneven A bars | 99.999% | 0 | .974 / .267 / .804 | Pass. Both bars remain and no topology delta |
| Extra BA lobes | 99.19% | 0 | .885 / .287 / .764 | Retry. Missing local support 25.97 px exceeds 23.59 despite unchanged topology |
| Tall A sweep | 99.50% | 1 | .929 / .205 / .766 | Retry. Local missing 25.05 px and branch flag. Possible false rejection |

The first two may be legitimate styles. No screenshot-specific rule was added. The separate stroke regression suite accepted 12/12 originals and 1/16 edited probes (missing bar). V4, E and F used browser capture, TFLite, validation and award functions. A, B and D were reconstructed from shared V5 outputs and reference scores. F matched offline decisions on all 2,010 test and 4 reconstructed attempts, including free acceptance.

Desktop Chromium WebGPU measured 130.72 ms median and 223.62 ms p95 for the 630 F originals including capture, inference and validation. Separate Node geometry timings had a median of 10.48 ms on eligible test rows. These timings are workload dependent. **Physical inference latency remains unmeasured.** The USB-connected Android phone fetched the exported index, entry script and V5 weights with matching SHA-256 hashes. Browser launch was blocked by automatic approval review. No live phone handwriting was verified.

On 17 word probes F credited 14 guided and 16 whole-canvas words. The rest were uncertain. All 17 raster-only diagnostic inputs were uncertain. Of 16 negative controls, 9 needed practice and 7 were uncertain. Both guided and freehand offline checks succeeded after verifying 519 assets. These small suites do not establish general word accuracy.

## V6 data and training

The [existing training audit](BAYA_V5_LOCAL.md) describes classification plus 0.5 × contrastive loss with margin 1. Half of eligible negative pairs can use synthetic structural perturbations with ignored identity loss. This encourages separation without directly supervising whether a recognizable example is correct. The residual bridges and deformations justify collecting reviewed same-identity hard negatives. Compare a validity head against hard-negative pairing on a new writer-disjoint set after review. No model was retrained.

Store one [annotation](baya-v6-annotation.schema.json) per attempt with pseudonymous writer/session IDs and a source group shared by all derivatives. Use original canvas coordinates relative to the top left, dimensions in the same units, elapsed milliseconds and optional normalized pressure. Check bounds, finite values and monotonic time on ingestion. Keep prompted identity separate from observed identity. A well-formed wrong answer can be valid as a different character. A recognizable malformed form keeps its identity and defect labels. Reserve No Class for genuinely unrelated input. Quarantine unresolved, disputed, reconstructed and synthetic cases. Only reviewed originals can enter training, validation or test partitions. Split by writer before pairing, keep all related sessions together and adjudicate disagreements against a versioned instructional rubric. Report results by class, modifier, prompt mode and defect with writer-level uncertainty.

## Selection and rollback

From the repository root choose one command and then run the verification command. Rebuild the web export and refresh the installed offline package after switching. A running static preview retains its own exported configuration.

```powershell
node apps/mobile/scripts/select-model.mjs v5-hybrid ocr_snn_ssim_generalized
node apps/mobile/scripts/select-model.mjs v5-hybrid ocr_snn_ssim_local
node apps/mobile/scripts/select-model.mjs v5-hybrid ocr_snn_ssim_structure
node apps/mobile/scripts/select-model.mjs v5-hybrid ocr_snn_ssim_spatial
node apps/mobile/scripts/select-model.mjs v5-hybrid ocr_snn_ssim
node apps/mobile/scripts/select-model.mjs v4
```

```powershell
node apps/mobile/scripts/select-model.mjs --check
```

The order above is F, E, D, B, A and V4. Verified cache keys were `v4-a227ad6ae589926f`, `v5-hybrid-c70c19bbb2a96594` (E), `v5-hybrid-df6c06e28b25142b` (F) and `v5-hybrid-478a507a96c44a36` (restored D).
