# Single-line segmentation

The freehand service replays normalized points with the measured horizontal and vertical scales. It rasterizes on white at the writing surface's resolution. All segmentation variants composite transparency over white, threshold ink at grayscale below approximately 225, and use eight-connected regions. The flood-fill queue and label plane are typed arrays. Component bounds use inclusive integer pixel coordinates.

| Configuration | Grouping rule | Main failure mode |
|---|---|---|
| Centroid baseline | Process components in descending area. A smaller component (area below 55% of body) can join a body if its centroid lies in the body's horizontal span and the vertical gap fits the larger body dimension. Nearest horizontal center wins. | Detached substantial body strokes, displaced accents or closely spaced characters |
| Projection | Merge intervals that occupy overlapping or immediately adjacent columns, regardless of stroke order. | Touching characters or horizontally separate parts of a single character |
| Hybrid | Expand the body span by 18% on each side. Captured stroke IDs shared by sampled component pixels provide additional grouping evidence. | Image-only data supplies no pen ownership. Joint strokes or neighboring marks can still merge incorrectly. |

Every component is retained. Multiple candidate owners, unusually wide groups (width over 2.4× height), overlap, tiny unassigned groups, or empty input can trigger a retry. These heuristics do not detect every touching character. No variant forces a target character count. Each group is ordered by body center, cropped with a two-pixel margin, and passed through the unchanged isolated-character preprocessing. Neighbor component labels inside the rectangle are excluded. Resource bounds reject malformed images, more than eight million pixels and over 256 components.

For the preview, projection was chosen on the initial 17 synthetic validation words. It tied the image-only hybrid on boundary success and edit count and ran faster in that small comparison. The hybrid produced one more raw exact word. Neither configuration has passed an educational release gate. See `docs/verification/word-recognition/selection.json` for the recorded pilot. Left-to-right geometry, rather than time order, determines reading order.
