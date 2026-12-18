# Preprocessing ablation

The retained configuration is P0. The deployed transform composites on white, extracts luminance, uses an ink threshold of 225, centers the tight ink bounds, preserves aspect ratio and applies a 1.34 square context scale. The browser sampler follows the training affine interpolation and rounding, producing three float32 planes at 160 × 160. Eight source-spanning reference tensors agreed with the browser at every float (maximum absolute error 0). The parity check covers selected images. [Browser evidence](../verification/word-optimization/characters/character-predictions.jsonl)

| Configuration | Controlled comparison | Observed outcome |
|---|---|---|
| P1, polarity | Inspect median perimeter luminance after alpha composition on every isolated test image | 0 of 1,260 required polarity inversion |
| P2, aspect ratio | Independently rebuild isotropic square normalization from the ink bounding rectangle | Same sampled pixels as P0 in the combined P2–P4 check |
| P3, boundary centering | Calculate the half-pixel-aware center from left/top and extent | Same sampled pixels as P0 in the combined check |
| P4, padding | Calculate the training border as 17% of the larger extent on each side | All 1,260 output arrays identical to P0. P2–P4 are already implemented |
| P5, stroke width | Skeletonize, recover faint detached components and dilate with a 3-pixel elliptic kernel before normal model ingestion | More mixed-source hits and worse capture accuracy |
| P6, bounded combination | Substitute P5 only when P0 confidence is below 0.80 and P5 reaches 0.80 | Mixed development stayed at 1/34 exact and capture fell from 33 to 32/34. Requires additional inference |

| Source and split | P0 raw exact | P5 raw exact | P0 correct tokens | P5 correct tokens |
|---|---:|---:|---:|---:|
| Capture development | 33/34 | 24/34 | 95/96 | 84/96 |
| Mixed development | 1/34 | 2/34 | 30/96 | 40/96 |
| Capture regression | 85/85 | 55/85 | 240/240 | 210/240 |
| Mixed regression | 3/85 | 7/85 | 77/240 | 91/240 |

These are supplied character crops with their original word ordering. On development isolated images, capture went from 126/126 correct to 121/126, GitHub from 14/110 to 40/110, Kaggle from 0/8 to 2/8, and original BAYA fallback stayed at 18/18. The capture loss and residual mixed error rule out shipping P5 or the tested combination. P5 changes antialiasing as well as thickness, so the trial does not isolate width as the sole cause. [Paired predictions](../verification/word-optimization/ablation/character-predictions.jsonl) · [Geometry and polarity checks](../verification/word-optimization/preprocessing-invariants.json)
