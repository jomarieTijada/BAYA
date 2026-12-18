# V4 whole-word replay, 17 December 2026

## BATA

The original phone result was appropriately uncertain. The phone JSON was unavailable. Five approximate paths reconstructed from the screenshots reproduced the three raw labels and the pass/fail pattern. The middle path read as BA both alone and in the word. Its fusion was 0.745 alone on the wide canvas, 0.748 with the previous recapture and 0.754 after sharing the character frame. Nothing in this comparison establishes TA.

| Group | Source strokes | Raw | Evidence after the change | Validated |
|---|---|---|---|---|
| 1 | 0, 1, 2 | b | V4 shape failure and a detached mark without a complete crossing | — |
| 2 | 3 | ba | V4 passed | ba |
| 3 | 4 | wo_wu | Isolated near-vertical line, V4 shape failure | — |

The previous result exposed raw labels as `tokens` even when the assessment and dictionary lookup had already been blocked. Each group now keeps its prediction index, component evidence, reason and nullable validated token. A complete sequence requires full unique coverage, reliable segmentation and V4 acceptance of every unit. Only that sequence can produce a reading. Reversing two valid characters still produces a definite mismatch. Free writing has no target grade.

## Capture and ownership

Word recapture previously always resampled around a rounded raster box. The shared character frame preserves original coordinates and fractional canvas dimensions unless the wide canvas forces minimum pen width. In that case it centers only the owned paths together at one scale. The actual 160 × 160 inputs were inspected side by side. On the middle sketch the estimated pen changed from 8.83 normalized pixels on the wide canvas to 7.83 in the shared frame. The normal BATA replay now has identical isolated and word inputs.

Component membership distinguishes detached marks from body parts. A disputed mark remains unresolved. A supported location alone cannot validate a mark. A two-stroke T can receive a passing V4 virama prediction on a valid BA body. The new check requires an interior crossing for two extended arms and tolerates short arms. Complex and attached forms still depend on V4. The isolated-line check uses separation from adjacent bodies, proportions and path travel. Neither check can promote a failed prediction.

## Development measurements

Same local WebGPU browser and development inputs before and after. These sets overlap and should not be pooled.

| Measure | Before | After |
|---|---:|---:|
| Canvas group count and all ordered boxes at IoU ≥ 0.5 | 170/170 | 170/170 |
| Segmentation warnings on those compositions | 9 | 9 |
| Word replays with all strokes accounted for exactly once | 30/30 (174 strokes) | 30/30 (174 strokes) |
| Byte-identical model tensors vs isolated paths in the original wide frame | 0/76 | 47/76 |
| Same top label and V4 pass decision vs original frame | 71/76 | 72/76 |
| Same top label and decision on the core 17 words | 48/48 | 48/48 |
| Core raw CER, WER | 0/48, 0/17 | 0/48, 0/17 |
| Core exact sequences and accepted words | 17/17 | 17/17 |
| Core retries or uncertainty | 0/17 | 0/17 |
| Invalid controls accepted, guided and whole combined | 0/16 | 0/16 |
| Invalid controls requiring retry, including uncertain | 16/16 (6 uncertain) | 16/16 (6 uncertain) |
| Median core recognition time, one run | 98 ms | 92 ms |
| Expanded paired cases with uncertain status and nonempty sequence | 6 | 0 |

A repeat during concurrent build and test work took 228 ms median. These timings do not establish a speedup. The final offline check verified 520 cached assets and recognized BATA in guided and whole-word modes after unloading the model and denying server access. Browser touch emulation also checked free writing offline, diagnostic downloads and all 17 KAIBIGAN strokes at 320 pixels wide.

The expanded set includes 21 accepted compositions, eight incorrect or malformed attempts and one ungraded unknown word. All eight require retry. Uncertainty changed from six to seven because the malformed T now blocks a definitive reading. The remaining four differences from unframed standalone OCR comprise three failed marks or fragments and a small BA that passed only after reframing. With the character activity's framing, all 76 word tensors matched the isolated inputs byte for byte. This comparison concerns model inputs, not the activity's target-specific grading.

## Reproduction and scope

Use the [existing replay inputs](BAYA_V4_IMPLEMENTATION.md). Set `BAYA_PARITY_DIR` to a new local directory and run `node experiments/word-recognition/v4-replay.mjs`. The optional report contains handwriting. Keep `parity.json` and `inputs.png` local. The first two rows are the approximate sketch, the next two a saved BATA. Each pair shows original-frame isolation above word capture. The JSON includes source coordinates, frame and padding, tensor hashes, top three guesses and V4 metrics. Set `BAYA_WEB_OUTPUT_DIR` to the preview export for offline verification.

Changes cover `ml/characterFrame.ts`, `characterActivities/quizWriting.ts`, word recognition service, segmentation, evidence, feedback, diagnostics and practice version, the word practice screen, focused tests and the V4 replay, parity, variation and phone harnesses. Model weights, training, references, thresholds, spelling rules, scored quizzes and progression gates are unchanged.

These are previously examined samples and scripted controls. Latency varies by device and run. Touching characters, unconventional modifiers and small writing still need independent physical evaluation. No learner accuracy estimate follows from these checks.
