# BAYA V7 research workflow

**No reviewed V7 checkpoint exists.** The local export contained zero adjudicated records. All 59 classes lacked the required training coverage. The notebook ran through its blocked path. No learner data were fitted, no mobile asset was replaced and there is no V7 accuracy estimate.

## Reproduce the checks

Run from the repository root. The verified environment used Windows Python 3.12, torch 2.13.0+cpu, torchvision 0.28.0+cpu, numpy 2.5.1, scikit-learn 1.9.0, scikit-image 0.26.0, OpenCV 4.14.0, Pillow 13.0.0, ONNX 1.23.2, ONNX Runtime 1.31.1, ipykernel 7.3.0, nbformat, nbconvert, pandas 3.0.5, Jinja2 3.1.6 and matplotlib 3.11.1. Capture uses installed Chrome, Node 22.20.0, workspace esbuild 0.25.12 and Playwright 1.67.0-alpha-2026-12-17. If Playwright is already resolvable, omit the first two commands. The optional installation below stays in the ignored scratch folder.

```powershell
npm install --prefix tmp/baya-v7/browser --no-save --package-lock=false playwright@1.67.0-alpha-2026-12-17
$env:NODE_PATH = (Resolve-Path tmp/baya-v7/browser/node_modules).Path
$env:BAYA_V7_CHROME = "1"
$env:BAYA_V7_SMOKE = "1"
python -m unittest discover -s ml/v7 -v
python -m nbconvert --execute --inplace --to notebook --ExecutePreprocessor.timeout=180 ml/notebooks/BAYA_V7_reviewed.ipynb
```

The browser fixture checks an isolated tap and pen variation against the app modules. The CPU smoke test uses random arrays and artificial test targets in a disposable directory. It runs one epoch, reloads the chosen weights and checks two ONNX cases. This only checks software behavior. The pinned PyTorch TorchScript exporter emits a deprecation warning. Revalidate output names, decisions and numerical parity before changing exporters.

## Data gate

1. Complete the local review workflow under `ml/review`. Keep `queue.json`, `votes.jsonl`, `writers.json`, `images/` and `adjudicated.json` together under `tmp/baya-review/`. Regenerate the export with `python -m ml.review.review --export`. The workflow reconciles the export against votes, the queue and writer mapping. It checks PNG integrity, path coordinates, aliases, modifier consistency for valid samples, duplicate samples, identical paths, identical normalized ink and writer separation. Human custody must establish identity, expertise and agreement between the displayed drawing and its vectors.
2. Exclude ambiguous or flagged drawings, preserve diagnostic status and seek additional unambiguous negatives if missing. Recognizable defects keep their observed identity with validity zero. Unrelated inputs use `no_class`, defect `unrelated`, modifier `not_applicable` and validity zero. A prompt mismatch alone is insufficient evidence of a structural defect. Each vote must include the review tool’s digest of the exact image reference, vector geometry, prompt, sample, session, participant and partition. Changed assignments require fresh review. Codes that differ only in capitalization represent one identity.
3. Require four distinct training writers with a valid example per known class and one validation writer per class. Each development split also needs recognizable defects and unrelated inputs. These minimums exercise the pipeline and cannot establish adequate precision for release. Audit independent writer counts by defect and class separately.
4. Have the custodian reserve a new cohort before fitting. Store only its unique writer codes as a JSON array in `tmp/baya-review/reserved-writers.json`. Use the same alias registry as the review process. The fitter checks overlap against registered writers without opening final samples. Previously examined external and regression cohorts remain diagnostic.
5. Compare V6 inputs before enabling fitting. If residual errors justify a separate candidate, open `ml/notebooks/BAYA_V7_reviewed.ipynb`, set `FIT=True` and choose a new private run folder. Run the notebook interactively with no cell timeout for fitting. Each run refuses an existing destination. Do not commit output cells from private experiments.

## Training and interpretation

The baseline trains ResNet18 from seed with no V6 initialization. Each epoch shuffles originals and draws one rendering per training sample. Validation always uses the unmodified capture. CPU execution uses deterministic PyTorch operations and two threads. Record the same source, browser, hardware, seed and library versions for each comparison. The configuration hashes the manifest, ordered renderings, relevant source files and reserved codes.

The renderer bundles the actual V6 capture and preprocessing code in memory, validates the active collector profile and checks 7.2 pen units and 123.4 path extent. It sends only vectors and geometry to isolated Chrome with page requests blocked. The optional augmentation arm tests pen factors 0.9 and 1.1 and a bounded area-preserving affine edit with horizontal scale 0.96–1.04 and shear up to 0.05. These are experimental proposals. Screen for clipping and changes in component, hole, endpoint and junction counts. This screen cannot establish semantic validity. Keep augmentation disabled until training-only inspections support the ranges. Arbitrary pen lifts, local curvature changes and retracing are excluded from automatic positive labels.

The optional metric arm uses reviewed same-class, different-writer positive pairs and same-label defects or reviewed same-base alternative forms as negatives. It creates a private four-template bank per known class using an embedding central exemplar then greedy cosine diversity from different training writers. It cannot establish that reference matching helps. Evaluate that decision separately on validation with coherent same-reference gates. The baseline emits a compatibility embedding with no metric loss and must never use it for scoring.

Select the first minimum of validation cross entropy plus binary loss averaged equally across writers. `history.json` records every epoch, including training losses and full validation reports. The notebook inspects the selected 60-label confusion matrix, support, precision, recall, F1, top-1, top-3 and defect-specific acceptance. Correct valid recognition requires the observed class. All known-class admissions from invalid inputs count against safety. Report missing denominators separately. The fixed research validity cutoff of 0.50 has no standing as an app threshold. The raw OCR floor remains 0.80.

## Conversion and release boundary

`baya-v7-research-onnx-1` uses float32 NCHW `image[1,3,160,160]` and the V6 class order. Outputs are `class_logits[1,60]`, `embedding[1,64]` and `validity_logit[1,1]`. The opset-17 export must pass ONNX verification, CPU Runtime inference for every validation original, absolute head error ≤ 0.0001 and unchanged top class, OCR-floor and validity decisions. `result.json` is written only after conversion checks pass and always records `deployable=false`. A partial directory is an interrupted experiment.

The mobile runtime requires LiteRT. Keep the current V6 selection. Any future candidate needs target conversion checks, physical-device latency and offline memory testing, calibrated same-reference policies, locked independent evaluation with writer-clustered uncertainty and verified rollback. The research workflow has no app activation path.
