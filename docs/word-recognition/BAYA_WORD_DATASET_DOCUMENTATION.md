# Word data and reproduction

Every evaluated word was composed synthetically. A unit source may itself be a handwritten character. No participant was asked to write a complete word.

| Source | Synthetic words | Development / validation / test | Geometry |
|---|---:|---|---|
| BAYA_DATASETS_1.1, mixed-provenance character images | 2,040 | 1,020 / 510 / 510 | Character boxes and isolated crops |
| Capture archive matched to the deployed ResNet18 manifest | 680 | 340 / 170 / 170 | Boxes, crops, transformed original strokes and capture sessions |

The generator chooses whole labeled glyphs for existing curriculum spellings, rotates within ±4°, rescales proportionally to a 45–75 pixel maximum dimension, and varies spacing and vertical alignment. Every fifth composition permits negative spacing. Base and mark move together. The same transform applies to paired stroke coordinates. Grouping receives shuffled pen strokes without character IDs. The manifest records the PNG, actual tokens, half-open pixel boxes, source hash, oracle crop, split and sample seed. Each 85-word validation/test comparison covers all 17 words five times. No network was retrained.

The mixed-source manifest supplies class, split, source hash, image hash and fingerprint. Rows with cross-split collisions on these keys were excluded, along with exact image hash matches against the deployed network's training or validation images. The second corpus verifies every input against the deployed 4,410-entry manifest and preserves its capture-session splits. Both generated sets have zero shared source-image hashes across splits. Repetition within splits, unrecognized near duplicates and shared writers remain possible.

## Reproduce in PowerShell

Run at the repository root. Python uses Pillow for the corpus and NumPy, OpenCV and scikit-image for the synthetic pointer fixtures. The browser harness uses installed Node dependencies and local Chrome.

```powershell
$sourceDir = Join-Path $env:USERPROFILE 'Downloads/BAYA_DATASETS_1.1'
$modelManifest = Join-Path $env:USERPROFILE 'Downloads/BAYA_ResNet18_AutoSpatial/manifest.csv'
$archive = Join-Path $env:USERPROFILE 'Downloads/BAYA_DATASET.zip'
$mixedWords = Join-Path $env:TEMP 'baya-synthetic-596'
$captureWords = Join-Path $env:TEMP 'baya-word-paired-596'
python experiments/word-recognition/generate.py $sourceDir $modelManifest $mixedWords
python experiments/word-recognition/generate.py $archive $modelManifest $captureWords --count 680
python experiments/word-recognition/qa_strokes.py $mixedWords
python experiments/word-recognition/qa_strokes.py $captureWords
$env:EXPO_PUBLIC_BAYA_WORD_PREVIEW = '1'
npm.cmd run export:web --workspace mobile
node experiments/word-recognition/browser.mjs $mixedWords
$env:BAYA_WORD_OUTPUT = 'docs/verification/word-recognition/capture-compositions'
node experiments/word-recognition/browser.mjs $captureWords benchmark
python experiments/word-recognition/report.py
```

Use `BAYA_WORD_CASES` for per-split benchmark size. Use `BAYA_FORCE_WASM=1` and a separate `BAYA_WORD_OUTPUT` to exercise that backend. Learner practice requires completion of the four existing modules. The browser harness sets up prerequisites on an isolated localhost origin.

## Genuine handwriting protocol

Label the actual writing separately from its prompt. Have reviewers annotate bounds and modifier ownership before inference. Keep each pseudonymous writer in one split. Keep consent records and original handwriting in approved private storage. This evaluation is pending.

For authorized evaluation, put `manifest.json` and de-identified PNGs in a private directory. Each row needs an image basename, `word` for the actual Latin reading, ordered ground-truth IDs in `tokens`, separate `promptedTokens`, and a `validation` or `test` split. Optional `units` carry half-open boxes and isolated crop basenames in `oracle`. Optional `strokes` are normalized to the image. Missing bounds leave segmentation accuracy unavailable. Set `BAYA_WORD_OUTPUT` to a private location and call `node experiments/word-recognition/browser.mjs <private-input> genuine`. Compare OCR against actual writing and educational decisions against prompts.
