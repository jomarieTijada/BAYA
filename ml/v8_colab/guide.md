This private research bundle contains handwriting reference images and pseudonymous manifests. Keep the whole archive private. Check SHA256SUMS before loading. Keep the version, weights, references, preprocessing and policy together. The final epoch may differ from the selected best checkpoint.

## Offline inference

1. Load model/model_contract.json and labels.json. Verify the input and all three outputs by name and shape. Use model.tflite at batch size one, FP32 NCHW [1,3,160,160]. The inference graph only takes an image. No prompt is supplied to OCR.
2. Port model/reference_runtime.py exactly. Use load_bundle on the model directory. Call capture with normalized stroke paths, original canvas width and height, and optional target key. For raster-only input give PNG bytes instead. An unusable input receives no credit. A malformed vector must never fall back to a more favorable raster. Use tensor_for on the resulting uint8 ink. The model replicates grayscale input across RGB channels using the normalization in preprocessing.json.
3. Feed the three unbatched outputs in contract order to assess alongside the same capture. Softmax on raw logits drives identity and the 0.80 cutoff. Temperature changes only reported confidence. Apply sigmoid once to the validity logit. Embeddings are already unit normalized. The training auxiliary losses require no runtime head.
4. Match the predicted class against its four black-on-white templates. Use one coherent reference for the final similarity, curvature, topology and local checks. Preserve all global and modifier gates and abstentions. Only the literal accepted outcome earns credit. Expose other outcomes as feedback. Do not silently use an older app policy with V8.
5. Verify float values, preprocessing masks, stage outcomes and latency on target Android and iOS devices before any release. The Python implementation requires NumPy, Pillow, OpenCV, SciPy and scikit-image. The notebook captures exact host versions. Host timings do not establish phone latency.

## Reading the results

See reports/evaluation_report.json, ablation_validation.json, *_classes.csv, *_confusion.csv, *_learning.csv, supplementary_similarity.json and tflite_conversion_check.json. Dataset intent is a proxy where reviewed truth is absent. Report independent samples separately. One negative evaluation session cannot support a between-session interval. Do not infer a verified false-acceptance rate from cohort intent. No production bundle was modified.
