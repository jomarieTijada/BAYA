# BAYA V8 fixed notebook verification

The verified [notebook](../notebooks/BAYA_V8_fixed.ipynb) has SHA-256 `f274a7e521683d482289b7d1f2614aa156722adec4b7b517c9941b47b7e05c49`. The copy delivered to Downloads has the same hash.

The local checks used CPU inference with untrained weights, synthetic records and simulated scores. No training, backpropagation or optimizer steps ran. The checks do not measure handwriting accuracy or verify a live Colab GPU session.

| Check | Result |
| --- | --- |
| Notebook | Passed schema validation and compilation. All code cells have empty outputs and execution counts. |
| Resume | Rejected incompatible checkpoints and tested automatic run numbering. Restored an untrained checkpoint. |
| Batch composition | All 812 batches in standard and hard-negative sampling had four distinct classes. |
| Calibration | Tested three folds with disjoint groups, sparse support, incomplete folds, overlap and held-out test contamination. |
| Runtime | Matched 34 shared functions. Detected deliberate drift even without access to the function source. |
| Export coverage | Required all 59 readings in both correct and incorrect cohorts. Rejected incomplete and duplicated probes. |
| Export parity | Tested 118 synthetic probes. Maximum absolute differences from PyTorch were 0.00000762 or less for ONNX and 0.00000883 or less for TFLite. |
| Packaging | Verified model files and the synthetic results ZIP. |

The existing dataset manifests support all 118 validation pairs. The validation split contains one incorrect session. With this split the notebook preselects trial C and uses out-of-fold scores from five incorrect development groups for provisional calibration. The held-out test set stays separate. If there are too few groups for that procedure, the notebook uses fixed thresholds and records the fallback.

Run `python ml/v8_rebuild/verify_fixed.py` from the project root for the targeted checks. Add `--export` for the synthetic inference and conversion suite, which requires the notebook's local export dependencies. Both paths block training updates.
