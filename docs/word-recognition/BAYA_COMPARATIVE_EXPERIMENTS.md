# Comparative experiments

E1/E2 read out the same oracle inference. E4/E6 read out the same projection inference. The Latin column selects the relevant output from that timed call. Duration includes computing both readings and local lookup. The oracle receives separately rendered complete glyphs, including when characters overlap in a word.

Projection was selected using the initial 17 mixed-source validation words. The expanded mixed-source test table includes the 17 pilot test words viewed after that comparison. A further table excludes them. The capture-session cohort was introduced after selection.

## Mixed-source character images

Chromium used webgpu on AMD Ryzen 7 5700U with Radeon Graphics. User agent was `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36`.

### Validation

| Configuration | Boundary success | TER | Raw exact words | Latin success | Median ms | Uncertain | Technical failures |
|---|---:|---:|---:|---:|---:|---:|---:|
| E1 oracle + default reading | Supplied | 168/240 (70.0%) | 3/85 (3.5%) | 3/85 | 137.5 | 81/85 | 0/85 |
| E2 oracle + dictionary | Supplied | 168/240 (70.0%) | 3/85 (3.5%) | 3/85 | 137.5 | 81/85 | 0/85 |
| E3 centroid | 55/85 | 203/240 (84.6%) | 1/85 (1.2%) | 1/85 | 127.3 | 75/85 | 4/85 |
| E4 projection | 70/85 | 177/240 (73.8%) | 1/85 (1.2%) | 1/85 | 122.9 | 77/85 | 1/85 |
| E5 hybrid | 70/85 | 183/240 (76.2%) | 3/85 (3.5%) | 3/85 | 121.6 | 79/85 | 0/85 |
| E6 projection + dictionary | 70/85 | 177/240 (73.8%) | 1/85 (1.2%) | 1/85 | 122.9 | 77/85 | 1/85 |

### Test

| Configuration | Boundary success | TER | Raw exact words | Latin success | Median ms | Uncertain | Technical failures |
|---|---:|---:|---:|---:|---:|---:|---:|
| E1 oracle + default reading | Supplied | 163/240 (67.9%) | 3/85 (3.5%) | 3/85 | 97.3 | 77/85 | 0/85 |
| E2 oracle + dictionary | Supplied | 163/240 (67.9%) | 3/85 (3.5%) | 3/85 | 97.3 | 77/85 | 0/85 |
| E3 centroid | 50/85 | 201/240 (83.8%) | 2/85 (2.4%) | 2/85 | 103.8 | 68/85 | 12/85 |
| E4 projection | 66/85 | 173/240 (72.1%) | 3/85 (3.5%) | 3/85 | 95.3 | 71/85 | 8/85 |
| E5 hybrid | 70/85 | 182/240 (75.8%) | 2/85 (2.4%) | 2/85 | 100.7 | 79/85 | 0/85 |
| E6 projection + dictionary | 66/85 | 173/240 (72.1%) | 3/85 (3.5%) | 3/85 | 95.3 | 71/85 | 8/85 |

### Test cases after the first 17

| Configuration | Boundary success | TER | Raw exact words | Latin success | Median ms | Uncertain | Technical failures |
|---|---:|---:|---:|---:|---:|---:|---:|
| E1 oracle + default reading | Supplied | 132/192 (68.8%) | 2/68 (2.9%) | 2/68 | 93.5 | 62/68 | 0/68 |
| E2 oracle + dictionary | Supplied | 132/192 (68.8%) | 2/68 (2.9%) | 2/68 | 93.5 | 62/68 | 0/68 |
| E3 centroid | 38/68 | 165/192 (85.9%) | 1/68 (1.5%) | 1/68 | 95.6 | 54/68 | 10/68 |
| E4 projection | 52/68 | 140/192 (72.9%) | 2/68 (2.9%) | 2/68 | 91.0 | 56/68 | 7/68 |
| E5 hybrid | 55/68 | 148/192 (77.1%) | 1/68 (1.5%) | 1/68 | 94.0 | 64/68 | 0/68 |
| E6 projection + dictionary | 52/68 | 140/192 (72.9%) | 2/68 (2.9%) | 2/68 | 91.0 | 56/68 | 7/68 |

With the confidence and segmentation gates, 1/85 correct compositions were accepted, 5 received a differing-sequence decision, and 71 received a neutral retry. The raw exact column includes correct predictions withheld by those gates.

## Deployed model capture sessions

Chromium used webgpu on AMD Ryzen 7 5700U with Radeon Graphics. User agent was `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36`.

### Validation

| Configuration | Boundary success | TER | Raw exact words | Latin success | Median ms | Uncertain | Technical failures |
|---|---:|---:|---:|---:|---:|---:|---:|
| E1 oracle + default reading | Supplied | 0/240 (0.0%) | 85/85 (100.0%) | 70/85 | 262.1 | 2/85 | 0/85 |
| E2 oracle + dictionary | Supplied | 0/240 (0.0%) | 85/85 (100.0%) | 85/85 | 262.1 | 2/85 | 0/85 |
| E3 centroid | 67/85 | 30/240 (12.5%) | 67/85 (78.8%) | 63/85 | 270.9 | 19/85 | 0/85 |
| E4 projection | 76/85 | 15/240 (6.2%) | 76/85 (89.4%) | 64/85 | 253.9 | 9/85 | 0/85 |
| E5 hybrid | 67/85 | 30/240 (12.5%) | 67/85 (78.8%) | 63/85 | 270.3 | 19/85 | 0/85 |
| E6 projection + dictionary | 76/85 | 15/240 (6.2%) | 76/85 (89.4%) | 76/85 | 253.9 | 9/85 | 0/85 |

### Test

| Configuration | Boundary success | TER | Raw exact words | Latin success | Median ms | Uncertain | Technical failures |
|---|---:|---:|---:|---:|---:|---:|---:|
| E1 oracle + default reading | Supplied | 0/240 (0.0%) | 85/85 (100.0%) | 70/85 | 257.9 | 1/85 | 0/85 |
| E2 oracle + dictionary | Supplied | 0/240 (0.0%) | 85/85 (100.0%) | 85/85 | 257.9 | 1/85 | 0/85 |
| E3 centroid | 70/85 | 23/240 (9.6%) | 70/85 (82.4%) | 65/85 | 245.7 | 17/85 | 0/85 |
| E4 projection | 75/85 | 12/240 (5.0%) | 75/85 (88.2%) | 62/85 | 256.8 | 9/85 | 0/85 |
| E5 hybrid | 70/85 | 23/240 (9.6%) | 70/85 (82.4%) | 65/85 | 246.0 | 17/85 | 0/85 |
| E6 projection + dictionary | 75/85 | 12/240 (5.0%) | 75/85 (88.2%) | 75/85 | 256.8 | 9/85 | 0/85 |

### Test cases after the first 17

| Configuration | Boundary success | TER | Raw exact words | Latin success | Median ms | Uncertain | Technical failures |
|---|---:|---:|---:|---:|---:|---:|---:|
| E1 oracle + default reading | Supplied | 0/192 (0.0%) | 68/68 (100.0%) | 56/68 | 273.8 | 1/68 | 0/68 |
| E2 oracle + dictionary | Supplied | 0/192 (0.0%) | 68/68 (100.0%) | 68/68 | 273.8 | 1/68 | 0/68 |
| E3 centroid | 55/68 | 20/192 (10.4%) | 55/68 (80.9%) | 51/68 | 253.9 | 13/68 | 0/68 |
| E4 projection | 59/68 | 11/192 (5.7%) | 59/68 (86.8%) | 49/68 | 286.4 | 7/68 | 0/68 |
| E5 hybrid | 55/68 | 20/192 (10.4%) | 55/68 (80.9%) | 51/68 | 258.9 | 13/68 | 0/68 |
| E6 projection + dictionary | 59/68 | 11/192 (5.7%) | 59/68 (86.8%) | 59/68 | 286.4 | 7/68 | 0/68 |

With the confidence and segmentation gates, 73/85 correct compositions were accepted, 3 received a differing-sequence decision, and 9 received a neutral retry. The raw exact column includes correct predictions withheld by those gates.

## Dictionary lookup

Each of ten batches ran 17,000 lookups over 17 words after one warm-up batch. Median indexed time was 4.97 ms and median enumerated time was 39.27 ms. All result sets matched. These timings exclude model inference.

## Scope

Repeated sources occur within each split. Session separation does not establish unique writers. E5 uses image cues alone on the mixed-source corpus and original transformed stroke coordinates on the capture corpus. Genuine word accuracy remains unmeasured.

## Refined preview evaluation

| Source | Configuration | Words | Raw exact | Token edits / 240 | Technical errors |
| --- | --- | --- | --- | --- | --- |
| capture | oracle | 85 | 85 | 0 | 0 |
| capture | projection | 85 | 75 | 12 | 0 |
| capture | refined | 85 | 79 | 7 | 0 |
| mixed | oracle | 85 | 3 | 163 | 0 |
| mixed | projection | 85 | 3 | 173 | 8 |
| mixed | refined | 85 | 2 | 170 | 0 |

| Source | Partition | Words | Raw exact | Token edits / reference | Default Latin exact | Candidate contains word | Accepted | Needs practice | Retry |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| capture | development | 34 | 30 | 6/96 | 25 | 30 | 29 | 1 | 4 |
| capture | regression | 85 | 79 | 7/240 | 65 | 79 | 74 | 3 | 8 |
| capture | additional | 34 | 32 | 2/96 | 28 | 32 | 31 | 0 | 3 |
| mixed | development | 34 | 2 | 68/96 | 2 | 2 | 0 | 2 | 32 |
| mixed | regression | 85 | 2 | 170/240 | 2 | 2 | 1 | 4 | 80 |
| mixed | additional | 34 | 2 | 66/96 | 2 | 2 | 0 | 1 | 33 |

C1 measures raw tokens. C2 exposes Latin readings and indexed vocabulary candidates from those tokens. C3 applies the existing confidence and ambiguity checks before exact token assessment. Development and additional partitions each contain 34 compositions per cohort. The additional compositions can reuse character source images. E1–E6 were reproduced with the original manifests and browser model. Across both cohorts, all 1,360 matched configurations retained the archived tokens and operational status.

| Source | Written length | OCR status | Words | Groups | Successful calls | Segmentation median / p95 ms | Total median / p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| capture | 2 | recognized | 33 | 64 | 64 | 1.5 / 2.6 | 239.7 / 406.0 |
| capture | 2 | uncertain | 2 | 3 | 3 | 1.2 / 1.3 | 144.0 / 199.6 |
| capture | 3 | recognized | 32 | 95 | 95 | 1.8 / 2.6 | 354.0 / 511.1 |
| capture | 3 | uncertain | 3 | 8 | 8 | 2.3 / 4.7 | 432.6 / 574.2 |
| capture | 4 | recognized | 8 | 32 | 32 | 2.7 / 3.3 | 483.4 / 644.2 |
| capture | 4 | uncertain | 2 | 8 | 8 | 3.8 / 4.6 | 633.0 / 685.7 |
| capture | 5 | recognized | 4 | 20 | 20 | 4.1 / 4.6 | 707.1 / 951.4 |
| capture | 5 | uncertain | 1 | 4 | 4 | 3.7 / 3.7 | 715.2 / 715.2 |
| mixed | 2 | recognized | 3 | 6 | 6 | 1.2 / 1.2 | 166.3 / 328.5 |
| mixed | 2 | uncertain | 32 | 69 | 66 | 1.1 / 1.7 | 151.8 / 300.3 |
| mixed | 3 | recognized | 2 | 6 | 6 | 1.5 / 1.7 | 257.8 / 321.7 |
| mixed | 3 | uncertain | 33 | 102 | 99 | 1.8 / 2.5 | 222.7 / 464.0 |
| mixed | 4 | uncertain | 10 | 44 | 41 | 2.3 / 2.7 | 324.5 / 451.9 |
| mixed | 5 | uncertain | 5 | 26 | 25 | 2.7 / 4.4 | 442.3 / 648.2 |
