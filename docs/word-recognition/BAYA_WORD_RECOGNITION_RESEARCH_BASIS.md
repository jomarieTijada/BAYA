# Research basis and model audit

| Research method | Reference | BAYA implementation | Adaptation | Verification |
|---|---|---|---|---|
| Identify ink regions, use horizontal proximity to associate a detached accent, recompute its enclosing box, then order characters | Pino et al., e596, Fig. 4 and Algorithm 2 | `segment` and `cropGroup` | Eight-connected pixel regions and a relative body-width threshold on a single line of digital ink | Component fixtures, annotated synthetic cases and browser comparison |
| Generate plausible readings and check each against a dictionary | e596, Algorithm 1 | `reconstruct` and `indexWords` | Index the stored written sequence directly and cap the display of unfiltered readings | Ambiguity tests and browser lookup comparison |
| Isolate a character before classification and preserve diacritic location | Pino et al., e360, proposed system | `recognizeCharacter` | Classify the combined crop with the deployed spatial ResNet18. Upper/lower position stays in the image | Production LiteRT browser runs |
| Display transliteration and preserve image evidence for inspection | MaBaybay-OCR, §2 and Algorithm 0 | Word feedback, QA-only component visualization | One horizontal word on light paper, local dictionary, independent exact token scoring | UI screenshots and per-attempt records |

The primary study assembled 1,000 distinct web-sourced word images and a dictionary containing 74,490 entries. Its system assumes a dark main body larger than its accent, a detached accent horizontally aligned with its body, and separation between adjacent characters. Overlapping strokes, dot-size variation, accidental marks and displaced kudlit undermine these assumptions. Its published 97.9% result describes that experiment. BAYA’s experiments use different inputs and a different classifier. [Word recognition paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC8237339/)

The supporting character study normalized isolated symbols and used separate SVM decisions for scripts, characters and accents. Its diacritic reasoning uses shape and relative vertical position. A combined 63-class decision retains information about the modifier without deploying a second accent classifier. [Character recognition paper](https://doi.org/10.7717/peerj-cs.360)

MaBaybay-OCR supports Baybayin-only and mixed-script images, both ink polarities and block-level detection. Its GUI shows detected regions and possible Latin outputs. BAYA’s writing surface supplies a known script, polarity and line count. Mixed-script detection and MATLAB integration would add work outside this activity. [Author-uploaded paper](https://www.researchgate.net/publication/388528228_MaBaybay-OCR_A_Matlab-based_Baybayin_optical_character_recognition_package)

The authors’ MaBaybay, word OCR, character OCR, binary character and word-image GitHub repositories declare GPL-3.0. The MaBaybay repository contains a corpus, algorithms and 20 sample images, with large executables in Releases. Repository licensing alone cannot establish rights to every third-party source image or consent for educational research. No research code, corpus or external paper dataset was incorporated into the application. [Package repository](https://github.com/rbp0803/MaBaybay-OCR) · [Word images](https://github.com/rbp0803/Baybayin-Word-Images) · [Character data](https://github.com/rbp0803/Baybayin-and-Latin-Binary-Images-in-.mat-Format)

## Deployed contract

The SHA-256 of the shipped TFLite file is `7d96d8461ce35ad91505b05f8ed381d480749ad3277b7eff83bcea41216a8e65`. The active manifest and browser metadata checks specify one unquantized float32 input, `args_0`, NCHW [1,3,160,160]. Input is composited on white, centered around all ink with a 1.34 padding factor, and ImageNet-normalized by channel. The spatial model consumes RGB-format data with the preprocessor’s grayscale value replicated into each channel before normalization.

| Logical output | Export name | Float32 shape | Meaning |
|---|---|---|---|
| class_logits | output_0 | [1,63] | Softmax and top-one model class |
| base_logits | output_1 | [1,18] | Diagnostic base |
| modifier_logits | output_2 | [1,5] | Diagnostic modifier |
| kudlit_xy | output_3 | [1,2] | Normalized point for applicable modifiers |
| body_bbox | output_4 | [1,4] | Normalized box within this character crop |

The runtime matches names to tensors and serializes use of the cached model. Spatial coordinates were learned from automated pseudo-labels in the centered input frame. They provide diagnostics for an isolated character. Every word path supplies individual crops. Review the training notebook at repository root, the conversion parity record under `docs/ml/resnet18-spatial-v1`, the active manifest and the web model loader under `apps/mobile/ml`.

## Application audit

The current learner writing surface uses React Native SVG paths and normalized pointer data in `WritingCanvas`. The installed Skia dependency does not identify the active capture path. Guided input reuses `captureWritingRgba`; freehand input rasterizes strokes at the measured writing-area dimensions. Character mastery, question banks, similarity scoring, reward ledger and cloud backup contracts remain separate from the local word-preview attempt table. The database uses the project's Expo SQLite connection and migrations. The generated service worker caches the app bundle, integrity-checked model and LiteRT runtime.
