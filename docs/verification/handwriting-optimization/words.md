# Composed sequence checks

[Standard V6 results](words-collector-train-medians-v1.json) · [Relative pen results](words-relative-pen-v2.json) · [Probe](../../../scripts/testing/handwriting/optimization/words.mjs)

Each collection supplies its first original for each of 59 targets. After sorting labels, the probe selects index `(19 × i) mod 59` and groups consecutive selections into 19 triples and one pair. All 59 labels appear once per collection per nominal mode. These are synthetic token sequences assembled from isolated handwriting. They cannot measure independent continuous handwriting or learner vocabulary.

The probe fits each path to a 130-pixel maximum extent, keeping aspect ratio, within a 200-pixel-high field. Guided boxes are 200 pixels square. In continuous writing the nominal center spacing is 180 pixels. Four triples per collection also exercise 132- and 260-pixel spacing, a smaller 76-pixel middle unit, late strokes by interleaving pen paths in rounds, a missing or extra unit and an out-of-bounds first unit. The late condition delays subsequent strokes including modifiers where present. It does not identify every delayed stroke as a modifier. Each change reuses its source paths. The 12 cases per stress condition are paired diagnostics.

The app sees only the drawing at recognition. The target sequence enters separately at grading. A segmented match requires exactly the expected stroke ID sets for the drawn groups in reading order. Coverage counts each input stroke once, including unresolved groups. Thus complete coverage can coexist with wrong grouping. Each unresolved segment contributes one `?` to the validated sequence. Character error rate (CER) is total edit distance over expected Baybayin tokens. Word error rate (WER) is the share of sequences with any token mismatch. Exact measures token agreement. Credit requires the grading function to return correct. Abstention counts uncertain grading separately. Off-screen and intentionally missing or extra inputs are negative controls. Their desired outcome is zero credit. All denominators refer to sequences except CER.

## Findings

Both WebGPU runs processed 204 sequences each with the same composed-input SHA-256 and zero technical errors. The external set had **0/20** credited sequences in each nominal mode under both captures despite exact grouping on all 20. Standard V6 left 40 of 59 token positions unresolved, compared with 39 for the experimental pen. On the validation set, relative pen gained two credited sequences in each mode. On regression it gained none. These paired synthetic results provide no evidence of improved external word credit.

Tight spacing produced six validated token sequences equal to the expected text but only one complete graded success. Word-level safeguards still blocked five apparently correct strings. No missing, extra or out-of-bounds input received credit. “Each” indicates identical aggregate counts for both captures, without pooling the runs. “Unresolved” counts token positions. “Grouped” and “Covered” count sequences with exact segmentation and complete stroke accounting, respectively.

| Capture | Scenario | N | Grouped | Covered | Unresolved | CER | WER | Exact | Credit | Abstained |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Standard | frozen guided | 20 | 20 | 20 | 4 | 6.8% | 20.0% | 16 | 16 | 4 |
| Standard | frozen continuous | 20 | 17 | 20 | 8 | 18.6% | 30.0% | 14 | 14 | 6 |
| Standard | replay guided | 20 | 20 | 20 | 4 | 6.8% | 20.0% | 16 | 16 | 4 |
| Standard | replay continuous | 20 | 15 | 20 | 6 | 18.6% | 30.0% | 14 | 14 | 6 |
| Standard | external guided | 20 | 20 | 20 | 40 | 67.8% | 100.0% | 0 | 0 | 20 |
| Standard | external continuous | 20 | 20 | 20 | 40 | 67.8% | 100.0% | 0 | 0 | 20 |
| Relative | frozen guided | 20 | 20 | 20 | 2 | 3.4% | 10.0% | 18 | 18 | 2 |
| Relative | frozen continuous | 20 | 17 | 20 | 6 | 15.3% | 20.0% | 16 | 16 | 4 |
| Relative | replay guided | 20 | 20 | 20 | 4 | 6.8% | 20.0% | 16 | 16 | 4 |
| Relative | replay continuous | 20 | 15 | 20 | 6 | 18.6% | 30.0% | 14 | 14 | 6 |
| Relative | external guided | 20 | 20 | 20 | 39 | 66.1% | 100.0% | 0 | 0 | 20 |
| Relative | external continuous | 20 | 20 | 20 | 39 | 66.1% | 100.0% | 0 | 0 | 20 |
| Each | late | 12 | 11 | 12 | 11 | 33.3% | 50.0% | 6 | 6 | 6 |
| Each | tight | 12 | 10 | 12 | 13 | 38.9% | 50.0% | 6 | 1 | 11 |
| Each | wide | 12 | 11 | 12 | 11 | 33.3% | 50.0% | 6 | 6 | 6 |
| Each | mixed | 12 | 11 | 12 | 11 | 33.3% | 50.0% | 6 | 6 | 6 |
| Each | missing | 12 | 11 | 12 | 9 | 58.3% | 100.0% | 0 | 0 | 6 |
| Each | extra | 12 | 11 | 12 | 15 | 66.7% | 100.0% | 0 | 0 | 6 |
| Each | offscreen | 12 | 0 | 12 | 12 | 100.0% | 100.0% | 0 | 0 | 12 |

## Reproduction

Run from the repository root on a machine with the checked local replay inputs and Chrome.

```powershell
node --test scripts/testing/handwriting/optimization/words.test.mjs
$env:BAYA_WORD_PROBE='1'
node scripts/testing/verify-v4.mjs
node scripts/testing/verify-v4.mjs v6-final ocr_validity_snn_ssim_spatial_topology relative-pen-v2
Remove-Item Env:BAYA_WORD_PROBE
```
