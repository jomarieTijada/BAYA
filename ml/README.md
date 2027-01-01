# BAYA machine learning

The private [V8 integration](../docs/implementation/BAYA_V8_INTEGRATION.md#fresh-checkout) uses the fixed_02 export. Local and Netlify builds use the selection in `apps/mobile/ml/bayaActiveModel.json` and require the corresponding model files. Two successful learner trials establish mastery.

- research/notebooks: original root research notebooks, including BAYA_ResNet18.ipynb.
- research/models: original Keras training checkpoints, including BAYA_ResNet18_1.0.keras.
- ml/training: retained historical BiLSTM notebooks.
- ml/deployment/onnx: Python inspection/export tools and local generated parity evidence.
- ml/rollback: legacy runtime models and metadata, excluded from deployment.
- ml/preprocessing, ml/scripts, ml/tests: collected-stroke validation and dataset auditing.
- [ml/review](review/README.md) opens the current handwriting auditor with `python -m ml.review.review --curator`.

From the repository root:

~~~powershell
python -m unittest discover -s ml/tests -v
python -m ml.scripts.audit_device_independence path/to/BAYA_dataset.zip
~~~

Selected notebooks are versioned under `ml/notebooks/`. Keep private datasets, checkpoints and export archives backed up separately. Historical reports describe the model selected at the time.
