# BAYA handwriting recognition

This branch selects [V8 F-review-1](../../../docs/implementation/BAYA_V8_INTEGRATION.md#fresh-checkout). Restore the private inputs before the first build. From the repository root, `npm run build` verifies the selection and exports to `apps/mobile/dist`. Run `npm run preview:v8 --workspace=apps/mobile` for a separate local preview. Use [V7A Standard](../../../docs/implementation/BAYA_V7A_ROLLBACK.md) for rollback.

Netlify builds use the same selection as local exports. [V6 Final](../../../docs/word-recognition/BAYA_V6.md) with the [topology profile](../../../docs/word-recognition/BAYA_V6_TOPOLOGY.md) remains available by explicit selection. Its three heads produce 60 class logits, a unit embedding of length 64 and a handwriting validity logit. Only the 59 known classes are teachable. Both handwriting and segmented words use the final validation decision.

From the repository root, verify the manifest and model files with `node apps/mobile/scripts/select-model.mjs --check`. To restore the thesis selection after testing a fallback, run `node apps/mobile/scripts/select-model.mjs v6-final ocr_validity_snn_ssim_spatial_topology`. Selecting V6 without a profile picks the original exported spatial policy. Restart the app or rebuild the web export after a selection change.

The supplied V6 release metadata still marks this research model unapproved for production. The historical topology results predate the retry in `handwritingAlignment.ts`. The [separate alignment replay](../../../docs/word-recognition/BAYA_V6_TOPOLOGY.md#natural-handwriting-in-the-preview) covers a subset of previous rejections. New-learner accuracy remains unverified.

V5 hybrid is available with the experimental `ocr_snn_ssim_structure` application profile. See [validation results, phone testing and rollback](../../../docs/word-recognition/BAYA_V5_VALIDATION.md). The [experimental local checks and replay results](../../../docs/word-recognition/BAYA_V5_LOCAL.md) are opt-in.

[Profile F, all-class evaluation and rollback](../../../docs/word-recognition/BAYA_V5_GENERALIZED.md) covers the opt-in generalized structural experiment.

## V4 fallback

The browser and installed PWA use the ResNet18 Siamese TFLite export in `public/assets/models/baybayin`. Its 63 ordered class labels, preprocessing parameters, four templates per class, reference embeddings, and selected similarity policy travel together. The build verifies their hashes before generating the offline package. Earlier spatial models and their experimental decoder are outside the deployed application.

## V4 drawing and feedback

`writingRecognition.ts` captures learner strokes independently of the tracing guide. `bayaPreprocessing.ts` composites transparency onto white, centers the bounding box of all foreground ink, and uses the notebook's padded bilinear transform to produce a 160 × 160 grayscale ink image and an ImageNet-normalized RGB tensor.

`bayaModel.web.ts` runs one shared LiteRT model and identifies its outputs by name and dimensions. Softmax of the 63 logits gives the displayed recognition confidence. The 64-dimensional unit embedding feeds the Siamese comparison. Native Expo builds report that recognition requires the web runtime.

`referenceBank.ts` and `handwritingShape.ts` compare the drawing with the requested character's templates. For each template, the notebook's bounded translation aligns the ink. The comparison measures Siamese distance, foreground Gaussian SSIM, and unmatched ink in both directions. Each residual is measured by its fraction of the ink and the largest eight-connected component's extent.

A correct submission requires the requested top-ranked character and one template that meets the fusion threshold and all four spatial limits together. The app also checks for added branches, separate marks and missing repeated branches. A local defect triggers a retry only when every template corroborates that type of defect. Guided and independent writing, handwritten assessments, and individual word segments share this comparison. Word exercises also check token order against the curriculum. An unavailable model, damaged reference, or blank input yields a retry. Existing valid attempts retain their earned progress.

## V4 verification only

Run `npm run export:web --workspace=apps/mobile` followed by `node scripts/testing/verify-v4.mjs` from the repository root. Set `BAYA_VERIFY_OFFLINE=1` to prepare the generated service worker, disconnect the origin and run inference with a freshly loaded model. Set `BAYA_ANDROID_SERIAL` to run the harness on a connected Android phone.

The browser harness compares normalized ink hashes, top predictions, confidence, per-reference metrics and decisions against Python notebook results in `scripts/testing/handwriting/fixtures`. The phone fixtures include isolated learner ink reconstructed from screenshots and the raster recovered from a saved mobile A. The six historical handwriting samples use the supplied dataset's provisional labels. The 63 clean reference checks exercise integration across all classes.

The supplied conversion passed on 102 samples. The release metadata identifies reused historical test data, zero independently reviewed positives, synthetic structural negatives, and no new-learner test or word benchmark. Its historical regression accepted 0.81% of negative examples overall and 5.40% in the worst subtype. The release remains a research candidate.
## Reported mobile A

The invalid attempt on the phone had a stored top-class probability of 0.998052835 for A. Replaying its saved strokes through the app's capture function with its 408 × 220 logical canvas reproduces that probability. The `mobile-a-clean.png` fixture contains the resulting 256 × 256 learner-only raster. The screenshot alone gives a different probability and is unsuitable for diagnosing this attempt.

| A reference | SNN | Foreground SSIM | Fusion | Extra fraction | Missing fraction | Extra extent | Missing extent |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 00 | .4952 | .2722 | .5657 | .0085 | .0600 | .0972 | .1326 |
| 01 | .4963 | .1959 | .5471 | .0273 | .1323 | .0952 | .2670 |
| 02 | .4933 | .2256 | .5530 | .0308 | .1659 | .1986 | .3752 |
| 03 | .4958 | .2349 | .5566 | .0438 | .0658 | .0901 | .1214 |
| Selected policy | — | — | ≥ .7400 | ≤ .2940 | ≤ .3878 | ≤ .5753 | ≤ .5119 |

Only fusion failed. SNN and SSIM contribute equally after SSIM is mapped to [0, 1]. The four A reference embeddings score .9886–.9936 against one another. This attempt scores .4933–.4963 against those same references. The spatial tolerance of seven pixels and alignment limit of six pixels admitted the drawing under all four spatial checks. The app uses the exported selected policy; the stricter OCR-and-spatial baseline appears only in the research comparison.

On the notebook's 630 validation positives with provisional labels, replay accepted 627. For each of the remaining three, fusion was the only condition that failed on the highest-fusion reference. On historical regression, the selected and fusion-only policies respectively accepted 99.05% and 98.89% of positives, 0.81% and 0.64% of negatives, and 1.49% and 1.17% of structural negatives whose OCR matched. Both met the validation targets. On regression, the selected policy exceeded the 5% worst-subtype target (5.40%); fusion-only met it (4.29%).

The exported fusion-only threshold of .76 rejected the same reported A and the same eight malformed mobile cases (seven earlier examples plus the new marked A). Neither policy offered a mobile advantage, so the selected policy stays. All four A references failed only fusion: `fusion=0.5657 < 0.7400` on the closest template. Every spatial check passed with a wide margin (`extra_fraction` .0085 vs .294, `missing_fraction` .0600 vs .388, `extra_span` .0972 vs .575, `missing_span` .1326 vs .512). The alignment shift was zero on both axes.

The rejected raster was not thin in shape, only in ink. Its median stroke diameter is 4.0 px at 256 (4.8 px at 160), while the A references measure 10.0 px at 160 and the 4,410 supplied captures have a median model ink width of 8.4 px (p10 8.0). Adding one pixel of ink weight to the unchanged drawing raised SNN from .4952 to .9784 and fusion from .5657 to .8050, and the same thresholds and spatial limits accepted it. SSIM did not rise (.2722 to .2632); the Siamese embedding caused the rejection. The class head was already correct at .9981.

`writingRecognition.ts` sizes the capture pen from the drawing extent so every canvas carries the same normalized ink weight. The visible pen and the canvas are unchanged; only the model raster is normalized. The stored `mobile-a-clean.png` fixture remains the old thin capture, so it still reports `retry`. The one-pixel-thicker counterfactual above is the evidence for the new weight.

`node scripts/testing/handwriting/replay-thickness.mjs` replays the stored drawings as capture-rendered strokes at any pen width. Widening the antialiased stored raster is not a valid proxy: the soft edge changes the Siamese score and makes the weight look unstable. On rendered strokes every stored drawing passes at each pen from 4 to 14 px of the 256 capture: A SNN .97, fusion .80; e/I SNN .98, fusion .81; o/U SNN .98, fusion .82. The extent rule picks 4.5 to 7.3 px for these drawings, so the capture pen did not change recognition for them.

Two reported failures come from drawing size, not from ink weight. A vowel drawn at extent 60 of 256 keeps its class (e/I .9945) but fails only `fusion=0.6659 < 0.7400`; at extent 45 or less the same drawing is predicted `wa` at .9993 to 1.0000. The pen rule cannot answer this, because the crop enlarges a small drawing to fill the 160 px input. No threshold was changed for it: the alternative calibrated policy (`ocr_snn_ssim`, .76) rejects the same fusion value, and a wrong top-1 class fails both policies.

The extra line on the A is forgiven by the calibrated spatial tolerance, not by the pen. A wavy line drawn across the A, rendered through the capture, keeps top-1 `a` at .9772 with `extra_fraction` .2671 (limit .2940) and `extra_span` .4055 (limit .5753), because ink within the seven-pixel reference tolerance is matched, not extra. The submission then passes on `fusion` .7569. The same line placed away from the glyph raises `extra_fraction` to .50 and is rejected.

Set `BAYA_VERIFY_DIAGNOSTICS=1` when running the browser harness to compare all four logged A references with the notebook within .0002. Development logs identify the expected and recognized classes, confidence, image dimensions, foreground pixel count, per-reference offsets, similarities, residuals, required limits, individual checks, the failed comparison, and the closest rejected template.


## Natural handwriting and residual feedback

The grading policy evaluates the requested class, fusion, and all four spatial limits against each candidate template. Both practice and quizzes use that same decision. Guided retries can refer to the visible guide. Independent retries refer to the overall shape.

The fraction of unmatched ink measures alignment differences as well as actual extra ink. A mark-specific hint now requires a whole disconnected ink component outside the alignment tolerance, with some ink matching, across all four references. Missing-mark feedback uses the same test in the reverse direction. Ambiguous changes receive neutral feedback. These checks select feedback only.

The phone screenshots serve as visually labelled examples. The replay isolates dark learner ink, estimates its centerline, and submits those reconstructed strokes through the current canvas capture. It does not reproduce the original touch stream. Both clean redraws reached their expected class with more than 99.9% confidence.

| Policy | Clean phone redraws accepted | Malformed phone redraws rejected | Across-glyph wavy-line regression |
| --- | ---: | ---: | --- |
| Current fusion and spatial rules, extra fraction .183 | 0/2 | 3/3 | Rejected |
| Previous fusion and spatial rules, extra fraction .2940 | 2/2 | 3/3 | Accepted |
| Exported fusion-only policy, threshold .76 | 1/2 | 3/3 | Rejected on the recorded replay |

Clean A had fusion .7803 and extra fraction .2043. Clean O/U had fusion .7546 and extra fraction .2707. The earlier false-acceptance regression had fusion .7569 and extra fraction .2671. These results overlap too closely to justify changing the shared grading policy on screenshot evidence. The clean mobile examples remain rejected. The policy metrics in the shipped JSON are historical results for the original calibration and do not establish performance at .183. Independent reviewed mobile drawings are needed to validate a revision.

Run `node scripts/testing/handwriting/replay-thickness.mjs` to reproduce the comparison. The browser parity harness also replays the earlier extra/missing-mark fixtures, six historical handwriting samples, four A variants and the 63 reference classes.

## Connected-stroke replay

Run `node scripts/testing/handwriting/replay-thickness.mjs --structure` from the repository root. The replay runs the shipped model through the 512-pixel capture and checks the guided mastery and quiz grading functions. Set `BAYA_REPLAY_REPORT` to a filename for the individual decisions and spatial metrics.

The additional branch check looks for two surplus ends attached to junctions, including a substantial branch near unmatched ink whose tip is away from the aligned reference tips. A separate mark requires an additional component with unmatched ink and no direct overlap with the reference. The comparisons use the existing spatial tolerance. Learners can use different pen orders.

The development set combines saved rasters and screenshot reconstructions with controlled edits. The held-out set uses six captured characters from each of two other recording sessions. Its fixture stores only normalized coordinates. Each malformed variant uses its own original as a control. The baseline is the previous OCR, fusion and spatial decision on the same inference.

| Drawings accepted | Previous | Revised |
| --- | ---: | ---: |
| Development valid drawings | 9/11 | 9/11 |
| Development malformed drawings | 6/15 | 0/15 |
| Held-out valid drawings | 10/12 | 10/12 |
| Held-out malformed drawings | 8/16 | 4/16 |

One held-out A still passed with either extra bar, another passed with a missing bar, and one BA passed with a diagonal branch. The two existing valid retries were O/U and BE/BI. These paired edits measure specific defects. A wider learner study is needed to estimate field accuracy.


## Connected branches v2

The selected policy uses the original calibrated extra fraction of 0.2940243257535695 and fusion threshold of 0.74. All other spatial limits stay in force. Capturing a stationary touch as a dot preserves a kudlit when the press and release coordinates coincide. A connected edit must have a substantial tip near unmatched ink and away from the other drawing's endpoints. An additional fork can support a surplus branch even when one short arm merges into the body. The reverse check looks for missing repeated forks and attached ends. These smaller changes require a single connected body on both sides, limiting confusion with separate modifiers. Neither stroke order nor pen-lift count is graded.

Run the structure replay above. The 57 cases include three added waves and the previously examined recordings, now labeled `legacy`. These are development regressions. Each row after the first uses the corrected tap capture. The replay computes alternatives from the same per-template metrics, with OCR target agreement and independent structural checks. Only the selected policy runs in the app.

| Policy and structural checks | Valid accepted | Valid rejected | Malformed accepted | Connected rejected | Missing rejected |
| --- | ---: | ---: | ---: | ---: | ---: |
| Previous app including old capture | 19/23 | 4/23 | 5/34 | 13/17 | 4/5 |
| 0.183, previous checks | 20/23 | 3/23 | 5/34 | 13/17 | 4/5 |
| 0.294, previous checks | 23/23 | 0/23 | 5/34 | 13/17 | 4/5 |
| SNN + SSIM 0.76, previous checks | 22/23 | 1/23 | 5/34 | 13/17 | 4/5 |
| 0.183, revised checks | 20/23 | 3/23 | 0/34 | 17/17 | 5/5 |
| SNN + SSIM 0.76, revised checks | 22/23 | 1/23 | 0/34 | 17/17 | 5/5 |
| 0.294, revised checks | 23/23 | 0/23 | 0/34 | 17/17 | 5/5 |

The 0.76 alternative still rejected a clean O/U. The historical 256-pixel wave with extra fraction 0.2671 now fails the branch check. The original thin 256-pixel A raster still fails fusion. Replaying its reconstructed strokes through current capture passes.

A trial bank used four different training sessions per affected class (A, BA, O/U and BE/BI), selected for coverage of downsampled ink patterns. LiteRT recomputed the embeddings from those same normalized images. Both banks accepted 16/16 controls. The trial bank accepted 3/30 malformed edits versus 0/30 for the shipped bank, so the images and embeddings remain unchanged.

With corrected capture, the two archived V4 validation sessions went from 311/315 and 306/315 under the stricter previous checks to 312/315 and 311/315. The calibrated policy gave the same counts with either set of structural checks. These unreviewed attempts informed development.

After selecting the rules, a separate replay used attempts 2 through 5 for six targets in three other sessions. The app accepted 22/24, 21/24 and 24/24 originals before the changes and 24/24 in each session afterward. Four tapped BE/BI marks and one O/U accounted for the difference. On those same recordings, controlled edits added left and right bars on A, removed its last bar, or attached a diagonal to BA. False accepts fell from 28/48 to 4/48. Connected rejections rose from 19/36 to 35/36 and missing-bar rejections from 1/12 to 9/12. Three omissions and one right-side bar lacked agreement across all four references. The source attempts lack independent review and the edits are synthetic. These results do not establish field accuracy.
