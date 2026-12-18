# BAYA V5 local structure experiment

18 December 2026 · [Profile comparison](../verification/word-recognition/v5-local-20261218.json) · [Browser tests](../verification/word-recognition/v5-local-tests-20261218.json) · [Samsung replay](../verification/word-recognition/v5-local-phone-20261218.json) · [D and rollback](BAYA_V5_VALIDATION.md)

**Opt-in only.** E (`ocr_snn_ssim_local`) uses the same V5 ResNet18, No Class, 0.80 raw OCR floor, 0.74 fusion minimum, templates and embeddings as D. D remains selected for development. Production stays on V4. A, B and D are unchanged. No retraining, lexicon, segmentation, word scoring or progression changes.

## Device investigation

The Samsung SM-S911B connected at 21:15 initially loaded an older BAYA entry on port 5074. After refreshing, Chrome reported D (`v5-hybrid-478a507a96c44a36`) on 5074 and E (`v5-hybrid-c70c19bbb2a96594`) on 5075. The device used in the earlier USB session was different. No matching 16:45 attempts were found in the available BAYA databases. The profile used in the screenshots and original strokes remain unverified.

The [five triaged regressions](../../scripts/testing/handwriting/fixtures/v5-vowel-reports.json) are manual centerline reconstructions at assumed 408 × 220 logical canvas size. Each was replayed in both loaded mobile bundles through the app's actual canvas preprocessing, TFLite inference, reference comparison and mastery decision without submitting results or changing progress. Screen percentages are the reported OCR. Other metrics are D replay measurements. Reference numbers are zero-based. D accepted all five. The OCR difference on the extended wave illustrates why original vectors matter.

| Case | Screen | Replay OCR | Ref | SNN | Foreground SSIM | Fusion | Extra / missing ink | E |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Taller A | 99.4% | .9953 | 1 | .925 | .163 | .753 | .129 / .272 | Accept |
| E/I extended wave | 99.6% | .9728 | 1 | .906 | .247 | .765 | .143 / .241 | Retry, shallow band |
| E/I changed upper curve | 95.2% | .9482 | 0 | .879 | .241 | .750 | .227 / .299 | Retry, shallow band |
| O/U gap | 99.9% | .99985 | 1 | .921 | .213 | .764 | .335 / .246 | Retry, broken connection |
| O/U step | 99.8% | .9979 | 1 | .912 | .177 | .750 | .386 / .261 | Retry, extra ink |

D chooses the highest passing fusion across four references. It averages SNN with SSIM mapped to [0, 1]. Even .177 foreground SSIM contributes .589 before weighting. A strong embedding can outweigh a local defect. None of these cases had unanimous evidence of repeated missing forks, extra branches or unmatched separate marks.

- **A** retains the connected sweep and both bars. Extending the right arm alone gives no reason to fail.
- **E/I** retains two regions in both cases. The existing check counts vertical reversals as small as two pixels. Tiny oscillations can pass even when the wave is shallow. The extended wave loses 12.3, 14.2, 4.8 and 13.3 pixels of normalized depth across templates. One reference is itself shallow. The altered drawing loses 14.1, 9.4, 12.1 and 8.6 pixels. The selected alignment leaves 685 missing pixels in the middle third. The measurement flags the drawing without reliably isolating which curve is at fault.
- **O/U gap** has two sizeable parts with 22 clear rows between them. Both overlap expected ink. The missing-branch test requires one connected body and an existing junction. All four references have one body at that location.
- **O/U step** remains connected, with two ends and no junction. The middle third contains 468 extra pixels. Even the most permissive alignment exceeds B's extra fraction limit. Whether this style is acceptable still needs curriculum review.

## What E checks

The shared `recognizeWriting` / `recognizePrepared` path calls `validateShape` for tracing, independent drawing, quizzes and word segments. The local checks apply to all 63 labels, including modified forms.

1. Group nearby learner ink using the existing 7 px tolerance disks. Use original pixels for measurements. Two substantial fragments must overlap the same aligned reference body on every template to flag a break. Ignore pieces spanning at most four radii and overlaps below the minimum ink count. This permits small pen lifts and separate marks. A small break in an E/I band may also rejoin for its existing two-region test.
2. Compare transverse depth at matched length for elongated reference regions (at least 2:1 with depth over two radii). Require a deficit against every template and a loss over 7 px on at least three of four. This detects severe compression. Some other changes of curvature remain undetected.
3. Reuse B's exported extra (.26254) and missing (.34262) ink fractions. Each type must exceed its limit on all references. Preserve D's branch and modifier checks. No fixed stroke order, stroke count, global component count or guide position is required.

During development a 3.5 px depth test rejected original drawings. Requiring all four to exceed 7 px missed the extended wave. Three votes alone lost an HE/HI example. Requiring a positive deficit on every reference protected that example. Adding span limits lost two positive controls. The comparison includes this development sweep and per-template measurements.

## Frozen evaluation

Development used TRAIN sessions 05 and 13 for general edits and 09 and 07 for bands. After freezing the rules, evaluation used 03 for all 63 classes and 06 for E/I and the HA family. These are separate sessions within training data. The labels are stress proxies, without independent handwriting review. They cannot establish field accuracy or writer independence. V4, D and E ran directly in the browser. A and B were recomputed from the same V5 per-template scores and OCR floor.

| Profile | False accepts on 332 edits | False rejects on 214 positive controls |
|---|---:|---:|
| V4 | 177 (53.3%) | 8 (3.7%) |
| A | 189 (56.9%) | 5 (2.3%) |
| B | 201 (60.5%) | 4 (1.9%) |
| D | 165 (49.7%) | 11 (5.1%) |
| E | 113 (34.0%) | 11 (5.1%) |

D → E accepted cuts fell from 51 to 25 of 63, truncated bodies from 28 to 24 of 63, flattened strokes from 37 to 35 of 47 and compressed bands from 31 to 11 of 66. Both accepted 18 of 63 crossings and 0 of 30 displaced marks. Edits may overlap existing ink or leave a readable form. Both accepted 61/63 originals and 61/63 scaled, rotated and reversed controls. E recovered one small-gap case (59 vs 58 of 63), but lost one original E/I (22 vs 23 of 25 band originals). The lost original had .937 fusion and zero unmatched ink against template 2. Its normalized depth deficit was only 1.61 px there. A waiver for zero residuals would also admit two compressed controls. Keep E experimental pending independent review.

All 252 reference forms passed E. Three scribble controls returned No Class. Both phone profiles passed 12/12 historical originals and accepted 1/16 controlled edits, a missing bar. Browser word replay with E gave 13/17 correct guided and 15/17 correct whole-canvas attempts. The rest were uncertain. No invalid word control earned credit (0/16). Both offline checks passed.

On the Samsung, E accepted 61/63 recorded controls from session 03, with retries for B and RA. Median warm replay was 315 ms. All 63 decisions and the 33 shared replays per profile matched the desktop. These tests exercise recognition inside the phone browser. They do not measure live touch capture.

## V6 data

Keep the reports as regression evidence with review status, target, original strokes, logical canvas geometry and profile when available. Keep reconstructions out of training. Assign **valid variant**, **recognizable but structurally invalid** with region and reason, or **genuine No Class** for unrelated input. Keep disagreements pending. The stepped O/U and shallow E/I styles especially need reviewers familiar with BAYA's taught forms.

The V5 notebook (BAYA_V5_NoClass_SNN_SSIM.ipynb, pair generation and loss) uses classification plus 0.5 × contrastive loss with margin 1. Its 0.5 structural-pair probability applies to eligible negative pairs. Synthetic perturbations can receive the ignored classification target −100. That provides some structural supervision, but high similarity on the reconstructions and persistent accepts on controlled edits show it cannot certify handwriting validity.

For V6, pair reviewed malformed attempts with valid same-target examples including shallow curves, short joins, close modifiers and touch gaps. Split by writer and session before pairing. Keep related edits on one side of each split. Report false accepts by defect, false rejects by valid style and No Class separately. If real hard negatives still overlap acceptable forms, evaluate a separate supervised validity head that retains character identity. Wait for the reviewed dataset.

## Reproduction

From the repository root this PowerShell example runs the five approximations and historical controls, then restores D. Use a fresh report path for each run.

~~~powershell
node apps/mobile/scripts/select-model.mjs v5-hybrid ocr_snn_ssim_local
try {
  $env:BAYA_PHONE_STROKES = 'scripts/testing/handwriting/fixtures/v5-vowel-reports.json'
  $env:BAYA_VALIDATION_REPORT = Join-Path $env:TEMP ("baya-local-" + [guid]::NewGuid() + ".json")
  node scripts/testing/verify-v4.mjs
} finally {
  Remove-Item Env:BAYA_PHONE_STROKES, Env:BAYA_VALIDATION_REPORT -ErrorAction SilentlyContinue
  node apps/mobile/scripts/select-model.mjs v5-hybrid ocr_snn_ssim_structure
}
~~~

For a device recording supply normalized strokes, non-identifying sample name, source, target, geometry and recorded probability. Check bundle, profile and replay probability before linking to a screenshot.

Use the paired TRAIN manifest and dataset described in [D validation](BAYA_V5_VALIDATION.md). Generate inputs with **python scripts/testing/handwriting/validation-inputs.py** and UTF-8 output. Set BAYA_STRESS_INPUTS to the first-attempt file and BAYA_CURVE_INPUTS to the all-attempt file. Supply the screenshot fixture only for development runs.

| Group | First attempts | All attempts with BAYA_ALL_ATTEMPTS=1 |
|---|---|---|
| Development | BAYA_TRAIN_SESSIONS=session_05,session_13 | BAYA_TRAIN_SESSIONS=session_09,session_07 |
| Frozen evaluation | BAYA_EVAL_SESSION=session_03 | BAYA_EVAL_SESSION=session_06 |

Run each group under v4, v5-hybrid ocr_snn_ssim_structure and v5-hybrid ocr_snn_ssim_local. Compare with **python scripts/testing/handwriting/compare-local.py v4.json d.json local.json eval-v4.json eval-d.json eval-local.json**. For V4 rollback use **node apps/mobile/scripts/select-model.mjs v4**, verify with **node apps/mobile/scripts/select-model.mjs --check**, then rebuild the offline package. Changing the selector alone leaves existing static previews untouched.
