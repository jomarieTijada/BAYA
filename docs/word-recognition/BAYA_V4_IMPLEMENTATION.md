# V4 word handwriting implementation

13 December 2026 · Web/PWA · Development preview

## Access and deployment

Run `npm.cmd run web` from `apps/mobile`. In a development web session, enter as a learner and choose **Lessons → Words**, then select a practice card. The route is `/learner/word-practice`. For a dedicated test export only, set `EXPO_PUBLIC_BAYA_WORD_PREVIEW=1` for the build. The normal release leaves the entry disabled. Preview access still requires an active local learner. Developer mode permits testing before all lessons are completed.

- **Character boxes** keeps field positions, allows undo or clear in each field and reuses a successful result only while its input and geometry remain unchanged. Try leaving box one blank and filling box two, then completing box one.
- **Whole word** uses one ink-only canvas. Each confidently assigned group goes through the same V4 pipeline with its original paths, including late and stationary modifiers.
- **Write freely** shows Unicode and candidate readings for reliable input, without a target, grade or scored attempt. Unknown forms retain possible readings. The 17 examples are the existing lesson inventory. The pending lexicon does not supply content or answers.
- Practice writes local, learner-scoped evidence to `word_practice_attempts`. The last prompted word and mode are restored, not unsaved strokes. No reward, sync, assessment or progression events are emitted. No scored word item was activated or added to existing quizzes. Hidden-quiz feedback is tested separately.

## Files

Under [the word module](../../apps/mobile/modules/wordRecognition/), `service.ts` handles capture, cancellation and caching. `segmentation.ts` binds complete strokes to component groups and checks local sizes. `evidence.ts` and `alignment.ts` require unique coverage and exact validated top-one sequences. `language.ts` owns the two lookup directions and the 63 display labels. `feedback.ts` provides English and Filipino messages. `gates.ts` and `practice.ts` control access and persistence.

The [practice route](../../apps/mobile/app/learner/word-practice.tsx) adapts the archived draft. [LessonScreen](../../apps/mobile/components/learner/lessons/LessonScreen.tsx) provides the gated entry. [WritingCanvas](../../apps/mobile/components/learner/writing/WritingCanvas.tsx) exposes interrupted and over-budget input and shows stationary taps. Character model assets, calibration and reference templates are unchanged.

## Reproducing the development checks

Use the [existing seed-596 data instructions](BAYA_WORD_DATASET_DOCUMENTATION.md) for the two manifest directories in the Windows temporary directory and the matching local `Downloads/BAYA_DATASET.zip`. The harness uses Chrome and Python, with Node dependencies already in the workspace. From the repo root run

```powershell
npm.cmd --prefix apps/mobile run export:web
$env:BAYA_VERIFY_OFFLINE = '1'
node scripts/testing/verify-v4.mjs
node experiments/word-recognition/v4-replay.mjs
```

Optionally set `BAYA_V4_REPORT` to a new JSON file before the replay. It uses exclusive creation and does not replace historical measurements. See [replay source](../../experiments/word-recognition/v4-replay.mjs), [saved measurements](../verification/word-recognition/v4-development-20261213.json), and [original baseline](BAYA_V4_WORD_ARCHITECTURE_PLAN.md).

Only training rows were used. These are transformed and assembled isolated captures, with shuffled paths and no real writing timing. Some source characters may be known to the model. Compare guided and continuous service calls separately. The screen tests use a mocked service. There was no physical device, independent writer or live account end-to-end UI evaluation.

## Results and limitations

Matched subset of 17 training compositions, one per lesson spelling and 48 reference units. Raw CER uses token edits divided by reference units. WER counts incorrect raw sequences divided by words. The candidate column checks whether the prompt spelling is in the lesson index for the raw OCR sequence, including diagnostic lookups after retries. The UI withholds rejected readings.

| Input | Exact OCR | CER | WER | Candidate hit | Accepted | Retry |
|---|---:|---:|---:|---:|---:|---:|
| Original guided | 17/17 | 0/48 | 0/17 | 17/17 | 17/17 | 0/17 |
| Original freehand crops | 0/17 | 46/48 | 17/17 | 0/17 | 0/17 | 17/17 |
| Earlier experimental recapture | 16/17 | 2/48 | 1/17 | 16/17 | 15/17 | 2/17 |
| Implemented guided | 17/17 | 0/48 | 0/17 | 17/17 | 17/17 | 0/17 |
| Implemented continuous | 17/17 | 0/48 | 0/17 | 17/17 | 16/17 | 1/17 |
| PNG only, no paths | 2/17 | 29/48 | 15/17 | 2/17 | 1/17 | 16/17 |

**Segmentation.** For the first 170 paired training rows, ordered box success went from 164/170 on the previous continuous replay to 167/170 (98.2%) with stroke assignment. The comparison requires equal count and IoU ≥ 0.5 for every unit. Eight cases carried warnings. Three boundary misses had no segmentation warning. Separate V4 checks returned retry for each of those three. NGAYON (00180) and LAWA (00304) split too far. TALA (00325) merged. Raster-only ordered matches were 163/170 on paired PNGs and 136/170 on mixed-source PNGs. PNGs paired with incompatible strokes are explicitly unresolved to avoid dropping unexplained ink.

**WATAWAT and NANAY.** WATAWAT (00060) had two bodies touching at pen width with disjoint center-line envelopes. The generic grouping rule recovered four units and they passed V4. NANAY (00040) had exact OCR yet failed on the first NA. In the transformed line, fusion was 0.7225 against the existing 0.74 cutoff, with SNN 0.8461 and foreground SSIM 0.1979. Spatial residuals were within limits and branch flags were clear. The isolated source field passed. This isolates the failing check, without establishing which transformation caused it. No word-specific rule or policy change was applied.

**Negative controls.** Each mode saw eight deliberate changes. Five yielded a definite mismatch (missing, extra, order, wrong base and missing kudlit). Three requested a retry (connected line, disconnected stray and upper in place of lower kudlit). Across both modes the acceptance count was 0/16, including 0/4 for the added-ink cases. Both connected-line cases still produced the exact BATA IDs and were blocked on structure. These few constructed controls do not establish a population false-acceptance rate.

**Desktop WebGPU latency.** Median / nearest-rank p95 using rounded milliseconds were 201.5 / 397 ms for 16 warm guided submissions, 166 / 288 ms for 17 continuous submissions, and 198 / 471 ms for 17 PNG-only submissions. The first guided call including initialization took 6,519 ms. A separate warmed pass through `runV4Inference` on 48 prepared inputs took 28 / 55 ms per unit. Timings depend on hardware and workload.

**Verification.** TypeScript and focused ESLint passed. 257 Jest tests across 21 suites passed. The production web export succeeded with the existing Expo SQLite package-export fallback warning. Both BATA modes passed after the release worker verified 516 assets, the host was made unavailable and the model was disposed before each call. The same browser session retained previously used references. The standalone V4 verifier also passed cold offline TA inference, all 63 reference checks, missing/corrupt asset handling and structural controls. This tests prepared service operation, not a cold browser login or a full offline device session.

## Release decision

Keep guided and continuous activities in development preview. Guided is ready for a reviewed writer pilot. Continuous needs additional ownership and variation checks, including the three unflagged misses and the first NA. Keep raster-only input diagnostic. Require independently reviewed writer-disjoint samples, bilingual content review and target-device offline checks before promotion. Scored quizzes remain deferred until word-item approval, hidden-answer handling across restart, idempotent scoring and reward integration can be verified. The standalone feedback test is only one of those checks.
