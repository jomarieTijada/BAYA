# ResNet18 spatial V2 handwriting review

The two supplied LiteRT files match the original Complete Retraining Candidate export by SHA-256. The matching training notebook is BAYA_Complete_ResNet18_Geometric_NLP_Retraining.ipynb. The spatial-only notebook at the project root describes a different experiment.

## Release decision

The export explicitly sets approved_for_production to false. Chromium reproduced the notebook's aggregate result on the original 630 held-out positive drawings. Recognition alone found the intended class in 628. Adding validity and target geometry accepted 165, so using this policy for grades would reject 465 positive samples. The notebook also reports 17 accepted cases among 3,899 constructed negatives. Writer independence and independent review of the source labels are unverified. Training templates and synthetic words cannot establish performance on new writers or naturally written words.

Learner lessons, checkpoints, activities and word practice use the existing production release. The candidate runs in an opt-in, read-only review screen using the same handwriting canvas, capture, preprocessing and word segmentation. It has no access to reward or progress write paths.

## Run the review

From apps/mobile in PowerShell, run the following and open /debug/handwriting-review on the printed local web address.

```powershell
$env:EXPO_PUBLIC_BAYA_V2_REVIEW = '1'
npx expo start --web --localhost
```

Enter a class ID from labels.json, for example be_bi. Draw on the existing canvas and choose **Check character**. For a word, choose **Read word**. The word reader reports the independently recognized sequence and uses brackets for class IDs whose glyph mapping is missing from the provisional lexicon. It provides no word-level grade.

## Inference and decision

1. Reject insufficient canvas input, composite transparency over white, detect ink below grayscale 225, and center all ink with the notebook's 1.34 square margin. The image retains its aspect ratio and detached marks. Normalize the 160 × 160 image with the RGB statistics in preprocessing.json and supply a single NCHW float32 tensor to both networks.
2. Decode class, base and modifier logits with the candidate label order. Retain the normalized XY estimate for supported marks and the body box. The locations were trained on pseudo-labels. Feedback avoids inferring missing strokes or diagnosing placement from these coordinates.
3. Apply sigmoid to the separate validity logit and compare with its calibrated 0.005 threshold. This score and the recognition softmax have different meanings. Compare the independently recognized class with the expected character only after inference.
4. Compare the learner ink mask with the expected class references. Use Euclidean distances, the original five alignments, the highest harmonic mean of precision and coverage, and then lowest symmetric Chamfer distance to break ties. Measure the largest unmatched 8-connected component as a fraction of learner ink. Apply the four limits from geometry_policy.json. A weak or inconclusive result gives a neutral retry.
5. Reuse local WASM and two lazy-loaded sessions. The two models consume about 85.5 MiB on disk together. Submissions execute in sequence and reuse prepared input. The current target's reference fields stay in memory. The release has no Siamese head, reference embeddings or SSIM policy.

## Files

The following supplied items moved from the project root into ml/models/resnet18-spatial-v2. No model was removed or overwritten.

```text
ml/models/resnet18-spatial-v2/
  BAYA_ResNet18_spatial.tflite
  BAYA_ResNet18_validity.tflite
  labels.json
  preprocessing.json
  geometry_policy.json
  word_lexicon_provisional.json
  reference_templates/<class>/00.png … 04.png
  evidence/
    RELEASE_STATUS.json
    combined_comparison.csv
    tflite_conversion_check.json
    validity_conversion_check.json
    validity_evaluation.json
```

The five evidence files were copied from the hash-matched original export. There are 315 reference PNGs across 63 classes. The production static directory holds only the active release. Private attempts, checkpoints, manifests and evaluation case rows stay outside the app.

| Change | Files |
|---|---|
| Shared preprocessing, output decoding, runtime reuse | apps/mobile/ml/bayaPreprocessing.ts, bayaOutputs.ts, bayaModel.web.ts |
| Opt-in local serving | apps/mobile/metro.config.js |
| New development route and screen | apps/mobile/app/debug/handwriting-review.tsx, apps/mobile/components/debug/HandwritingReview.tsx |
| New candidate runtime and geometry | experiments/spatial-v2/assessment.ts, geometry.ts |
| New verification and documentation | experiments/spatial-v2/verify-browser.mjs, verify_parity.py, verify_heldout.py, README.md |

## Verification

Run these from the project root. Python parity checks use NumPy, Pillow, SciPy, OpenCV and the Python LiteRT interpreter in a research environment. The mobile app gains no dependency.

```powershell
node experiments/spatial-v2/verify-browser.mjs .codex-tmp/v2-browser.json
python experiments/spatial-v2/verify_parity.py .codex-tmp/v2-browser.json
python experiments/spatial-v2/verify_heldout.py <original-dataset.zip> <release-manifest.csv>
```

Chromium and physical Android Chrome recognized all 63 training-reference examples and read the synthetic two-character word ama. The verifier checks blank input, target independence, session reuse, recovery from a missing model, and an offline repeat after warming the required assets. The desktop test also checks a half-erased modified character. A Python comparison verified class, base, modifier, spatial outputs, validity and reference selection/metrics against the LiteRT and notebook equations on all 63 references. The supplied conversion reports separately cover PyTorch parity on 12 spatial samples and 20 validity samples.

A physical Android Chrome test does not establish a native React Native runtime. The research screen requires its local server for a cold start or uncached templates. The production PWA's own offline asset list excludes this release.
