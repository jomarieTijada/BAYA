# BAYA handwriting recognition audit
27 December 2026 · Current local working tree · V6 Final · Chrome 159 on Windows

**Keep V6 in research use.** The recognizer accepted 586 of 590 originals in the regression set (99.32%) and 166 of 590 in the external set (28.14%). That 71.19 percentage point gap persists across many prompts. The strongest warning is the external set’s **0 of 140** accepted final consonant forms with virama. The app could not confirm any of the 17 words composed from external samples in either mode.

These are agreement and acceptance rates against unreviewed prompts. A rejected drawing could be malformed, a legitimate variant or a recognition error. The existing [release status](../../../apps/mobile/public/assets/models/baybayin/v6-final/RELEASE_STATUS.json) explicitly withholds production approval. No model selection, threshold, production code, training data or learner record changed in this audit.

[Aggregate data](summary.json) · [Practice and quiz results](paths.json) · [Executed local notebook](../../../output/jupyter-notebook/baya-handwriting-audit.ipynb) · [Analysis scripts](../../../scripts/testing/handwriting/audit)

## Where the external drawings fail

![Of 590 external originals, 392 match the prompt, 310 also clear confidence, 300 clear validity and 166 pass. Virama has zero accepted drawings. Regression retains 586.](gates.png)

Counts are cumulative, calculated on the same attempts. Top-1 and macro F1 compare the first guess with the prompt before thresholding. Macro F1 averages over 59 known targets, counting an unknown prediction as a miss. The last column uses the shared recognition decision before activity-specific checks.

| Collection | Originals | Top-1 matches | Macro F1 | Also ≥80% confidence | Also ≥85% validity | Accepted |
|---|---:|---:|---:|---:|---:|---:|
| Validation | 590 | 589 | .9983 | 585 | 583 | 582 |
| Regression | 590 | 590 | 1.0000 | 590 | 589 | 586 |
| External | 590 | 392 | .6375 | 310 | 300 | 166 |

**Changing the shape threshold alone cannot close this gap.** Of the 424 external retries, 198 had a different top label, 82 more fell below the confidence floor, ten more missed validity and 134 failed the remaining shape checks. Even admitting every shape at this point would yield at most 300/590 (50.85%). The funnel counts mismatches first to isolate prompt agreement. The UI gives priority to unknowns and low confidence, so reason counts differ.

| External form | Prompted | Matched | Confident match | Also valid | Accepted |
|---|---:|---:|---:|---:|---:|
| Independent vowel | 30 | 30 | 30 | 28 | 20 |
| Mark above | 140 | 116 | 104 | 100 | 64 |
| Mark below | 140 | 93 | 78 | 76 | 45 |
| Unmarked consonant base | 140 | 113 | 90 | 88 | 37 |
| Virama | 140 | 40 | 8 | 8 | 0 |

- **Virama confusion starts at classification.** Of 140, the top guess was a below-mark form 55 times, including 49 with the same base. Another 24 were unknown. For all ten K prompts the guess was KO/KU. The median captured points per virama drawing were 135, 116 and 93 in validation, regression and external respectively. No group had single-point strokes in these forms. Point count can reflect capture software or writing speed. The difference cannot identify a cause.
- **Other classes also fail systematically.** All ten TO/TU prompts became YO/YU and all ten WE/WI became BE/BI. Thirty of 59 external classes had zero passes and only two had ten. Removing one class at a time gives 26.90–28.62% external acceptance. Regression had four classes with 9/10 (BE/BI, LA, MA, MO/MU) and 55 with 10/10. Ten cases per prompt cannot establish 95% performance per class.
- **Confidence is a poor proxy for a correct submission.** Among 254 external originals with raw top probability at least .99, 238 matched the prompt (93.70%). In the .80 to below .90 bin only 15/37 matched. These descriptive bins include unknown guesses and reflect prompt noise. They cannot calibrate a learner’s probability of mastery.

## Negative cases and robustness

The [current replay](../../../scripts/testing/handwriting/v6-replay.mjs) evaluated **5,743 cases** across three sets. Counts below show accepted over evaluated. A pass on a synthetic defect is a concern. Only the first three rows plus ambiguous gaps partition the replay. The remaining rows are diagnostic subsets.

| Case group | Validation | Regression | External |
|---|---:|---:|---:|
| Unreviewed originals | 582/590 | 586/590 | 166/590 |
| Generated variations | 457/485 | 469/486 | 128/487 |
| All negative proxies | 24/774 | 27/781 | 4/783 |
| Ambiguous small gaps, excluded from rates | 52/59 | 54/59 | 16/59 |
| Structural edits only | 24/648 | 27/655 | 4/657 |
| Structural edits with matching top label | 24/271 | 27/297 | 4/126 |
| Scribbles and unrelated lines | 0/126 | 0/126 | 0/126 |
| Added bridge | 10/59 | 12/59 | 2/59 |
| Major break | 7/59 | 6/59 | 2/59 |
| Angular simplification, counted as a variation | 45/59 | 44/59 | 12/59 |

The regression aggregate negative pass rate of 3.46% hides **12/59 bridges (20.34%)** and **3/19 duplicated marks (15.79%)**. Six breaks, four flattened shapes, one wrong mark and one crossing account for the remaining twelve passes. Restricting to structural edits with a matching top label gives 9.09%. External rejection is high even on originals, so a lower negative pass rate there is weak evidence of discrimination. Two external omissions reduced to dots and stayed in the denominator as insufficient input. Generated edits may preserve a valid glyph. Neither real-world false acceptance nor false rejection is identified.

In the browser run, deliberately supplying a mismatched prompt never produced a pass for the scored inputs. Those checks reuse the same outputs and are separate from negative proxy counts.

## Activity behavior

[Playwright](../../../scripts/testing/handwriting/audit/paths.mjs) invoked the actual practice and quiz modules on the same 512 × 512 strokes for **all 1,770 originals** and all 55 structural edits accepted by the shared decision. The logged-out PWA reached learner login. The scoring checks used local browser modules, without an authenticated account, screen interactions during grading or persisted results.

| Set | Practice originals | Quiz originals | Practice-only passes | Practice / quiz passes among core-accepted defects |
|---|---:|---:|---:|---:|
| Validation | 582/590 | 570/590 | 12 | 21/24 · 19/24 |
| Regression | 586/590 | 581/590 | 5 | 23/27 · 23/27 |
| External | 166/590 | 166/590 | 0 | 4/4 · 4/4 |

**All 17 practice-only original passes involved virama.** In [quizWriting.ts](../../../apps/mobile/application/characterActivities/quizWriting.ts#L31), separate groups with a horizontal gap greater than the capture pen width trigger a retry before inference. That check stopped 12 validation and five regression originals. There were no quiz-only passes. Compare these drawings with independently reviewed legitimate detached marks before relaxing the rule. Both paths run [modifier validation](../../../apps/mobile/application/characterActivities/modifierValidation.ts). The defect subset is conditional on earlier acceptance and cannot measure overall quiz false positives.

The [crossing test](../../../apps/mobile/application/wordRecognition/service.ts#L268) found intersecting final strokes in 138/140 virama attempts in **both** regression and external. Assuming the final two strokes are the modifier is only a diagnostic approximation. A missing intersection alone cannot account for the observed difference. Five accepted external practice originals used the alignment retry.

**Canvas size also changes which inputs reach the model.** Practice uses 10% of the long side, while quiz uses 10% of the short side. On a 400 × 200 canvas, a 30-pixel vertical path passed basic canvas validation. Practice returned “too small” and the quiz created a frame. That probe checks eligibility only. Decide whether the different thresholds are intentional and cover both orientations with tests. The square replay cannot estimate how often this affects phones.

**Word practice.** The harness assembled each lesson sequence using the first recorded original per token. The same token can recur. Guided mode supplies separate fields and freehand combines them. The [word service](../../../apps/mobile/application/wordRecognition/service.ts) checks segmentation and marks. [Evidence validation](../../../apps/mobile/application/wordRecognition/evidence.ts) requires every stroke and position to be accounted for before [exact sequence scoring](../../../apps/mobile/application/wordRecognition/alignment.ts).

| Correct out of 17 | Validation | Regression | External |
|---|---:|---:|---:|
| Guided | 15 | 10 | 0 |
| Freehand | 8 | 10 | 0 |

All remaining outcomes were uncertain. The separate blank-middle test retained three positions and returned no tokens or candidates. These composed inputs cannot establish performance on continuous human handwriting. The aggregated word output cannot attribute individual uncertain results to segmentation versus recognition.

## From training to the browser

1. **Source and split.** The [pinned training notebook](../../../ml/notebooks/BAYA_V6_Final_ResNet18_Validity_SNN_SSIM.ipynb), cells 5–13 (zero-based), assigns whole source archives using seed 42, with 11 training, two validation and two regression. It excludes 300 of 4,725 source attempts for four legacy R labels. The app canonicalizes these readings to the shared D/R forms. Of 4,425 retained attempts, none had confirmed visual validity in the release metadata. The notebook checks duplicate pixel and normalized hashes, uses provisional positives and synthetic validity negatives at half weight, and uses training data to build the reference bank. Archive identity depends on owner declaration. The original and stripped notebooks have identical concatenated code-cell sources. All 14 [archived hashes](../../../ml/models/v6-final/sha256.json) matched.
2. **Model selection.** All 150 rows and 11 columns of [training history](../../../ml/models/v6-final/reports/training_history.csv) were profiled with no missing cells or exact duplicate rows. The minimum validation loss was .03168 at epoch 39, consistent with the saved checkpoint selection in cell 15. At epoch 150 validation loss was .07844 despite lower training loss. Cell 17 uses training references. Cell 22 selects policy parameters on validation and retains a research trade-off when goals fail. The [exported policy](../../../apps/mobile/public/assets/models/baybayin/v6-final/similarity_policy.json) records targets_met as false. The notebook's 590/590 top-label result, validity scores and proxy metrics answer different questions from final application acceptance.
3. **Capture and inference.** [Capture](../../../apps/mobile/ml/writingRecognition.ts) uses learner strokes, a 512-pixel canvas, 123.4-pixel maximum path extent and 7.2-pixel pen. [Preprocessing](../../../apps/mobile/ml/bayaPreprocessing.ts) composites on white, preserves disconnected marks, pads the all-ink bounding box by a factor of 1.34 and normalizes to 160 × 160. The [web runtime](../../../apps/mobile/ml/bayaModel.web.ts) validates names, shapes, types and finite values for 60 class logits, 64 embedding coordinates and one validity logit. WebGPU ran here. WASM fallback was inspected in code only.
4. **Scoring.** [Mastery](../../../apps/mobile/content/writingMastery.ts) checks the class, confidence, validity and same-reference evidence. [Reference comparison](../../../apps/mobile/ml/referenceBank.ts) requires one of four references to clear fusion ≥.76, all four spatial limits and [topology](../../../apps/mobile/ml/v6Topology.ts). Fusion gives equal weight to embedding similarity and mapped foreground SSIM. [Alignment](../../../apps/mobile/ml/handwritingAlignment.ts) can retry a close reference after all four fail, preserving learner input and network outputs. Its .03 margin only selects candidates. Two successful trials are required for mastery. This audit tested individual decisions, without writing awards.
5. **Parity.** The unchanged strict browser oracle stopped at [verify-v6.mjs line 35](../../../scripts/testing/handwriting/verify-v6.mjs#L35) with reference index 1 versus 0. A diagnostic copy ran the exported spatial profile through an in-memory selector snapshot and matched all 118 saved fixtures. The active profile matched every ink and tensor hash, top label and pass/retry decision. On three fixtures topology vetoed the oracle winner and selected another reference. Comparison of per-reference numbers was limited to the 115 fixtures with unchanged winner or no winner. Maximum errors were 1.34 × 10⁻⁵ for logits and 2.01 × 10⁻⁵ for the validity logit. All 236 reference embeddings matched within 1.59 × 10⁻⁶ L2. These checks compare to saved outputs. Training and conversion were not rerun.
6. **Offline behavior.** The model selection and existing export checks passed. The harness exercised blank input, unavailable or corrupted model and reference inputs, then verified 464 cached assets. After model disposal and simulated origin failure, fresh inference accepted the normalized TA reference. This checks one local offline inference, without demonstrating a full offline learner session or deployed-site behavior.

## Why historical reports need a version boundary

The current and archived topology replays use the same model cache key, `v6-final-306fae950ecb018e`. The key alone cannot specify the scoring code. Paired input hashes, order, prompts and variants matched. Relative to the archived topology decisions there were no top-label changes or lost passes. Current validation gained two variations, regression gained one variation, and external gained five originals and seven variations. No new synthetic negative passed. This reproduces the direction and counts of the [earlier targeted alignment check](../../word-recognition/BAYA_V6_TOPOLOGY.md). A historical comparison cannot isolate alignment from every other runtime change.

The [old report script](../../../scripts/testing/handwriting/v6-topology-report.py#L24) assumes a veto can only remove passes. Comparing with the archived exported spatial decisions on identical inputs found three newly accepted external originals and 21 lost, for a net loss of 18. Preserve both directions in future reports. Keep the strict exported oracle as a separate test and add a versioned topology oracle including winner, veto evidence and alignment. Record source hashes alongside model and input hashes.

## Evidence limits and next experiment

The [case generator](../../../scripts/testing/handwriting/v6-cases.py) and [previous study](../../word-recognition/BAYA_V6_TOPOLOGY.md) describe two additional sessions after excluding one with overlap. Their IDs may be reused and collection metadata differ. I checked the derived inputs locally. Each collection had 590 distinct originals and no identical normalized point sequences across these sets after rounding coordinates to five decimals. This screen cannot detect all near duplicates or verify independence from training. Original ZIPs, writer identity and adjudication were outside this replay.

Each set contains ten originals per prompt. Related edits, repeated attempts, shared writers and reused tokens prevent independent-trial inference. Validation informed selection and prior regression failures motivated changes. External data have already been examined. These are descriptive results over fixed sets. Population confidence intervals, significance tests and causal claims would exceed the evidence.

1. **Review ink first.** Have two Baybayin reviewers independently label randomized, blinded drawings for observed class, acceptable variants, modifier identity and structural validity. Resolve disagreements with a third reviewer. Include a stratified random sample of passes as well as retries. Check guide versions and touch sampling before attributing the virama gap to model weights.
2. **Separate data collection from tuning.** Recruit new writers across devices and experience levels. Randomize prompt order within writer and counterbalance guided versus independent order. Include legitimate pen lifts, virama versus below-mark pairs, real bridges, breaks, unrelated input and naturally written words. Preserve timing, actual screen geometry, guide, collection version and input method. Keep each writer and all derivative cases in one partition. Use a pilot to estimate between-writer variability and plan the number of independent writers for a prespecified precision target.
3. **Test a locked candidate.** Freeze capture, classifier, references, segmentation and thresholds before opening a new evaluation partition. Run identical strokes through both versions. Report paired acceptance differences for reviewed valid inputs and false passes for reviewed defects, with writer-cluster bootstrap intervals. Report per-form counts, uncertainty, word abstention, exact-word rates and warm/cold latency by device. Predefine tolerances for both aggregate and worst-subtype performance. Include valid detached marks as controls for any proposed quiz change.

## Verification and reproduction

The source was a modified working tree based on `8cce24d`. The [summary](summary.json) records key source digests, input hashes, backend, versions, per-class stages, confusion counts, confidence bins, timing and subtype counts. Group arrays store accepted count followed by total. Funnel arrays follow the five count columns in the first table. Duration runs from capture through ranking and shape comparison, excluding the subsequent assessment. Median / 95th percentile milliseconds across mixed inputs were 82 / 158 validation, 106 / 142 regression and 55 / 114 external. Concurrent jobs and early exits make these descriptive desktop timings unsuitable as phone benchmarks.

The selector, service worker verification, TypeScript check, 1,442 mobile tests in 122 suites, seven ML tests and five audit tests passed. Initial sandbox blocks affected temporary fixtures and Node subprocesses in `pwaCache.test.ts` and `litertLogging.test.ts`. Rerunning with the required permissions cleared them. The separate strict oracle mismatch remains as documented above. No physical phone, signed-in UI or live deployment was tested.

The executed notebook consumes aggregate results and the local label map. It lives under the repository’s ignored notebook convention. Raw replay files are private dependencies. To regenerate, use Python 3.12, NumPy, scikit-learn, pandas, Matplotlib, Jupyter, Node 22, esbuild, Chrome and Playwright. This run used Python 3.12.10, NumPy 2.5.1, scikit-learn 1.9.0, pandas 3.0.5, Matplotlib 3.11.1 and the Playwright package supplied with CLI 0.1.27. Run from the repository root. The archived folder must contain the previous topology JSON and common input for each split. Use a fresh private directory for new predictions. Set NODE_PATH to the CLI installation’s node_modules directory if Playwright is unavailable locally.

~~~powershell
node apps/mobile/scripts/select-model.mjs --check
node apps/mobile/scripts/generate-pwa-service-worker.mjs --check
python -m unittest discover -s ml/tests
python -m unittest discover -s scripts/testing/handwriting/audit
npm.cmd test --workspace=apps/mobile -- --maxWorkers=2 --silent
node node_modules/typescript/bin/tsc --noEmit --project apps/mobile/tsconfig.json

$archive = 'tmp/v6-structure'
$fresh = Join-Path 'tmp' ('handwriting-' + [guid]::NewGuid())
foreach ($set in 'frozen','replay','external') {
  $env:BAYA_COMMON_REPLAY = Join-Path $fresh $set
  New-Item -ItemType Directory -Path $env:BAYA_COMMON_REPLAY | Out-Null
  Copy-Item -LiteralPath "$archive/$set/common.jsonl" -Destination $env:BAYA_COMMON_REPLAY
  node scripts/testing/verify-v4.mjs
  if ($LASTEXITCODE) { throw "Replay failed for $set" }
}
Remove-Item Env:BAYA_COMMON_REPLAY
python scripts/testing/handwriting/audit/audit_metrics.py $archive $fresh
node scripts/testing/handwriting/audit/paths.mjs $fresh
python -m nbconvert --execute --inplace --to notebook output/jupyter-notebook/baya-handwriting-audit.ipynb
$env:BAYA_VERIFY_OFFLINE = '1'
node scripts/testing/verify-v4.mjs
Remove-Item Env:BAYA_VERIFY_OFFLINE
~~~

The offline check needs a matching web export. To reproduce the strict reference mismatch in a fresh shell, set `$env:BAYA_V6_ORACLE = 'tmp/v6/oracle.json'` and run `node scripts/testing/verify-v4.mjs`. For the diagnostic comparison only, the local scratch copy `tmp/recognition-audit-20261227/probe.mjs` uses the unchanged assertions with the exported spatial snapshot when given `v6-final`. With no argument it counts changed winners, topology vetoes and changed decisions separately, skipping template-specific comparisons when the winners differ. Its smaller activity sample is superseded by the complete Playwright run.

**Methods credit.** The requested scientific skills informed the analysis and presentation. See Kassis, T., Agarwal, V., He, Y., Patel, D., & Brueckner, A. M. (2026), [Scientific Agent Skills](https://doi.org/10.48550/arXiv.2609.00065). All BAYA measurements come from local project artifacts.
