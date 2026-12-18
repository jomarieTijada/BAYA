# BAYA V5 application validation

18 December 2026 · [Measurements by subtype](../verification/word-recognition/v5-validation-20261218.json) · [Browser and offline tests](../verification/word-recognition/v5-validation-tests-20261218.json) · [Original integration](BAYA_V5_MOBILE.md)

**Development only.** The selected profile is `v5-hybrid ocr_snn_ssim_structure` (D), cache `v5-hybrid-478a507a96c44a36`. Production remains pinned to V4. No weights, notebooks, template images, embeddings, exported policies, lexicon or segmentation changed. Scored word quizzes and progression remain disabled.

## What happened on the phone

All four attempts were recorded as valid by V5 A. The old live rubric required an exact class and passing shape with no minimum OCR probability. The historical classifier-only reader and the display formatter did not enforce a live floor. A success earned one of two stars. The screen labeled every post-submission redraw “Retry” even after the first success.

The replay used the original normalized paths from the four 11:50–11:51 Android submissions. The old records omit geometry. Using the reconstructed 408 × 220 logical canvas reproduced all stored probabilities to within 0.000001. Similarities are replay measurements. No original strokes or learner identifiers are included here.

| Attempt | Recorded OCR | SNN | Foreground SSIM | Fusion | Decision with D |
|---|---:|---:|---:|---:|---|
| A with extra bar | .997241 | .9420 | .2183 | .7756 | Retry. All four references flag an extra branch. |
| Wavy A | .999781 | .9593 | .2460 | .7911 | Accept. Both bars and the connected body remain. |
| Flat E/I | .789669 | .8875 | .2443 | .7548 | Retry before similarity. Separate diagnostic replay also finds the lower wave incomplete. |
| Irregular KA | .998445 | .8924 | .3248 | .7774 | Accept. The best reference also has two components. No unanimous branch or isolated component failure. |

All four exceeded A's .74 similarity requirement. B's spatial limits allow the extra A bar. V4 also accepts this KA and the wavy A. A strict connection rule would reject an existing KA reference and a training-session KA example. KA remains ambiguous pending review. Exact tracing, smooth curves, stroke direction and stroke order are not graded.

## Application policy

- After valid capture and inference, reject No Class, then raw OCR below .80, then a wrong target. Stop before comparing references. Withhold predictions and percentages on retries. Accepted quizzes keep percentages hidden. Only a passed assessment earns credit. The first successful trial shows Next for another drawing, the second enables the next character. A miss preserves earlier stars. Previously saved scores retain their original rubric.
- V5 A retains .74 with no hard spatial rejection. B retains .72 plus exported spatial maxima. Both use equal SNN and mapped SSIM weights. D adds the existing unanimous extra branch, missing branch and separate extra component checks and the two-part E/I wave check to A. V4 retains its original similarity, spatial and structural checks. All application profiles use the .80 OCR floor.
- Earlier V5 profiles reproduced the notebook without V4's application vetoes. Reuse is compatible because the normalized 160 × 160 foreground, cutoff 30, 7 px tolerance and ±6 px alignment agree. D uses V5 references and preserves the raw profile result separately.
- Each word group must pass independently. Invalid positions stay unresolved. No partial observation reaches dictionary reconstruction or scoring. Correct character boxes remain cached during selective retries.

## Comparison

Counts accepted on identical inputs. V4 and D used the live canvas pipeline. A and B were recomputed from every V5 template comparison on those same captures. Each numerical pass requires all relevant checks on one template.

| Group | n | V4 | A | B | D |
|---|---:|---:|---:|---:|---:|
| Historical originals | 12 | 12 | 12 | 12 | 12 |
| Historical edits | 16 | 0 | 6 | 8 | 1 |
| Separate session originals | 63 | 61 | 62 | 62 | 60 |
| Reversed, resized, rotated and shifted | 63 | 63 | 63 | 63 | 62 |
| Added crossings | 63 | 26 | 23 | 28 | 17 |
| Detached crosses | 63 | 0 | 0 | 0 | 0 |

D accepted 95.2% of session originals (4.8% rejected) and 98.4% of variations (1.6% rejected). The historical false acceptance rate was 6.25%. One of two missing bars passed. All six connected additions, both detached crosses, both missing viramas and all four duplicated or misplaced kudlit edits failed. The separate stress set had 13.5% acceptance overall, 27.0% on crossings and zero on detached crosses. V5 emitted No Class on 13/63 crossing and 61/63 detached controls. The 5% goal failed. Synthetic crossings can overlap existing ink. The two sessions are unreviewed training data, so these rates cannot establish independent accuracy.

The exploratory session and the check session each contributed one original per class. No phone case entered the grid. We tested 2,520 combinations of fusion .70–.80, SNN weight .40–.60, spatial checks off or fraction and extent limits scaled independently by .8, 1 or 1.2, and structural gates off or requiring three or four votes. Of 1,014 combinations retaining at least 60/63 in both positive groups, none held both negative subtypes to 3/63 or fewer. The leading exploratory structural candidate fell to 59/63 originals on the check session. No calibrated E profile was adopted. Crossing and original fusion ranges overlap (.627–.792 and .746–.968 among matching predictions). Raising fusion alone discards legitimate shapes.

## Verification and files

- 102 mobile suites, 1,224 tests, TypeScript and targeted ESLint passed. Real WebGPU TFLite accepted 63/63 class references in V4 and D. All 35 numerical fixtures matched notebook tolerances. V5 gave No Class on three scribble controls and kept the gap in BA / unresolved / TA. Median D canvas recognition was about 65 ms on the development computer.
- D graded 13/17 boxed words and 15/17 whole words correct. The remaining words were uncertain. MATA triggered extra ink and GATAS failed fusion in both modes. Boxed IBON failed OCR and PANA got No Class. Original A graded 14/17 and 16/17. B graded 16/17 in each. None of 16 invalid word controls passed. The separate raster-only path resolved 0/17 without source stroke recapture.
- The 519-asset offline package, emulated phone layouts, English and Filipino, diagnostic downloads, selective retries, offline free writing and all 17 KAIBIGAN strokes passed. Fresh physical testing and independently reviewed evaluation remain outstanding.
- Implementation under `apps/mobile` covers `content/writingMastery.ts`, `ml/{writingRecognition,recognitionReliability,recognitionDiagnostics,handwritingShape,referenceBank}.ts`, the model registry and generated selection, writing and quiz components, localization, quiz persistence, word evidence, diagnostics and related tests. Browser verification lives in `scripts/testing/{verify-v4,v5-cases}.mjs` and `scripts/testing/handwriting/validation-*`.

## Phone and rollback

Run in PowerShell from `C:\BAYA` with port 5074 available. For rollback substitute `node apps/mobile/scripts/select-model.mjs v4` for the first command and rebuild. Use `ocr_snn_ssim` or `ocr_snn_ssim_spatial` in place of the last argument to compare A or B.

```powershell
node apps/mobile/scripts/select-model.mjs v5-hybrid ocr_snn_ssim_structure
$env:EXPO_PUBLIC_BAYA_WORD_PREVIEW = '1'
$env:BAYA_WEB_OUTPUT_DIR = Join-Path $env:TEMP 'baya5-verified'
$env:BAYA_QA_PORT = '5074'
npm.cmd run export:web --workspace=apps/mobile -- --output-dir "$env:BAYA_WEB_OUTPUT_DIR"
if ($LASTEXITCODE) { throw 'Preview export failed' }
adb reverse tcp:5074 tcp:5074
node scripts/serve-dist.mjs
```

Open [BAYA](http://127.0.0.1:5074) after closing older preview windows. Finish offline preparation before disconnecting. Append `?bayaCapture=1` to the writing practice page to download the paths, raster, model input and validation JSON in a development preview. Word practice offers Test diagnostics → Save JSON. Ordinary release builds omit these controls.

For numerical verification run `node scripts/testing/verify-v4.mjs` after selecting a model. For the two-session audit, generate a temporary JSON file with `python scripts/testing/handwriting/validation-inputs.py` using the local paired manifest and dataset. Set `BAYA_AUDIT_INPUTS` to its path and `BAYA_VALIDATION_REPORT` to a fresh output path for each V4 and D run of the verifier. Optional `BAYA_PHONE_STROKES` accepts an array of records with sample, target, geometry, normalized strokes and recorded probability. Run `python scripts/testing/handwriting/validation-analysis.py v4.json d.json` on the outputs. Clear those variables before ordinary verification.
