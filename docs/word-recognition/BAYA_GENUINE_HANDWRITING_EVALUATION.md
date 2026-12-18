# Genuine word pilot

**Status: pending authorized data.** Zero genuine writers, zero genuine word images and zero sample exclusions. The synthetic controls, vector guides and assembled character images have no genuine word accuracy estimate. No collection or external contact was undertaken.

## Adult engineering protocol

1. Obtain project permission, informed adult agreement, retention terms and a private storage location. Use random writer and image IDs. Keep consent records and the identity key outside the image directory. Record actual enrolled and excluded counts with reasons.
2. Aim for 5–10 adult volunteers and 15–20 supported words each, plus deliberately different responses. Balance two, three and four-or-more written units, repeats, upper/lower and mixed kudlit, supported cancellation, uneven spacing, and naturally late marks. Capture a continuous unsegmented line and optional normalized strokes in original order. Do not coach glyph shapes to match the classifier.
3. Save the displayed prompt separately. Two reviewers independently transcribe visible units while blinded to OCR. Resolve disagreements or mark the attempt indeterminate. Record accepted conventions, variant and exclusion reasons. Retain imperfect or unexpected responses. When possible, annotate character boundaries, modifier ownership and stroke timing.
4. Assign all samples from one writer to one partition. Freeze the test partition before inspecting its predictions. Keep a local manifest of the writer partition and independent written annotations. The browser consumes a JSON array in `manifest.json` and basename PNGs alongside it. For example, the structure below describes a deliberate MATA response to a BATA prompt. It is a schema example only.

```json
[{"split":"test","image":"sample-001.png","word":"mata","tokens":["ma","ta"],"promptedTokens":["ba","ta"],"strokes":[]}]
```

5. From the repository root, point the harness at the private input and private output. Set the per-split limit to cover the actual pilot inventory. The refined production service receives only pixels and strokes. Evaluation compares raw output with written units separately from grading against the prompted units. Optional reviewer-supplied oracle cutouts permit an oracle comparison.

```powershell
$env:BAYA_WORD_OUTPUT = 'C:\private\baya-pilot\results'
$env:BAYA_WORD_CASES = '1000'
node experiments/word-recognition/browser.mjs 'C:\private\baya-pilot\samples' genuine
```

6. Report counts and accuracy by writer and condition, exact words, token edits, false acceptance, explicit rejection, neutral retries, latency and exclusions. Suppress identifying images in shared results. A synthetic fixture exercised the private runner including its refined configuration and separate assessment output. [Runner smoke result](../verification/word-optimization/pilot-fixture/benchmark.json)

Formal Grade 3 evaluation requires separate guardian, school and institutional authorization as applicable, a validated word inventory, scoring rules and reviewed learner feedback. No physical Android device was attached during this evaluation.
