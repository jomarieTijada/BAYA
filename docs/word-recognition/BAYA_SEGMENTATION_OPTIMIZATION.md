# Segmentation optimization

| Development source | Centroid B1 | Projection B2 | Adaptive B3 | Graph B4 | Hybrid B5 | Refined B6 |
| --- | --- | --- | --- | --- | --- | --- |
| capture | 141 | 155 | 156 | 163 | 141 | 163 |
| mixed | 117 | 131 | 133 | 136 | 139 | 136 |

Each cell counts words with all ordered boxes at intersection-over-union (IoU) ≥ 0.5 among the first 170 training compositions per cohort. B3 tests one valley split on a wide group. B4 tests spatial attachment on refined groups. These two candidates were compared on geometry only. B5 uses stroke ownership where supplied. B6 adds no model calls to score candidate partitions. It separates shallow horizontal overlaps under 18% of the narrower body when vertical overlap exceeds 40% and area ratio exceeds 15%. After projection, a group under 12% of the maximum area can attach to a unique vertically separated anchor within 0.6 body heights and 0.22 body widths of its horizontal span. Multiple anchors trigger uncertainty. This sizing rule can still attach stray ink.

| Source | Exact count / 85 | Ordered boxes / 85 | Grouping precision | Grouping recall | Mean matched IoU | Degenerate / groups |
| --- | --- | --- | --- | --- | --- | --- |
| capture | 79 | 79 | 232/234 | 232/240 | 0.992 | 0/234 |
| mixed | 69 | 69 | 235/253 | 235/240 | 0.986 | 10/253 |

Matching uses exclusive right/bottom edges for reference boxes. Group precision and recall use descending IoU with one-to-one assignment at 0.5. Ordered success also requires the correct count. The mean excludes unmatched boxes. Component IDs and crop indices retain original order. A group one pixel wide or high bypasses inference and causes a neutral result. Other classifiable groups retain their predictions.

| Prior technical failure | Current decision | Reasons |
| --- | --- | --- |
| mixed-word-00007.png | uncertain | isolated-mark, degenerate-crop |
| mixed-word-00079.png | uncertain | isolated-mark, degenerate-crop |
| mixed-word-00131.png | uncertain | isolated-mark, degenerate-crop |
| mixed-word-00147.png | uncertain |  |
| mixed-word-00231.png | uncertain | isolated-mark, degenerate-crop |
| mixed-word-00247.png | uncertain | isolated-mark, degenerate-crop |
| mixed-word-00255.png | uncertain | isolated-mark, degenerate-crop |
| mixed-word-00323.png | uncertain | isolated-mark, degenerate-crop |

For mark-bearing classes, an isolated-component ownership proxy counts small, vertically separated components lying wholly within a unique reference unit. The matched component and largest body must belong to the same predicted group. Results were mixed 20/34, capture 56/59. Joined strokes, ambiguous overlapping boxes and indistinguishable body fragments limit interpretation. Independent human modifier annotations are pending.
