# BAYA word handwriting recognition and assessment plan

13 December 2026 · Architecture proposal for the current working tree · Web/PWA

**Recommendation.** Keep word activities disabled. Start with guided fields and preserve the shared V4 decision for each written unit. For continuous writing, use the word raster to locate units and the original strokes to reconstruct each unambiguous unit at V4 capture quality. Check that this preserves both valid variations and genuine faults before opening freehand practice. Enable scored quizzes last.

The largest observed failure in the small development replay was **how freehand ink reaches V4**. With the same segmentation and model, direct raster crops yielded 0/17 exact sequences and recapturing assigned strokes yielded 16/17. A shape veto still prevented one exact sequence from passing. These are synthetic training compositions and a diagnostic experiment. They provide no estimate of learner accuracy or safety against invalid handwriting.

## 1. What exists

Paths in this plan are relative to the repository root or to `apps/mobile/` where indicated. The working tree includes untracked word modules and changes to V4. A checkout of the branch alone may differ.

| Area | Observed implementation and reuse |
|---|---|
| Activities | [Character questions](../../apps/mobile/content/characterActivities/questions.json) include 25 handwriting prompts. GABI asks for GA only. [QuestionScreen](../../apps/mobile/components/learner/characterActivities/QuestionScreen.tsx#L54) supplies the expected glyph for shape comparison. [Assessment](../../apps/mobile/modules/characterActivities/assessment.ts#L38) grades one prediction. Preserve these activities. |
| Word preview | [practice.ts](../../apps/mobile/modules/wordRecognition/practice.ts#L12) hard-disables practice. The [draft screen](../../experiments/word-recognition/draft/word-practice.tsx.draft) has guided boxes, one continuous canvas, history and cancellation. No active whole-word learner route or quiz answer type was found. [Migration 009](../../apps/mobile/database/migrations/009_word_practice.sql) already supports learner-scoped local evidence. |
| Capture | [WritingCanvas](../../apps/mobile/components/learner/writing/WritingCanvas.tsx#L20) records normalized points, optional times, pointer events and layout. The hint image is separate. [writingEngine](../../apps/mobile/content/writingEngine.ts) limits and spaces samples. [writingCanvasValidation](../../apps/mobile/content/writingCanvasValidation.ts) checks geometry, count, travel, extent and time. Use these inputs, never screenshots containing hints or decorations. |
| Segmentation | [segmentation.ts](../../apps/mobile/modules/wordRecognition/segmentation.ts#L16) labels 8-connected ink, groups it, sorts by body center, records reasons and masks adjacent groups during cropping. It has centroid, projection, hybrid and refined methods. [service.ts](../../apps/mobile/modules/wordRecognition/service.ts#L53) preserves box, member and prediction indices, including null indices for skipped crops. No expected count is passed. |
| Shared V4 | [recognizePrepared](../../apps/mobile/ml/writingRecognition.ts#L235) uses the [queued LiteRT session](../../apps/mobile/ml/bayaModel.web.ts), validates probabilities and compares the predicted class when no target is provided. [Reference bank](../../apps/mobile/ml/v4ReferenceBank.ts) caches integrity-checked templates. [Shape assessment](../../apps/mobile/ml/handwritingShape.ts) combines Siamese similarity, foreground SSIM, spatial limits, extra components, connected branches and missing elements. The word service already calls it. |
| Language and grading | [language.ts](../../apps/mobile/modules/wordRecognition/language.ts) builds a 63-class registry, parses Unicode, reverses 17 [lesson pairs](../../apps/mobile/content/baybayinCharactersData.ts#L34), indexes exact sequences and bounds reading expansion. [alignment.ts](../../apps/mobile/modules/wordRecognition/alignment.ts#L28) accepts only zero edits on a recognized result. Save logic runs after recognition. |
| Evidence | [Module tests](../../apps/mobile/modules/wordRecognition/__tests__) cover round trips, ambiguity, alignment, artificial boxes, orphans and crop parity. [V4 verification](../../scripts/testing/verify-v4.mjs) exercises isolated images and a two-image word check. [Older experiments](BAYA_WORD_RECOGNITION_FINAL_REPORT.md) use assembled words and earlier model/decision assumptions. Their rates and 0.80 gate do not describe this V4 path. |

## 2. Confirmed weaknesses and development replay

### What was measured

Replayed existing seed-596 [development compositions](BAYA_WORD_DATASET_DOCUMENTATION.md) locally in desktop Chrome 158.0.8127.108. The paired source contains recorded **isolated** character strokes and learner-ink PNGs, transformed and shuffled by [generate.py](../../experiments/word-recognition/generate.py#L114). Mixed-source images have no paired strokes. No genuine continuous word trajectories or independently reviewed final samples were evaluated. No final split was used for this replay.

For each source, take the first 170 manifest rows with `split=train` in file order. Compare every predicted box in left-to-right order to its corresponding reference, requiring equal count and intersection over union ≥ 0.5 for every box, following [the existing metric](BAYA_SEGMENTATION_OPTIMIZATION.md). A silent miss is a failed box comparison with no segmentation reason. It does not imply acceptance.

| Input and segmenter | All ordered boxes correct / 170 | Wrong count | Any warning | Silent misses |
|---|---:|---:|---:|---:|
| Paired source PNG, refined | 163 | 7 | 8 | 6 |
| Paired source PNG, hybrid with recorded strokes | 141 | 28 | 31 | 5 |
| Paired strokes replayed through canvas point spacing and `rasterWord`, refined | 164 | 6 | 8 | 5 |
| Mixed PNG, refined | 136 | 30 | 35 | 7 |
| Mixed PNG, hybrid without strokes | 139 | 31 | 38 | 8 |

Refined produced identical groups and reasons with and without strokes on all 170 paired PNGs. Only hybrid consults stroke ownership. The alternative loses many ordered matches on paired data. Retain refined as the development baseline. In replayed `word-00060.png`, WATAWAT's four units became three with no warning. Absence of a warning alone cannot establish reliable segmentation.

### Same 17 spellings through V4

Select paired training image numbers 0, 4, …, 64, one per lesson spelling, 48 written units in total. Use the current web modules, WebGPU, `__DEV__=false`, with `baya-v4-snn-ssim-spatial`. Pass no answer to recognition. Compare top-one IDs to the written sequence even for retries. Separately check whether the lesson candidate list contains the source word and grade against the matching prompt.

| Input | OCR exact / 17 | Token edits / 48 (CER) | Word errors / 17 (WER) | Candidate includes spelling / 17 | Correct / retry | Failed shapes / predictions |
|---|---:|---:|---:|---:|---:|---:|
| Guided replay, original individual fields | 17 | 0 | 0 | 17 | 17 / 0 | 0 / 48 |
| Composed PNG, refined crops | 2 | 29 | 15 | 2 | 1 / 16 | 40 / 46 |
| Continuous stroke replay, current freehand crops | 0 | 46 | 17 | 0 | 0 / 17 | 47 / 47 |
| Same continuous groups, experimental V4 stroke recapture | 16 | 2 | 1 | 16 | 15 / 2 | 2 / 47 |

No technical errors or definite incorrect decisions occurred in this subset. Candidate inclusion is measured on raw outputs for diagnosis only. NANAY had all three correct IDs after recapture, but V4 rejected the first NA's shape. WATAWAT yielded `pe_pi, wa, t` and an extra-ink failure. Both stayed uncertain. There were no reviewed invalid samples in this comparison, so false acceptance is unknown. Training examples may have been seen by the model. Do not generalize these counts to new writers.

**Reproduction details.** Use the [V4 harness bundling setup](../../scripts/testing/verify-v4.mjs#L17) with word service, segmentation, language, alignment, writing engine and capture exports. This was an in-memory diagnostic, with no application changes.

1. For guided fields, match the 48 source images to the paired archive by SHA-256. Normalize each original point by its own canvas dimensions, omit empty strokes and retain source geometry. For both field and continuous replay, keep each stroke's first point and feed later points to `appendTouchPoint`. Continuous input uses shuffled normalized manifest strokes and the PNG's native dimensions. No timing or pointer device was simulated.
2. Call `recognizeWord` for guided and freehand. Use `recognizeSegmentedImage` for PNGs. For the diagnostic variant, reuse `segment(rasterWord(field), 'refined', strokes)`. Assign each entire stroke to the unique group containing its sampled non-background component IDs. Require every stroke and group to have an owner. All 17 met that condition. This point-only probe needs the stronger path checks in section 4.
3. Center each group's ink box in a square of side `1.34 × max(box width, box height)` using the existing crop multiplier, with no stretching. Transform its points into that square and call `captureWritingRgba` with 512×512 geometry. Pass the images and original reasons to `recognizeImages`, then `evaluateWord`. No target boxes, word length, dictionary or secondary predictions were used in automatic grouping. The framing is an experimental control, not a new calibration.
4. Current service median times were 170.5 ms for 16 warm guided calls, 207 ms for 17 PNG calls and 204 ms for 17 continuous calls, using rounded milliseconds. The first guided call took 7,606 ms including initialization. Experimental `recognizeImages` alone took a median 178 ms, excluding grouping and recapture. Timing boundaries differ. These figures cannot establish an end-to-end speedup.

### Failure risks that affect design

- **Ink loss and capture mismatch.** [Freehand rendering](../../apps/mobile/modules/wordRecognition/service.ts#L11) scales pen width to the surface. [V4 capture](../../apps/mobile/ml/writingRecognition.ts#L121) scales to the drawing and explicitly fills all-stationary paths. At 110×110, a single centered point left four dark pixels in freehand, two identical samples left zero. V4 produced visible ink for both. All 33 fully stationary strokes in the 170 paired rows contained repeats. Ordinary pointer spacing often collapses duplicates. Imported or replayed strokes still need explicit handling. The SVG path for one point is only a move command. Check visible tap parity too.
- **Ownership.** X projection can join two bodies before modifier checks. Global largest-area comparisons can demote a small character. A unique nearby body does not prove a mark is a kudlit. A touching pair can share one connected component. A detached legitimate piece can resemble a stray. Existing overlap flags can also abstain on correctly separated bodies.
- **Guided fields.** [Filtering out blanks](../../apps/mobile/modules/wordRecognition/service.ts#L73) shifts positions. One nonblank invalid field can suppress all results. A box containing two glyphs is treated as one image. The stored fields need stable indices and per-field outcomes.
- **Decision evidence.** `assessRecognition` checks that a structural decision exists. Its `recognized` can include `shape.passed=false`. The word service separately vetoes failures today, but `evaluateWord` trusts status and IDs alone. The service can reconstruct a plausible partial word after a skipped group or exception. The draft can show that reading on retry. Keep it diagnostic only.
- **Reliability.** Raster creation and segmentation can throw outside the inference catch. Some tiny groups survive grouping but fail V4 minimum ink. The current 4,000-point limit can truncate a long canvas silently. `savePractice` records the default segmentation method even if another was used. Fix these before collecting assessment evidence.

## 3. Recommended architecture

Keep the five word modules. Make the boundary between observation, interpretation and assessment explicit.

```text
Learner strokes + geometry / ink-only RGBA
  → capture and segmentation → ordered units with provenance
  → shared V4 per classifiable unit → immutable observation
                                     ├─ exact local interpretation → practice readout
                                     └─ assessment + approved item → verdict → mode-safe feedback
```

| Contract | Minimum evidence and constraints |
|---|---|
| Capture | Mode, field ID, revision, geometry, normalized strokes or original raster, overflow/cancel state. A guided field boundary is supplied by the learner UI. No expected glyph, word, count or dictionary in the recognition API. |
| Segmentation | Ordered slots, source field or box, component IDs, stroke IDs, transform, coverage, ownership conflicts, blanks and unassigned marks. Each source has one owner or an explicit unresolved state. |
| Observation | Each position retains its source, ranked predictions, primary class/index, V4 shape and reason, or an explicit no-prediction reason. Record actual method and model versions. Separate incomplete evidence from a complete sequence. |
| Interpretation | Unicode, per-unit reading alternatives, bounded display examples, exact candidates, provenance and unknown status. No mutation of observation. Suppress definitive readouts on partial or uncertain data. |
| Assessment | Only this step receives approved sequences and item policy. Return a decision, reason codes and affected positions. Keep the alignment internal. Apply a presentation allowlist before rendering or saving learner-visible history. |

Preprocess each unit once. Call `recognizePrepared` once per classifiable unit without `expectedCharacter` so `validateV4Shape` uses the predicted class. Preserve [V4 shape checks](../../apps/mobile/ml/v4ReferenceBank.ts#L61), including vetoes across references. Never try another label or reference family because the prompt differs. Use the existing serialized model and reference cache. Cache successful guided observations by field revision, geometry, capture/model/policy versions and learner session. Invalidate on edit, resize, undo, reset or learner change. Re-segment the whole continuous line after edits because ownership can change. Discard stale or cancelled completions.

Keep the offline web/PWA boundary. [Native inference](../../apps/mobile/ml/bayaModel.ts) currently reports unsupported. Reuse the [PWA inventory](../../apps/mobile/scripts/generate-pwa-service-worker.mjs), hashed templates, LiteRT and bundled lesson index. Preflight dimensions and point limits before allocation. Map empty or insufficient ink to input guidance, resource-limit ambiguity to retry, and corrupt assets, invalid outputs or runtime faults to a technical result. Never grade a partial batch or record a cancelled attempt as a learner error.

## 4. Segmentation algorithm

**Guided practice.** Keep one editable writing area per displayed lesson unit. Retain empty positions and distinguish untouched fields from invalid marks. Inspect each nonblank field for multiple clear bodies and unexplained marks using the same grouping evidence. Keep all ink in the field. A clear second body is extra, an uncertain split requires retry. Send a single coherent field through the current V4 capture. Never move ink across boxes to fill a gap. Highlight the affected box and preserve all others. Field count is a teaching aid only.

**Independent practice and quizzes.** Use one continuous line without answer-length cues.

1. Freeze the drawing on submission. Preserve aspect ratio and the screen-to-ink transform. Render only learner strokes at surface resolution for grouping. Handle single and repeated stationary points explicitly. Share the existing tap drawing rule with V4. Detect input overflow or interrupted strokes and ask for a retry instead of grading a prefix.
2. Reuse component labels, bounds, areas, centers and projection from `segment`. Map each stroke's continuous polyline footprint, including caps and intermediate pixels, to touched components. Record both directions. Pen lifts and component boundaries are evidence, never mandatory character cuts. For raster-only inputs, omit stroke evidence.
3. Start with the refined body runs. Evaluate local width, height, occupied columns, vertical overlap, neighboring gaps and stroke continuity. Look for separate substantial bodies even inside a single projected run. Compare sizes locally so a large neighbor does not erase a small unit. Retain disconnected parts supported by a shared body envelope. Preserve disputed pieces if a disconnected body and a second unit are both plausible. Use current heuristics as comparison baselines and tune only on annotated development data.
4. Revisit all detached modifiers after locating bodies, including marks already swallowed by projection. Score ownership geometrically using local horizontal support, relative vertical position, separation and stroke support. Allow multi-stroke cancellation marks. A late dot can belong to an earlier body. Do not enforce pen order. Keep two plausible owners, unattached marks, conflicting modifiers or an unexplained bridge unresolved. Never discard an inconvenient dot or erase a connected spur.
5. Order by body center in canvas coordinates. Check actual ink and stroke membership for shallow overlap. Keep separable bodies when independent paths support the boundary. Where one stroke spans both, a merge is plausible or reading order is unstable, abstain. Do not cut through connected ink to achieve a count. Defer split search unless a bounded, geometry-only trial improves reviewed development results without increasing invalid accepts.
6. Audit that all foreground components and meaningful stroke paths are accounted for once, with no duplicate assignments, clipped points or discarded groups. Maintain explicit residual slots. For uniquely owned strokes replay the original paths in a common local frame through V4 capture, retaining relative scale and all modifiers. Test rasterization parity and nearby defects. For raster-only data use `cropGroup` with original pixel values, then the same V4 pipeline. Preserve insufficient crops as unresolved. Do not auto-thicken or repair pixels.
7. Return neutral guidance when a reliable partition is unavailable. If grouping is clear, run V4 for every unit, retain failures and compare the observed length only at assessment. A clear extra unit must remain visible even if removing it would make a known word.

## 5. Canonical units and concatenation

Use the existing [63-row inventory](BAYA_TOKEN_REGISTRY.md), validated against [labels.json](../../apps/mobile/public/assets/models/baybayin/labels.json) in training order. Keep the class ID stable. Add a distinct display label from the curriculum presentation rules, plus separate eligibility and provenance. Derive readings from base and modifier with explicit [traditional D/R rules](../../apps/mobile/content/traditionalCharacters.ts). Avoid inferring linguistic policy from label punctuation alone.

| Class ID | Unicode | Base | Modifier | Possible Latin readings | UI label |
|---|---|---|---|---|---|
| `a` | ᜀ | a | not_applicable | a | A |
| `e_i` | ᜁ | e_i | not_applicable | e, i | E/I |
| `o_u` | ᜂ | o_u | not_applicable | o, u | O/U |
| `ba` | ᜊ | b | none | ba | BA |
| `be_bi` | ᜊᜒ | b | above | be, bi | BE/BI |
| `bo_bu` | ᜊᜓ | b | below | bo, bu | BO/BU |
| `b` | ᜊ᜔ | b | virama | b | B |
| `nga` | ᜅ | ng | none | nga | NGA |
| `ng` | ᜅ᜔ | ng | virama | ng | NG |
| `de_di` | ᜇᜒ | d | above | de, di, re, ri | DE/DI/RE/RI |
| `ra` | ᜍ | r | none | ra | RA |

Three independent vowels plus 15 consonant families with four forms each cover 63 classes. A bare consonant body has inherent A, U+1712 indicates E/I, U+1713 O/U, and U+1714 suppresses the vowel, including written finals. NG is one base. Keep traditional DA/RA and the four modern RA classes distinct. Preserve the current out-of-policy status for modern RA in lesson grading. Review the preview's `d` → d/r reading explicitly before assessment approval.

Join Unicode and canonical IDs in observed spatial order. Never concatenate UI labels. Example `[e_i, bo_bu, n]` → ᜁᜊᜓᜈ᜔ → ebon, ebun, ibon, ibun. The lesson spelling is **ibon**. The first enumerated reading has no special authority. `[nga, yo_yu, n]` gives the lesson form **ngayon**. Continue NFC normalization, trimming and strict checks for unsupported marks, punctuation, doubled modifiers and modified independent vowels as specified in [lesson-modern-1](BAYA_ORTHOGRAPHIC_POLICY.md).

## 6. Offline interpretation and lexicon

The [shipped provisional file](../../apps/mobile/public/assets/models/baybayin/word_lexicon_provisional.json) and `ml/models/resnet18-spatial-v2/word_lexicon_provisional.json` are byte-identical and marked `pending_validation`. Both contain 63 glyph keys, 63 reading keys and eight words. **Eight glyphs are null**, covering the R and S families. Readings differ from the preview for `d`, `de_di` and `do_du`. Only bata, mata and ibon match the 17 lesson entries by word and sequence. Ama, gabi, puso, bahay and salamat remain outside that lesson index. A single-glyph quiz prompt such as GABI cannot approve a complete word spelling.

- Retain lesson pairs as evidence of what the app teaches. Require explicit review of spellings, accepted alternatives, prompt eligibility and feedback before assessment. Track version, source, review status and allowed modes. Keep provisional entries out of learner lookup and grading. Do not edit the hashed model asset.
- Build two cached maps once per content version. Map normalized Latin spellings to **lists** of approved sequences to avoid the current last-write-wins behavior. Map delimited canonical sequences to all eligible readings. Validate IDs, NFC round trips, delimiter safety, duplicate/conflicting records and unsupported forms at build time.
- Use exact lookup independently of the existing 32-reading display cap. Return all verified matches. A fixture with `bo_bu|to_tu` can yield boto and buto without adding those examples to production. Unknown input preserves glyphs, IDs and possible readings with an empty candidate set. Unknown Latin prompts cannot be auto-generated or graded.
- No trie is needed for whole-sequence lookup. No learned NLP, remote API, beam search or spelling correction. Use edit distance only for post-recognition explanations. A recognized word outside the dictionary is still an observation. A reviewed accepted variant may pass without a dictionary hit.

## 7. Acceptance and feedback

The same rule applies to guided practice, independent prompted writing and quizzes. Unprompted writing can be interpreted and checked structurally but has no correct-answer verdict.

**Accept only if** the submission is current and complete, segmentation is reliable, every meaningful mark belongs to exactly one unit, and there is a nonempty approved sequence of equal length such that every position has valid V4 evidence and its top-one canonical ID matches. Use [validPredictions and isValidWritingResult](../../apps/mobile/content/writingMastery.ts) on each ranked result with the corresponding approved ID, plus the shared recognition decision and explicit shape pass. Verify that positions, classes, raw evidence and IDs agree. Never accept a status string alone. No average confidence, legacy 0.80 rule, near match, alternative top-k prediction or candidate word can waive a failed check.

| Evidence | Outcome |
|---|---|
| Missing item policy, invalid outputs, unavailable model/reference, incomplete technical run | Technical or content unavailable. No grade or reward. |
| Empty canvas, uncertain ownership, skipped ink, unsupported policy or unclear evidence | Neutral retry with the most actionable reason. Keep blank guided positions explicit. |
| Reliable unit with V4 structure failure | Block acceptance. Give shape feedback. Follow the current writing retry behavior without consuming a new scored response for ambiguity. |
| Complete, valid observed units differing from every approved sequence | Definite mismatch. Use the existing activity's retry and scoring rules. |
| Every requirement satisfied | Correct. Submit once through the existing activity flow when enabled. |

For feedback, first handle unresolved evidence. For clean sequences detect equal multisets in a different order, respecting repeated units. Then use indexed alignment edits for missing, extra and substituted units. Compare base and modifier to distinguish a missing, extra or misplaced modifier from a wrong base. Do not claim to know the intended correction when alignments tie. A missing mark may produce a perfectly formed different class. Its shape pass cannot make it match.

| Category | Guided example |
|---|---|
| Missing unit | “Try the empty box.” |
| Extra unit | “Check the extra character here.” |
| Wrong base | “Try this character again.” |
| Order | “Check the order from left to right.” |
| Missing or misplaced modifier | “Check the mark on this character.” |
| Invalid structure | “Check the extra line here.” or “Check for a missing stroke.” Use only supported V4 reasons. |
| Unclear handwriting | “Try writing a little larger.” when extent is insufficient. Otherwise “Try this character again.” |
| Ambiguous grouping | “Leave a little space between characters.” |

Highlight only a reliably identified box or region in practice. Preserve other ink, undo and clear actions. Reuse BAYA's canvas, toolbar, mascot and English/Filipino localization. For quizzes allow only generic outcome or capture guidance such as “Try again with a little more space.” Hide expected words, length hints, target glyphs, aligned positions, candidates and corrective overlays, including accessibility text, notifications, restart and history. Keep answer-bearing evidence out of quiz presentation state.

## 8. Change map for implementation

All paths below are under `apps/mobile/` unless prefixed with `repo/`. These are proposed edits, not changes made in this review.

| Files | Planned work |
|---|---|
| `modules/wordRecognition/service.ts`, `segmentation.ts` | Preserve slots, input faults and provenance. Add ownership, capture parity, coverage checks and target-free unit recognition. |
| `content/writingEngine.ts`, `content/writingCanvasValidation.ts`, `components/learner/writing/WritingCanvas.tsx` | Expose overflow and interrupted input, ensure taps are visible and point/geometry limits are safe for a line. Keep shared character behavior under regression tests. |
| `ml/writingRecognition.ts` | Reuse V4 capture and inference unchanged where possible. Extract a shared stationary-path drawing helper only if necessary. Leave model, preprocessing policy, reference bank, thresholds and weights intact. |
| `modules/wordRecognition/language.ts`, `content/traditionalCharacters.ts`, `content/baybayinCharactersData.ts` | Extend the registry in language.ts and consume existing content. Add reviewed mappings separately when approved. Preserve existing lesson examples. |
| `modules/wordRecognition/alignment.ts`, `practice.ts` | Enforce evidence at grading, indexed feedback, actual method/version and safe history. Reuse the local table and idempotent owner checks. |
| `repo/experiments/word-recognition/draft/word-practice.tsx.draft`, proposed `app/learner/word-practice.tsx`, `localization/en.ts` and `tl.ts` | Adapt the draft only after readiness checks. Review navigation, revision handling, per-box feedback and neutral errors. Retain the existing completion gate. |
| `content/characterActivities/index.ts`, `modules/characterActivities/assessment.ts`, `components/learner/characterActivities/QuestionScreen.tsx`, `database/services/characterActivityService.ts` | Later, add an explicit versioned whole-word item and response, validated resume and quiz-safe presentation. Keep single-glyph items, historical handling, score, stars, coins, achievements and progression unchanged. |
| `modules/wordRecognition/__tests__/`, `database/__tests__/database.test.ts`, `repo/scripts/testing/verify-v4.mjs`, `repo/experiments/word-recognition/` | Add service, geometry, language, feedback, persistence and browser replay tests. Extend the current V4 harness instead of relying on a disabled preview route or historical bundle markers. |

## 9. Testing and evaluation

**Checks completed in this review.** Seven selected Jest suites passed 86/86 tests covering language, segmentation, V4 phases, reliability, shape, mastery and quiz UI. The word-preview database isolation test also passed. With `BAYA_VERIFY_OFFLINE=1`, [verify-v4.mjs](../../scripts/testing/verify-v4.mjs) verified 516 release assets and cold offline TA inference after model disposal. The script also checked 63/63 first reference templates and returned correct for supplied BA + TA and uncertain for BA + a negative image. This is a smoke test. A full offline word activity, physical device performance, real-writer rates and false acceptance remain unverified.

### Regression matrix

| Layer | Cases and invariants |
|---|---|
| Language | All 63 index/Unicode round trips, A/E/I/O/U, inherent vowels, NG, upper/lower marks, virama, D/R policy, malformed sequences, repeated syllables, truncation, multiple readings, unknown words and unapproved entries. Include BATA, IBON, NGAYON, NANAY, WATAWAT and KAIBIGAN. |
| Capture and geometry | Replay original strokes, paired PNGs and raster-only images with different scales, pen styles, spacing and aspect ratios. Test late marks, one-point and repeated taps, disconnected bodies, multi-stroke virama, touching and overlapping bodies, uneven baselines, marks between neighbors, truncation, blank middle boxes and two bodies in one box. Assert ownership, ink conservation, order, no forced counts and meaningful retries. |
| V4 and grading | Supplied individual captures versus automatic grouping, identical ink under different prompts and dictionaries, wrong but valid words, omission/insertion, transposition with repeats, swapped modifiers, high-confidence wrong IDs, a single failed shape amid passes, connected spurs, missing branches and stray dots. Assert no prompt-dependent raw results and no rescue by NLP. |
| UI and state | Guided selective redo, independent practice, hidden quizzes and unprompted input. Check accessible labels, replay/history, rapid resubmit, undo during inference, profile switch, cancellation and restart. Compare rewards, achievement, progression and sync records against existing rules. |
| Failure and offline | Empty, tiny, over-budget and corrupt inputs, NaN or missing heads, unavailable or corrupt references, missing runtime, WebGPU fallback to WASM, prepared cold offline start, reload, failed install and recovery. Verify bounded allocations, no duplicate inference, no partial awards and no network dependency during prepared use. |

### Data separation and reporting

Use synthetic controls and isolated-character compositions for development. Retain both capture and mixed-source results separately. Add genuine continuous words and separately collected guided fields under the [existing pilot protocol](BAYA_GENUINE_HANDWRITING_EVALUATION.md). Vary writers, devices, word lengths, spacing, style, modifier timing and deliberate errors. Keep prompts separate from visible transcriptions. Two reviewers blinded to OCR should independently label actual units, acceptable spelling, validity, boxes, stroke membership, modifier ownership and ambiguous cases. Adjudicate disagreements or retain indeterminate status. Keep identifiers and original ink private.

Partition by writer and source before tuning, including related augmentations. Check image hashes and available training provenance. Reserve an independently reviewed final cohort untouched by development and prior benchmark selection. Freeze model, rules, content, test manifest and release criteria before running final evaluation. Report denominators, exclusions, retries and uncertainty by writer, mode, style, length, device and source. Keep indeterminate controls separate.

| Report | Metrics and denominators |
|---|---|
| Segmentation | Exact count and ordered boxes per annotated line, one-to-one matched precision/recall, modifier ownership, split/merge rates, unassigned ink, ambiguous retries and unflagged misses. Audit pixel/stroke preservation separately from box overlap. |
| OCR only | Compare raw IDs with **what was written**. CER = total substitutions + deletions + insertions divided by total reference written units. Use canonical units, not Latin letters or Unicode code points. Exact accuracy = exact sequences / transcribed words. For single-word trials WER = non-exact words / transcribed words. Report missing outputs as failures, flag technical cases separately and show supplied-boundary versus automatic performance. |
| NLP interpretation | Exact candidate-set coverage on reviewed in-vocabulary words, all-valid-reading retention on ambiguous sequences, spurious matches on OOV, raw default versus reviewed reading, and fraction with altered OCR tokens (must be zero). Report both conditional on correct OCR and end to end. |
| Educational assessment | Compare verdicts to reviewer validity **and** approved prompt sequences. Valid acceptance = accepted valid correct attempts / all valid correct attempts. Invalid acceptance = accepted invalid attempts / all invalid attempts. Split well-formed wrong answers from structural faults and ambiguous controls. Report explicit errors, abstentions, technical failures and coverage so universal retry cannot look successful. |
| Runtime and offline | Cold setup, capture, grouping, preprocessing, inference, reference validation, lookup and total latency at median and p95. Log calls per unit, cache reuse, memory and backend. Report completed offline attempts / attempted offline trials by device and restart condition, plus online/offline decision parity. |

## 10. Implementation order and release decisions

1. **P0 — Freeze regression cases and decision boundaries.** Capture the replay above in the existing harness, including NANAY and WATAWAT. Add blank-field, tap, overflow, partial-error, target-independence, failed-shape and quiz-redaction tests. Keep preview off.
2. **P1 — Establish guided practice internally.** Preserve field positions and V4 evidence, add selective redo, enforce the acceptance contract and version the lesson index. Require no lost ink, no accepted failed units, no provisional answer expansion and no progression side effects.
3. **P2 — Compare continuous capture paths.** Hold grouping constant and compare direct crops against safe stroke recapture. Then evaluate local ownership improvements independently. Include deliberately invalid ink and natural variations before selecting a path. Keep ambiguous merges neutral and report raster-only performance separately.
4. **P3 — Validate language and deployment.** Review spellings, variants and bilingual feedback. Verify prepared offline operation, recovery, latency and memory on target devices. Agree on educational error and retry tolerances before opening the held-out cohort. No new numeric acceptance threshold is justified by this replay.
5. **P4 — Evaluate independently and release in stages.** Review valid acceptance, invalid acceptance, coverage and uncertainty together. Enable guided practice first if qualified, continuous practice after it independently qualifies, and quizzes only after grading, answer privacy, resume and existing reward/progression behavior pass. Keep any unqualified mode disabled.
