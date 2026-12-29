# Application recognition contract

## Input eligibility

The size test uses the larger physical span of the pen path, measured **before** reframing or rendering. The span must reach 10% of the shorter canvas side. The shared [extent check](../../../apps/mobile/application/characterActivities/writingInput.ts) uses the existing recognition constant and tolerates only floating-point roundoff at the boundary. This adopts the quiz scale for practice, guided boxes and freehand words. On a 400 × 200 canvas the old practice cutoff was 40 pixels and the quiz cutoff was 20. Both now admit a 30-pixel vertical path to subsequent checks. The 10% value is an input policy inherited from the app. Its accuracy on child handwriting at the boundary remains unknown.

Existing [canvas checks](../../../apps/mobile/content/writingCanvasValidation.ts) remain independent. Points must be finite and in bounds, travel must reach 0.07 in normalized coordinates and the drawing must have at least three meaningful points. Tap-only input fails. A short straight horizontal path can still fail travel on a wide screen. At 844 × 390, 39 pixels horizontally cover just 0.046 of the width. The [viewport probe](viewports.json) measures size eligibility through quizFrame separately from canvas usability. The quiz recognizer and practice both require the two checks. Tests include shifted and fractional canvases, the 9.9% and 10% boundary, a late tap and invalid coordinates. The same 59 centerline samples yielded identical combined tensor digests at four simulated viewport and pixel-density settings. This establishes raster consistency on the tested browser.

Freehand input must pass the whole-field gates. Each assigned character then has to meet the extent floor in the original geometry before recapture. The size check includes all its marks together. In a controlled test with two correctly grouped bodies, a 17-pixel unit beside a 32-pixel unit in a 200-pixel field previously reached the classifier. The new check leaves its position unresolved. A blank or rejected position prevents a complete word, dictionary output and credit. Raster-only analysis lacks the original pen geometry. See [word measurements](words.md) for composed sequences.

## Side strokes and detached marks

The [previous replay](../handwriting-audit/paths.json) recorded 12 validation and five regression practice-only original passes, all with virama. The [quiz](../../../apps/mobile/application/characterActivities/quizWriting.ts) still blocks a horizontal gap wider than one raster pen between segmented groups by default. [Practice](../../../apps/mobile/application/characterActivities/sideInk.ts) now also blocks a specific V6 case before inference. When the same horizontal gap test fires, practice checks every group against the largest. Another group must be more than one pen width to the side of the largest group and intersect its horizontal midline. A third detached dot outside the gap no longer bypasses this check. The guard skips overlapping pen paths and allows displaced upper and lower marks to reach existing validation. It can miss other types of extra ink. Its geometric rule needs independent review for unusual legitimate disconnected shapes.

The optional fourth argument `'detached-cross-v1'` is a diagnostic only. No learner screen requests it. Two groups are required, with a smaller lower-right group at most half the body's maximum dimension and no more than three pen widths away. Both final strokes must be entirely to the right of the preceding body and below its vertical midpoint, with an interior crossing. The [shared crossing check](../../../apps/mobile/application/wordRecognition/service.ts) temporarily collapses consecutive identical coordinates so repeated samples at either endpoint cannot turn a T into a cross. This applies to modifier validation, freehand words and the diagnostic. Recorded and rendered paths stay unchanged. These exploratory bounds reflect the disputed examples. They are unsuitable for claiming independent performance. The experiment only defers the early veto. The original top prediction must itself be a virama form matching the target and pass confidence, validity, structural and modifier checks. A single arm, parallel arms, wrong class, weak OCR, low validity or failed shape cannot earn credit. Retain the default quiz safeguard pending independent review of legitimate and malformed pairs.

## Learner impact and verification

The raw OCR floor remains 0.80. The decision tests exercise 0.799999 and 0.80 separately. Practice returns no attempt for invalid input or a blocked side stroke. The existing English and Filipino retry strings are used without a prediction, percentage or star. No content, model selection, historical score or persistence migration is involved.

Run from the repository root.

```powershell
npm.cmd test --workspace=apps/mobile -- --runInBand --silent recognitionContract.test.ts quizWriting.test.ts WritingPracticeScreen.recognition.test.tsx application/wordRecognition/__tests__/service.test.ts
node node_modules/typescript/bin/tsc --noEmit --project apps/mobile/tsconfig.json
```
