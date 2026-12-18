# Word recognition verification

## Optimization verification

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| WO-01 | Baseline reproducibility | Replay both fixed manifests through the historical configurations | Identical raw tokens and decisions | All 1,360 records matched | Pass |
| WO-02 | Source contract | Check labels, hashes and paired tensors | Aligned indices and matching model inputs | All 63 indices aligned and all eight browser/reference tensors matched exactly | Pass for checked contracts |
| WO-03 | Degenerate crops | Re-run all eight historical failures | Preserve valid predictions and return a neutral response | Eight retries, zero technical failures | Pass |
| WO-04 | Correct words | Read 85 fixed words per cohort without supplying prompts | Capture exact ≥95%, token error ≤3%, mixed improvement | Capture 79/85 with 7/240 edits. Mixed 2/85 with 170/240 edits | Capture token target met; exact-word targets missed |
| WO-05 | Incorrect and indeterminate responses | Score 67 controls per source against their independent prompts | Avoid false acceptance | Capture had one false acceptance from stray ink. Mixed retried all 67 | Open |
| WO-06 | Guide confusion | Read BE/BI and BO/BU in isolation and after mark grouping | Identify whether grouping changes either prediction | Both paths read WE/WI and BO/BU, respectively | Reproduced |
| WO-07 | Offline preview and history | Submit guided and offline BATA, three incorrect responses, then restart offline | Two correct, three needs-practice, all five retained | Five decisions matched and history survived restart | Pass |
| WO-08 | Runtime compatibility | Compare 14 identical inputs across WebGPU and forced WASM | Stable raw sequences and decisions | 14/14 agreed on both | Pass on desktop |
| WO-09 | Application regression | Run mobile Jest, TypeScript and lint, then repeat word tests after the evidence-index guard | No errors | 96 suites and 1,136 tests passed, focused rerun 13/13, type check passed. Lint reported two duplicate-import warnings in AuthScreen | Pass with warnings |
| WO-10 | Release gate | Export with preview disabled and navigate to its direct route | Redirect to lessons | Browser confirmed disabled state and redirect | Pass |
| WO-11 | Pilot readiness | Exercise the private runner with synthetic fixture data and check attached devices | Record available genuine and physical evidence | Runner scored refined samples. No authorized genuine words or attached Android device | Pending genuine and physical evaluation |

The [raw integrated results](../verification/word-optimization/integrated/word-results.jsonl) preserve tokens, groups, timings and post-recognition decisions. The [browser UI records](../verification/word-optimization/offline-ui/ui.json) and [release probe](../verification/word-optimization/release/release.json) cover the two flag settings.

## Initial implementation verification

All browser profiles were disposable and local. Browser UI inputs came from synthetic trajectories traced from project glyph guides. The benchmark classified real pixels with the exported LiteRT model. No model prediction was mocked for browser verification.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| WR-01 | Registry and parsing | Round-trip each ordered class and exercise invalid modifier, punctuation and whitespace inputs | All model indices preserved and invalid units rejected | All 63 classes passed the round trip | Pass |
| WR-02 | Reconstruction and dictionary | Parse the 17 lesson pairs, enumerate shared readings, index two different words under one sequence, submit a long ambiguous input | Stored spelling remains reachable and enumeration stays bounded | Lesson spellings matched, both dictionary hits survived and the display limit was 32 | Pass |
| WR-03 | Word checking | Substitute, insert, omit and reorder units, supply an accepted alternative and simulate a technical error | Only exact accepted sequences pass, technical errors have no similarity grade | Alignment and acceptance assertions passed | Pass |
| WR-04 | Segmentation and crop preparation | Group separated bodies and detached upper/lower marks, retain noisy/touching inputs, compare a crop's model tensor with standalone input | Correct order, complete modifier, uncertainty on ambiguous fixture, identical input tensor on parity fixture | All three methods passed fixture grouping. The parity fixture matched at every float | Pass |
| WR-05 | Guided UI and persistence | Complete prerequisites on isolated QA profile, draw BATA in two boxes, submit | Raw BA + TA and a saved correct result | Both backend runs recognized BATA | Pass |
| WR-06 | Offline freehand UI | Disable Chromium network access, draw BATA on continuous canvas, submit | Local segmentation, inference, feedback and SQLite write | WebGPU read BATA correctly. Forced WASM read HA + TA on this pointer replay and returned uncertain | Offline operation passed, recognition differed |
| WR-07 | Wrong word, missing unit and extra unit | Write MATA, BA and BATATA against BATA, with network disabled | Preserve actual count and reject different sequences | Latest WebGPU and WASM runs returned needs-practice for each. The WebGPU results each had edit distance one | Pass |
| WR-08 | Ambiguous readings | Inspect IBON in matched-session held-out benchmark and upper/lower guide fixture | Present legitimate readings from actual predicted units, retain mistaken predictions | IBON matched through E/I, BO/BU and N. The upper-marked guide in a separate synthetic pair was misread WE/WI and withheld | Scoring passed, OCR error recorded |
| WR-09 | Offline restart | Reload the application while offline after five attempts | Latest attempt and local history remain available | Both UI runs resumed in freehand mode with five saved attempts | Pass for offline page reload |
| WR-10 | SQLite history and isolation | Repeat an attempt ID, submit a new ID, switch learner, inspect rewards and outbox | Two distinct attempts, no cross-owner write, no new reward or sync transaction | The real SQLite integration test passed | Pass |
| WR-11 | Release gate | Export without the preview flag, check with completed prerequisites and deep-link to the activity | Preview disabled, direct route returns to lessons | Browser confirmed both outcomes after separating Metro cache versions | Pass |
| WR-12 | Dataset and algorithm comparison | Generate both cohorts, check provenance and compare oracle, centroid, projection and hybrid on identical samples | Per-case results include failures and elapsed time | 2,720 compositions generated. Both cohorts had zero source hashes shared between splits. Four inference configurations × 170 images × two cohorts yielded 1,360 observations | Measured |
| WR-13 | Genuine words and physical Android | Check data authorization and attached devices | Use authorized samples and physical device when available | Genuine words and approved assessment list are pending. ADB listed no attached device | Pending |

## Repository checks

Before word code, the full mobile suite had 1,119 passing tests and three failures across 94 suites. The failures all involved learner logout. The test router omitted `dismissAll`, which the existing logout flow calls before replacing the route. The mock now implements that call and asserts it occurred. Migration tests were extended to check the ninth migration, added table, and preservation of existing records.

The final mobile suite passed all **1,132 tests across 96 suites**. TypeScript passed. Lint reported zero errors and two duplicate-import warnings in the existing mentor AuthScreen. Expo completed both preview and default web exports. The service worker included 258 precached assets. A separate browser launch confirmed the default build closes the practice route. `git diff --check` found no whitespace errors.

## Evidence limits

The word accuracy and latency figures refer to local desktop Chromium. UI pointer-event delivery may differ between runs. The WASM/WebGPU difference in WR-06 cannot be attributed to backend numerical precision alone. The cold-load probes recorded 8.20 s for WebGPU and 6.80 s for WASM on this host, each from a single initialization. Device latency distributions, native Android inference, long-term PWA eviction, classroom false-accept rates and approved word-reward behavior remain unmeasured.
