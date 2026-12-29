# BAYA cleanup and pronunciation update

27 December 2026 · Local working tree · No commit or deployment

The PWA now uses **71 cropped recordings** with the same educational IDs as before. **16 clips remain withheld** under the existing listening gates. The production export is **4,061,193 bytes smaller**. The biggest saving came from excluding 18 unused icon fonts. No learner database, migration, recognition policy, model selection or release switch was changed by this cleanup.

## Before and after

The checkout started at `8cce24dff21a34f639aabbdd991b9f4faac33259` with 91 modified, 436 deleted and 634 untracked paths. The existing three-tier move was already in progress. The index was clean and was left unstaged. Before the first build, a separate ZIP passed a full CRC read of all 7,396 present Git-visible files, including untracked work. Ignored files were inventoried separately. The original exports were preserved outside the repository before replacement.

| Measurement | Before | After |
|---|---:|---:|
| Present tracked plus non-ignored untracked files, excluding this report directory | 7,396 | 7,405 |
| Bytes on that same basis | 966,844,862 | 966,960,719 |
| Whole local tree, approximate decimal GB including Git, dependencies, caches, ignored research and outputs | 38.84 | 37.82 |
| Fresh Expo web export, files | 489 | 471 |
| Fresh Expo web export, bytes | 113,765,428 | 109,704,235 |
| Required offline files | 482 | 464 |
| Required offline bytes | 113,304,608 | 109,255,220 |
| Font bytes | 4,076,840 | 389,724 |
| Pronunciation bytes | 1,610,072 | 1,685,287 |
| Sum of playable clip durations | 177.494 s | 69.231 s |

The export shrank 3.57%. Keeping the supplied crops byte-exact cost 75,215 audio bytes. The visible source delta includes 106,936 bytes from cleanup and 8,921 from other work. The local tree measurement is a pair of filesystem snapshots taken during the audit and report preparation. It includes a separate 564,396,520-byte decrease in installed dependencies and other temporary-file activity. The four retired test exports account for 454,775,430 bytes moved outside the checkout. Archiving on the same drive does not reclaim disk space. The existing ignored dist was 113,659,115 bytes and was not used as the build baseline.

[Directory inventory](structure.csv) covers the original top level and mobile subtree, with visible file counts before and after. [Change ledger](changes.csv) lists the 80 added, 43 edited and 75 retired paths and checksums, excluding this report directory and unrelated concurrent work. The earlier Git deletions are outside this ledger.

## Directory guide and three tiers

| Location | Role and changes |
|---|---|
| `apps/mobile/app/`, `presentation/` | Presentation. Expo Router, dashboard and activity screens, canvas, localized text, storybook and speaker controls. The root stops audio on route changes. |
| `apps/mobile/application/` | Application. Learning, authentication, workspace services, progression, rewards and assessments. Audio playback and completion ownership now live in `audio/playback.ts` alongside the controller and platform drivers. |
| `apps/mobile/content/`, `data/` | Data. Curriculum, glyphs, audio metadata and mappings, SQLite migrations and repositories, cloud adapters and session storage. Start with `content/audio/index.ts` for sound selection. |
| `apps/mobile/ml/`, `model-bundles/`, `public/assets/models/` | Recognition logic, frozen model registries and deployment assets. The V6 profile stays active. V4 and V5 remain selectable. Classifier-only bundles stay gated. |
| `apps/mobile/assets/`, `public/`, `scripts/` | Metro assets, separately served PWA/model resources and build verification. Only generated output belongs in `dist/`. |
| `sounds/`, `Voice_cropped/`, `Gavino_Baybayin_PNG/`, `baybayin_guides_1024/`, `reference_templates/` | Original recordings, crops and reference material. Preserve independently from runtime copies. |
| `collector/`, `data-gathering/`, `data-gathering-original/` | Independent collector projects and source archives with their own packaging requirements. |
| `ml/`, root notebooks, `research/`, `experiments/`, `sandbox/`, `dev-assets/` | Training, model deliveries, datasets, tests of alternative approaches and historical exports. Outside the learner runtime. |
| `supabase/`, `packages/`, `services/`, `contracts/`, `infrastructure/`, `tests/` | Cloud migrations and functions, shared packages, service code, contracts and supporting tests. |
| `docs/`, `output/`, `scripts/` | Thesis and evaluation evidence, generated documents and developer tooling. Local Android trees, dependencies, Expo state and private configuration stay separate. |

## Audio decisions

The [87-row inventory](../../audio/cropped.csv) includes exact filenames, formats, decoded durations, sound labels, original and runtime paths, IDs, checksums, duplicate status and review reasons. All 14 AAC/M4A and 73 MP3 inputs decoded at 48 kHz. All 87 source hashes are unique. The offline copies match the source bytes. No synthesis, gain changes, trimming, denoising or transcoding was applied.

Each crop was compared with its corresponding original in `sounds/` by aligning decoded mono waveforms with cross-correlation. The lowest normalized match was 0.99878. All 71 prior source hashes also matched the earlier registry. This establishes provenance. It cannot certify the spoken content or whether each cut retains a complete onset and ending.

| Form | Playable | Decision |
|---|---:|---|
| Vowels | 3 | A, E/I and O/U as recorded. Paired vowels never stand in for isolated contextual vowels. |
| Base consonants | 14 | Preserve inherent A and the combined Da/Ra reference. |
| Upper kudlit | 28 | Separate E and I buttons, including previously approved De/Re and Di/Ri pairs. |
| Lower kudlit | 26 | Separate O and U buttons for 13 families. DoRo and DuRu remain pending paired-reading confirmation. |
| Krus-kudlit / Pangkaltas | 0 | All 14 KATINIG clips need confirmation of consonant sound versus Latin letter name. No fallback to the base syllable. |

The pending consonant files are B, DR, G, H, K, L, M, N, Ng, P, S, T, W and Y under `Voice_cropped/KATINIG/`. Also review `o/DoRo-cut.mp3` and `u/DuRu-cut.mp3`. The current curriculum has a single cancellation form. No separate Pangkaltas recording set was supplied. No independent E, I, O, U, individual D versus R readings, complete words, closed syllables, narration or feedback clips were supplied. Pantig and Salita cards use exact available sounds. Word-writing guides and listening quizzes can explicitly select approved D/R pairs. Matching and writing controls share the same registry. Unavailable forms keep the existing disabled, absent or review states.

## Consolidation and removals

- The [inventory](../../audio/cropped.csv) maps every old `assets/audio/baya/*.m4a` derivative to its replacement under `assets/audio/pronunciation/`. The old 71 derivatives are backed up. The historical A/B worksheet now links to identical AAC benchmark outputs verified against all 71 old hashes. The legacy pipeline no longer writes runtime modules.
- `application/audio/manifest.ts` became `content/audio/manifest.ts`. Pure selectors from `application/audio/pronunciationMapping.ts` moved to `content/audio/index.ts`. This removes the curriculum's reverse dependency on application code. The architecture check now covers that direction. The storybook no longer maintains a parallel list of IDs. Single-button lookup never picks one arbitrary reading for a modified glyph.
- The playback hook delegates learner ownership and completion evidence to the application. Only active controls subscribe to background events. The controller releases old players before callbacks and rejects stale events. Added regression checks cover reentrant completion, unavailable sounds, lesson coverage, word parts and both cached audio formats.
- Moved `baya_only_icon 1.1.png` unchanged to `apps/mobile/assets/branding/source/`. Consolidated the unused bundled `assets/branding/app/favicon.png` into the identical `public/favicon.png`. Preserved the public URL and updated collector documentation. Expo and HTML use the 192-pixel icon. The collector retains its independent copy.
- Six learner dashboard, achievement and reward components now import Ionicons directly. The package exports the same implementation. No font files were deleted from dependencies. Consolidated duplicate database test and mentor imports and reordered misplaced imports. No package, screen, gated preview, diagnostic utility or model was removed.
- Archived four unreferenced generated exports under the recovery directory's `exports/` tree with their relative paths intact. These were `tmp/word-ui-release` (113,645,437 bytes), `tmp/word-landscape-web` (113,645,278), `.codex-tmp/compact-web` (113,740,928) and `.codex-tmp/workspaces-web` (113,743,787). Each had 489 files, a verified manifest plus seven known hosting/build files. The previous `apps/mobile/dist` was archived the same way. The external `exports.csv` lists every file and hash. All 2,445 archived files passed a second checksum check.

## Duplicate and dependency audit

[Duplicate register](duplicates.csv) lists 1,058 groups covering 7,608 nonempty files. The scan hashed all 7,396 present Git-visible files and 6,925 additional ignored media, font and model files. It excluded installed dependencies, build caches, native generated trees, virtual environments and temporary export directories from the supplemental pass. The external `all-duplicates.csv` includes the individual ignored paths. Generated export copies were checked separately. Zero-byte placeholders were excluded from duplicate groups.

| Class | Decision |
|---|---|
| A · active | Retain 128 groups with app or independent package consumers, including repeated frames at fixed animation positions. |
| B · consolidated | One mobile favicon pair. Independent collector packaging is preserved. |
| C · obsolete | Superseded runtime derivatives, old registry locations and the generated exports itemized above. |
| D · historical | Retain 909 groups involving models, training, archives or evaluation evidence. |
| E · review | Retain 20 groups marked E. Also retain the standalone splash artwork, legacy speech-tail SVG, alternate guides, earlier screenshots, local experiments and exports still named by QA scripts. |

The classification applies to baseline groups. Git-visible duplicate groups rose from 493 to 564 because 71 byte-identical runtime copies intentionally preserve the separate source archive. Static imports and requires, curriculum mappings, Metro and Expo configuration, HTML, hosting rules, model selection, service-worker generation, test fixtures, documentation and local scripts were checked for affected paths. No visually similar but different asset was discarded. The audit retained intentionally empty category placeholders. No evidence justified changing recognition diagnostics or removing native or test dependencies.

## Verification

| Check | Actual result |
|---|---|
| Initial baseline | TypeScript reported three errors involving missing expo-modules-core and AudioPlayer types. All 119 Jest suites failed during setup before any tests ran. ESLint had 32 warnings and no errors. The production export, architecture check and eight worker/asset tests passed. |
| Baseline rerun | A concurrent dependency change installed expo-modules-core. TypeScript then passed and 119 suites passed with 1,427 tests before integration. The rerun export was 113,765,534 bytes. |
| Final source checks | TypeScript passed. ESLint passed with zero warnings. The architecture check found zero violations across 429 production sources. Jest passed 121 suites and 1,436 tests. The documented force-exit option was used, so natural shutdown was not verified. |
| Coverage | Automated tests cover all 59 lesson targets, quizzes, writing and word activities, learner and mentor screens, authentication logic, workspaces, rewards, progression, recognition, SQLite, localization and responsive layouts. These were not full manual journeys for every account or device. |
| Assets and export | 244 distinct literal asset paths matched exact case. All 50 web mascot derivatives passed. Eight Node asset and worker tests passed. The generated worker check verified 464 entries. The production comparison verified retained resources, one Ionicons font, protected model/runtime hashes and the 71 reviewed recordings. |
| Offline desktop | Chrome 159 at 1280 × 800 passed all 71 muted playback timelines, rapid switching, missing/corrupt clip recovery, storybook BA button and navigation stop, offline reload, local profile persistence and real WASM inference. |
| Physical Android | Galaxy S23 (SM-S911B), Chrome 159 at 360 × 620. All 71 muted clips decoded and advanced offline. A burst of 25 switches left one player, then zero after stop. Reloaded offline and ran V6 WASM inference with 60 outputs. The portrait orientation prompt limited storybook UI testing on the phone. |
| Cloud boundary | Local PGlite scripts passed 40 database, 21 management, 117 approval and 30 progress assertions, including the Supabase SDK with a simulated HTTP/session boundary. No hosted account, live cloud synchronization or multi-connection race was tested. |
| Model rollback | Active model check and read-only snapshot generation passed for v4, v5-hybrid and v6-final. No live switch occurred. All 11 bundle files, 70 mobile ML files, 762 public model files, 130 illustration files, 12 local migration files, 24 Supabase migrations and both 87-file source trees matched the initial hashes. |

The browser runs emulated standalone display on fresh localhost origins. Each test stopped its local server and took the test page offline. A zero tensor exercised the inference pipeline. This does not measure accuracy on handwriting samples. The physical test used Chrome. A native APK was outside this test. No iOS, Safari, subjective listening or human linguistic sign-off was performed. Browser evidence is in the recovery folder's `desktop2.log` and `phone2.log`. The checked dist is `baya-pwa-f461c87a2ed7fea0`. A subsequent independent rebuild matched every offline revision except the timestamped HTML.

## Reproduce and roll back

See [audio maintenance](../../audio/README.md) for the source, export and device checks. From `apps/mobile` run `npx tsc --noEmit`, `npm run lint`, `npm run check:architecture`, `npm test -- --maxWorkers=2 --silent --forceExit` and `npm run export:web`. From the repository root run `node --test apps/mobile/scripts/offline-worker.test.mjs scripts/optimization/verify-optimized-assets.test.mjs` and `node apps/mobile/scripts/generate-pwa-service-worker.mjs --check`.

The local recovery folder is `C:\Users\jomsa\BAYA-recovery-20261227`. Keep it private. It contains the original Git status and index, `worktree.zip`, hashes, logs, build snapshots, archived exports, `rollback.zip` and a selective restoration helper. Concurrent dependency, cloud, workspace, reward and other changes are excluded from the restoration plan. The mixed database test retains the new subscription checks.

1. From PowerShell run `python C:\Users\jomsa\BAYA-recovery-20261227\restore.py`. This only checks the 198 affected source paths and the ZIP. It passed during verification. If another edit is detected, compare that path manually and preserve the new work.
2. To reverse the cleanup, run the same command with `--apply`. The helper moves current versions to `rolled-forward/`, restores prior bytes and leaves the Git index and this report alone. Only preflight was run. Do not reset this dirty checkout to HEAD or overlay the entire original ZIP.
3. Rebuild with `npm run export:web` from the root. If an old generated snapshot is needed, copy that specific folder from `exports/` back to its original relative location only when the destination is free. The archived dist predates the baseline build.

No deployment, data migration, model activation, account operation or change to learner progress was performed on a real installation.
