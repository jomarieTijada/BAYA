# BAYA V4 word writing • December 13, 2026

**Keep all three web modes in preview.** Character boxes are ready for a supervised writer pilot. Evaluate whole words with spacing guidance and record retries. Evaluate free writing as an ungraded reading aid. Defer scored quizzes, rewards and progression until reviewed word samples, device tests, hidden answers across restarts and one-time scoring have been verified.

## Replay results

| Matched development check | [Before](../verification/word-recognition/v4-development-20261213.json) | [After](../verification/word-recognition/v4-variation-20261213.json) |
|---|---:|---:|
| Character boxes, exact OCR / accepted | 17/17 • 17/17 | 17/17 • 17/17 |
| Whole word, exact OCR / accepted | 17/17 • 16/17 | 17/17 • 17/17 |
| Continuous ordered boxes, all units IoU ≥ 0.5 with equal count | 167/170 | 170/170 |
| Unflagged segmentation misses / lines flagged for review | 3 / 8 | 0 / 9 |
| Constructed invalid attempts accepted | 0/16 | 0/16 |

Both stroke modes had zero token edits over 48 units in the matched subset. A matching box can still trigger a retry. PNG-only input remains diagnostic with 2/17 exact and 1/17 accepted. The controls cover missing, extra, reordered and substituted units, missing and misplaced kudlit, a connected branch and a disconnected stray in both modes.

| Separate checks | Ordered boxes | Exact OCR | Token edits | Accepted |
|---|---:|---:|---:|---:|
| Additional training compositions, boxes | Fixed fields | 30/30 | 0/69 | 28/30 |
| Same compositions, whole words | 30/30 | 30/30 | 0/69 | 29/30 |
| Mixed sizes, 2 px gaps | 15/17 | 15/17 | 2/48 | 11/17 |
| Mixed sizes, 30 px gaps | 17/17 | 17/17 | 0/48 | 16/17 |

The 30 lines cover 13 spellings and exclude every source image hash in the first 170 paired training rows. The last two rows reuse earlier examples with alternating 75 and 45 px extents and stationary taps placed last. All failures in these four rows requested retries. These are compositions of isolated handwriting. Writers may overlap and the model may have seen the sources. No independently reviewed continuous handwriting was available. These results cannot establish learner accuracy.

## What changed

- **NANAY.** Both NA paths survived placement. The fitted rotation was −3.37° with X/Y scales of 141.31/141.22 px per normalized unit and maximum residual 0.0013 px or less. The 179 original points yielded 162 isolated and 161 word points after normal filtering. Placed bounds were (8.71, 11.74)–(70.37, 76.36), inside the ink box (7, 10)–(71, 77). Tight reframing alone reduced fusion from 0.7763 to 0.7261. Rotation and reference selection also affect similarity. The old recapture enlarged the paths to 71% of the square. A shared padded line height keeps them at 44%, close to the isolated 47%, and preserves the placed aspect ratio of 0.954 and relative positions. Nominal normalized pen width stayed near 7.85 px. Raster ink mass changed from 3,257 to 3,233 equivalent pixels. SNN increased from 0.8461 to 0.9420 while foreground SSIM fell from 0.1979 to 0.1761. Fusion rose from 0.7225 to 0.7650 with the same 0.74 threshold. Spatial and branch checks remained clear. The service uses a single capture per group.
- **NGAYON and LAWA.** Measuring vertical overlap against the taller path avoids splitting a shallow arm. A small side stroke within one pen width stays with a unique plausible body. Both now pass. **TALA** yields TA and LA but the centerlines share a pixel column. The learner gets a spacing prompt. No target count, dictionary or spelling enters these decisions.
- **Practice.** A [320 px retry](../verification/word-recognition/v4-phone-20261213.json) exposed a 69 px canvas jump as feedback cleared. Reserving its measured space kept touch coordinates stable. Rotation cancels stale checks and rescales ink uniformly. Box-specific feedback preserves neighboring input. Rejected readings remain hidden. Canonical tokens, ambiguous vowels, NG, marks, exact lookup, provisional content separation and character calibration are unchanged.

## Verification and next checks

[Chrome touch replay](../verification/word-recognition/v4-phone-offline-20261213.json) exercised the preview at 320×568, 390×844 and 844×390 with a local QA learner. It checked a missing first box, selective retry, whole-word BATA, a five-box KAIBIGAN layout, prompt and mode restoration, English and Filipino feedback, and free reading with a warm model and unavailable host. Free reading added no history. Prepared offline guided and whole-word inference passed with the model disposed before each run. The release verifier checked 516 assets, cold offline inference and 63 reference classes. Preview and ordinary exports use separate Metro cache keys. The ordinary build keeps the gate closed.

Desktop WebGPU took 7.81 s for the first guided submission including initialization. Warm medians were 168 ms guided and 122 ms continuous. KAIBIGAN took 215 and 173 ms respectively. TypeScript, focused lint and 262 tests across 21 suites passed, including cancellation, duplicate submissions, learner isolation, persistence and character activities. No physical phone was connected. Check touch accuracy, cramped writing, offline relaunch and latency on target devices with independently reviewed writers before widening access.

## Reproduce

Use the [existing local inputs](BAYA_V4_IMPLEMENTATION.md#reproducing-the-development-checks). From the repository root in PowerShell, use a separate session for the preview export so its environment cannot affect ordinary builds.

```powershell
npm.cmd --prefix apps/mobile run export:web
$env:BAYA_VERIFY_OFFLINE = '1'
node scripts/testing/verify-v4.mjs
$env:BAYA_WORD_VARIATION = '1'
node experiments/word-recognition/v4-replay.mjs
```

In a new PowerShell session, run the [touch check](../../experiments/word-recognition/v4-phone.mjs). Set `BAYA_ANDROID_SERIAL` to an authorized test device for Chrome on Android. Without it the harness uses desktop Chrome with emulated touch. Optional `BAYA_PHONE_REPORT` and `BAYA_V4_REPORT` paths must be new files.

```powershell
$env:EXPO_PUBLIC_BAYA_WORD_PREVIEW = '1'
$env:BAYA_WEB_OUTPUT_DIR = Join-Path $env:TEMP 'baya-word-mobile-v4-1213'
npm.cmd --prefix apps/mobile run export:web -- --output-dir "$env:BAYA_WEB_OUTPUT_DIR"
node experiments/word-recognition/v4-phone.mjs
```
