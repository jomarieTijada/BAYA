# BAYA V8 · BAYA_V8_Full_01

[Open the standalone notebook](../notebooks/BAYA_V8.ipynb)

The notebook is unexecuted. Start it manually in Colab with a GPU when ready. Select **Run all** and upload **New_datasets.zip**, **BAYA_INCORRECT_DATASETS.zip** and **BAYA_V8_inputs.zip**. Full training allows 150 epochs per model with patience 8. It starts in section 15. Sections 15 and 16 can take substantial time. Uploads and checkpoints stay in the temporary runtime. Automatic resume needs the same available files and an identical run identity. The last cell downloads the verified results ZIP and can be rerun separately.

## Source reconciliation

The supplied executed notebook contained cell `3be08a9106b4` and the subsequent cells. Their organization and some contracts differed from the reconstruction brief. The rebuild follows the requested order and labels the places requiring confirmation. It carries over no execution outputs or widget state.

| Sections | Preserved and checked | Changes and assumptions |
|---|---|---|
| 01–03 | Exact label and display order, shared D/R forms, 60 outputs, rendering constants, seed, optimizer settings, 150 epochs, build identifier, manual uploads and GPU default | Added threadpoolctl, package checks, numeric run suffix handling, and a separate reconstruction revision in the resume identity. All three experimental flags are off. |
| 04–10 | Inventory, review bindings, session grouping, graph and raster checks, transformations, mark evidence, multiscale structure and SSIM | Added empty-mask and zero-direction guards, dynamic sheet height and raw counts. The optional reflect border also propagates to the exported reference runtime. |
| 11–14 | ResNet-18 heads, normalized embeddings, template selection, distinct-group pairs, squared positive distance, unsquared negative margin, masked losses, optimizer and checkpoint fields | The written prompt loss specifies a weighted mean. It divides by the sum of importance weights. The supplied implementation averaged weighted terms over the sample count. The reconstruction also keeps profile selection from mutating original rows, saves plots through figure(), and isolates checkpoint loading for tests. |
| 15–16 | Three requested development folds, no V7A teacher in folds, training-only mining, B/C and optional focal and modifier trials, reference selection and controls | The final invocation is marked for verification against the specified cell ID. It binds the requested stats, trial_results and val_controls variables. |
| 17–18 | Reused the supplied comparison functions and evaluation metrics | Reconstructed the validation grid, utility, complexity penalty, selection lock and test report reuse. The saved bank and profile digests are checked before scoring. The real and generated slices have separate denominators. |
| 19–20 | Fixed FP32 input, ONNX opset 17, three outputs, direct FlatBuffer lowering | Host timing procedure and exporter fallback are marked for confirmation. The output names are logits, embedding and validity. LiteRT performs inference. If optional tooling is absent, the notebook reports ONNX-only status. A broken conversion stops packaging. |
| 21–22 | Validation probes, runtime evidence checks, SHA-256 manifests, local ZIP and standalone download cell | The sample selection, numeric tolerances, manifest format and archive layout remain marked for confirmation. The archive omits private/ but contains handwriting templates and pseudonymous reports. Keep it private. |

## Verification without training

The separate CPU test blocks backpropagation and optimizer updates. Its replacement for fit creates independent untrained models and tests the actual checkpoint serialization and restore functions. It exercises the scoring and export paths on generated inputs. No learned weights from this test are distributed. The separate contract check reads the original companion and uses fixed logits to verify the loss formulas.

| Check | Result |
|---|---|
| Jupyter schema, compilation and AST | nbformat 4.5, 22 sections, 36 code cells, zero saved outputs |
| Synthetic input and leakage checks | 15 + 6 nested ZIPs, 4,425 + 1,770 retained rows, no usable group or hash crossed a split |
| Preprocessing and model contract | Reversal, scale and offset assertion passed. Input [1, 3, 160, 160], outputs [1, 60], [1, 64], [1, 1] |
| Restore and reference checks | Empty training history restored atomically with matching weights. All 236 embeddings were unit length. |
| FP32 parity across 118 synthetic validation probes | Maximum absolute error across the three heads was 0.00000263 or less for ONNX and 0.00000346 or less for TFLite |
| Package | 252 model files and 284 checksummed archive entries verified. No private/ members. |
| Upload and download | Simulated Colab callbacks handled separate upload selections, a browser copy suffix, the three original ZIP hashes and the final download call. |
| Missing conversion tool | With the FlatBuffer schema package unavailable, the test generated ONNX and recorded the TFLite export as unavailable. |

These checks establish file and execution contracts. No optimizer steps, real-data evaluation, full cross-validation, live GPU session or browser download were run for this rebuild. Model accuracy and device performance are unmeasured.

## Local reproducibility

The notebook is self-contained. For maintainers, the following commands rebuild it and run the inference-only checks from the repository root. The builder uses the supplied original V8 filename from Downloads or accepts its path as the first argument. The contract check expects the three ZIPs in Downloads.

```powershell
python ml/v8_rebuild/make.py
python ml/v8_rebuild/check_contracts.py
python ml/v8_rebuild/verify_no_training.py
```

The source notebook SHA-256 is `653883126e7831f6d6d2a5a032d242990dcbc03ad3ec3bdfe83ea31f0bc39422`. The delivered notebook SHA-256 is `17df20df6dd8cc3ee6e3175e39948df7e9516c37e06592e58ac779e97c209438`.
