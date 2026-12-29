# V6 topology experiment

The checked-in development build selects `ocr_validity_snn_ssim_spatial_topology` with cache key `v6-final-306fae950ecb018e`. To reproduce that selection, run `node apps/mobile/scripts/select-model.mjs v6-final ocr_validity_snn_ssim_spatial_topology`. Selecting `v6-final` alone still chooses the exported `ocr_validity_snn_ssim_spatial` policy, keyed `v6-final-58ba715c3a263403`. Both use the same V6 weights, class map, image transform, embeddings, references and [exported thresholds](BAYA_V6.md#v6-contract). Neither is approved for release.

## What changes

The baseline gives partial credit for matching foreground even if a writer breaks a stroke or closes a new loop. Android and desktop Chrome agreed on every baseline decision in the original 1,916-case regression replay. Those results and numerical parity with the training notebook point to limitations in discrimination and reference coverage.

[Topology checks](../../apps/mobile/ml/v6Topology.ts) run only for references that passed every exported gate. One reference must pass everything. The highest-fusion passing reference wins and the shared award check verifies that reference's evidence again. There is no target-specific tuning or second OCR pass. Missing or nonfinite metrics fail closed.

- Count 8-connected regions of at least 10 ink pixels. For learner connectivity alone, expand each region by three pixels on each side to allow small pen lifts. Reject more surviving regions than the reference's unexpanded count. The original tensors never change.
- Count enclosed 4-connected white regions covering at least 49 pixels. Reject additional holes. An extra disconnected part before expansion or a missing hole also triggers a check for more than 10% loss of centerline pixels.
- Compare thinned ink under the existing reference translation. Allow differences of at most two endpoints and two junctions. Each direction's largest local average distance to the other centerline must be at most 21 normalized pixels. The [limits](../../apps/mobile/ml/v6TopologyLimits.json) apply identically across the 59 classes.

## Natural handwriting in the preview

Practice and assessments share a [second shape comparison](../../apps/mobile/ml/handwritingAlignment.ts) for the topology profile. A character still needs at least 0.80 raw OCR confidence, the correct class and 0.85 validity. If all four references fail, the comparison considers references within 0.03 of the required fusion score or higher. This margin only selects candidates. The final fusion threshold stays at 0.76.

The comparison ranks small changes in proportions (±15% per axis) and slant (a shear of ±0.16 on one axis) by distances between the two centerlines. It transforms one entire reference, keeping the learner's ink, embedding and probabilities unchanged. The number of parts and holes must agree before and after the transform. The selected reference must pass the full spatial, similarity and topology checks. The result records the transform in `shape.alignment`.

The frozen results below predate this change. A targeted desktop replay examined 628 prior rejections with the expected class and sufficient confidence and validity. The second comparison accepted two more variations in validation, one in regression and seven in the external set, plus five unreviewed external originals. No additional labeled synthetic negative passed in those samples. This check does not establish accuracy on new writers.

## Validation and freeze

Only the validation sessions informed parameter selection. The earlier regression failures motivated which types of errors to examine. The validation replay contained 590 unreviewed originals, 485 transformed examples, 774 synthetic negatives and 59 ambiguous small gaps. The gaps were excluded from both rates.

| Checks applied to the same eligible pairs | Originals accepted | Variations accepted | Invalid accepted |
|---|---:|---:|---:|
| Exported profile | 582 | 456 | 112 |
| Plus regions and extra enclosures | 582 | 456 | 45 |
| Plus local distances | 582 | 455 | 35 |
| Frozen profile with endpoint, junction and interruption checks | 582 | 455 | 24 |

Among distance limits of 18, 21 and 24 pixels combined with interruption losses of 5%, 7.5% and 10%, 21 pixels and 10% retained every baseline original and lost one variation. At 18 pixels and 10%, two more originals and three more variations failed. At 24 pixels and 10%, two more invalid examples passed. The frozen validation rates were 98.64%, 93.81% and 3.10% respectively. The variation group fell below 95% even at baseline. The validation audit reconstructs earlier stages from each pair that passed all exported checks and verifies the final decision against the runtime.

## Samsung SM-S911B in Android Chrome

The [paired phone report](../verification/word-recognition/v6-topology-phone.json) covers all 59 characters. The inputs have the same digest as the earlier desktop comparison. The exported and experimental profiles ran separately through WebGPU. No original failure became a pass.

| Cases | Exported V6 | Experiment |
|---|---:|---:|
| Unreviewed originals | 589/590 (99.83%) | 586/590 (99.32%) |
| Synthetic variations | 469/486 (96.50%) | 468/486 (96.30%) |
| Both positive groups | 1,058/1,076 (98.33%) | 1,054/1,076 (97.96%) |
| Invalid including unknowns | 118/781 (15.11%) | 27/781 (3.46%) |
| Structural defects alone | 118/655 (18.02%) | 27/655 (4.12%) |
| Structural defects with matching OCR | 118/297 (39.73%) | 27/297 (9.09%) |
| Ambiguous small gaps | 57/59 | 54/59 |
| Median / p95 full replay time per input | 118.75 / 146.26 ms | 157.89 / 183.91 ms |

The experiment prevented 91 false passes. Major breaks fell from 47 to 6, bridges from 30 to 12, extra loops from 13 to 0, duplicate marks from 10 to 3, truncations from 8 to 0, crossings from 4 to 1 and flattened curves from 5 to 4. One wrong mark still passed. Both guided and freehand word checks stayed at 10 of 17 correct with seven uncertain in each mode.

**The aggregate goals passed on this replay. The per-character goal failed.** The original policy rejected one LA at the validity gate. The experiment also rejected one original each for BE/BI, MA and MO/MU. The other 55 classes scored 10/10. With ten originals per class, any miss means 90% or less. The extra variation lost was a retrace.

## Additional sessions and release decision

After freezing the limits, the [additional desktop Chrome test](../verification/word-recognition/v6-topology-external.json) used two previously unused sessions from `BAYA_DATASETS_new_real.zip`. All 4,725 V6 archive attempts were checked for overlap using IDs, timestamps and normalized paths rounded to five decimals. A third session had six overlaps and was excluded in full. Participant IDs were reused, so separate writers cannot be verified. The additional sessions lack the guide and stroke-width metadata in the V6 archive. All attempts are unreviewed. This is a separate distribution check.

| Cases | Exported V6 | Experiment |
|---|---:|---:|
| Originals | 184/590 (31.19%) | 161/590 (27.29%) |
| Variations | 136/487 (27.93%) | 121/487 (24.85%) |
| Invalid including unknowns | 19/783 (2.43%) | 4/783 (0.51%) |

Two body-removal edits left single dots. Both count as insufficient input and remain in the invalid denominator. Both profiles left all 17 synthetic words uncertain in both modes.

The original classifier matched only 392/590 prompts. Only 310 also cleared 0.80 confidence and 300 cleared validity. The original shape gates reduced this to 184, and the experiment rejected 23 more. Even perfect downstream validation cannot reach 95% with that many early misses. This result rules out promoting the experiment on the strength of the phone regression alone.

Review the additional drawings and their intended glyphs with Baybayin experts. Check collection instructions, normalization and guide differences before treating a mismatch as an error. Collect independent device and writer splits with adjudicated correct shapes, realistic bridges, breaks, legitimate pen lifts and modifier variants. Improve recognition and reference coverage on that training data, then recalibrate on separate validation writers and test once on new writers. No threshold was changed in response to the two test reports.

The mobile regression suite passed all 1,251 tests in 105 suites, including reference ownership and boundary checks. TypeScript and targeted ESLint passed.

## Reproduction

Run from the repository root in a new PowerShell window. The selector's in-memory snapshots leave the active build alone. Use the [V6 instructions](BAYA_V6.md#activation-and-android-chrome) for the preview and offline test. Keep the generated stroke files and individual predictions private.

~~~powershell
node apps/mobile/scripts/select-model.mjs --check
$tools = 'scripts/testing/handwriting'
$src = "$HOME/Downloads/BAYA_NEW_DATASETS.zip"
$work = Join-Path $env:TEMP ("baya-v6-topology-" + [guid]::NewGuid())
$profile = 'ocr_validity_snn_ssim_spatial_topology'
$env:BAYA_COMMON_REPLAY = Join-Path $work 'validation'
python "$tools/v6-cases.py" $src $env:BAYA_COMMON_REPLAY validation-full
node scripts/testing/verify-v4.mjs v6-final $profile
python "$tools/v6-topology-validation.py" $env:BAYA_COMMON_REPLAY

$env:BAYA_ANDROID_SERIAL = (adb get-serialno).Trim()
$env:BAYA_COMMON_REPLAY = Join-Path $work 'phone'
python "$tools/v6-cases.py" $src $env:BAYA_COMMON_REPLAY
node scripts/testing/verify-v4.mjs v6-final
node scripts/testing/verify-v4.mjs v6-final $profile
python "$tools/v6-topology-report.py" $env:BAYA_COMMON_REPLAY "$work/phone.json"

Remove-Item Env:BAYA_ANDROID_SERIAL
$env:BAYA_COMMON_REPLAY = Join-Path $work 'external'
python "$tools/v6-cases.py" $src $env:BAYA_COMMON_REPLAY external "$HOME/Downloads/BAYA_DATASETS_new_real.zip"
node scripts/testing/verify-v4.mjs v6-final
node scripts/testing/verify-v4.mjs v6-final $profile
python "$tools/v6-topology-report.py" $env:BAYA_COMMON_REPLAY "$work/external.json"
Remove-Item Env:BAYA_COMMON_REPLAY
node apps/mobile/scripts/select-model.mjs --check
~~~
