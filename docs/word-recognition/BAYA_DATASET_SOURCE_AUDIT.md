# Source and isolated-character audit

| Source | Images | Classes | Train / val / test | Median pixels | Median border | Padding fraction | Ink aspect | Normalized ink width |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| capture | 4410 | 63 | 3150 / 630 / 630 | 238 × 238 | 255.00 | 0.78 | 1.03 | 8.40 |
| github_kmbandillo_hw | 3698 | 55 | 2646 / 531 / 521 | 64 × 64 | 255.00 | 0.61 | 1.05 | 10.00 |
| original_baya | 432 | 9 | 304 / 59 / 69 | 238 × 238 | 255.00 | 0.76 | 1.13 | 8.39 |
| kaggle_uploaded_s_replacement | 280 | 4 | 200 / 40 / 40 | 28 × 28 | 255.00 | 0.44 | 1.00 | 13.18 |

Each of the two inventories has 4,410 images and 70 per canonical class. All source hashes were verified. Full distributions and split support are in inventory.json and source-rows.json. Padding is the area outside the tight ink box divided by image area. Width is the median doubled distance transform on the ink skeleton after training-compatible centering.

| Source | Correct / attempted | Macro precision | Macro recall | Macro F1 | Technical failures |
| --- | --- | --- | --- | --- | --- |
| capture | 625/630 | 0.993 | 0.992 | 0.992 | 0 |
| github_kmbandillo_hw | 58/521 | 0.216 | 0.105 | 0.096 | 0 |
| original_baya | 69/69 | 1.000 | 1.000 | 1.000 | 0 |
| kaggle_uploaded_s_replacement | 1/40 | 0.250 | 0.025 | 0.045 | 0 |

Macro averages include classes with positive reference support within the source. Per-class counts, modifier breakdowns, confusion matrices, source-specific galleries and train/validation/test contact sheets are in docs/verification/word-optimization. Sheets pair the source glyph with its normalized grayscale input. An empty cell means no such class in the source.

Most common errors across test rows: b → n (10), o_u → g (9), we_wi → g (9), mo_mu → n (9), no_nu → n (9), k → g (8), ge_gi → g (8), nge_ngi → g (8), bo_bu → n (8), po_pu → n (8).

GitHub entries are normalized 64-pixel handwritten images and the Kaggle replacements are 28-pixel S-family images. The capture pipeline records tablet/phone canvas samples with stroke trajectories. The original-BAYA fallback covers only nine classes. Original review_status is unreviewed. Neither a folder name nor an OCR disagreement establishes the correctness of an individual annotation.
