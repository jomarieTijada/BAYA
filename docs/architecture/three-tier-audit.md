# BAYA architecture audit and verification

[VS Code walkthrough](README.md) · [Architecture, Mermaid diagram and defense explanation](three-tier.md)

## Scope and baseline

The starting point was the existing working tree on `codex/baya-learning-pwa-v5`, including its uncommitted UI, recognition, content, test and asset changes. The comparison uses the mobile source as found at the start of the audit. Comparing with Git HEAD alone would also count unrelated work.

The review covered the Expo entry points, mobile TypeScript dependency graph, services, storage, worker and export paths, Supabase deployment files, workspace packages and supporting test and research directories. The collector and historical copies are separate from the learner runtime. The audit did not revalidate research datasets or every archived experiment.

BAYA already had **partial three-tier separation**. Expo Router, curriculum manifests, assessment evaluators, the LiteRT recognition pipeline, database lifecycle, content repositories and Supabase services had clear roles. The main problems were SQL leaking into views and rules, ownership and grading decisions in screens, and client initialization inside React. The refactor retains feature-oriented folders and existing import paths where possible.

| Area | Before | After |
|---|---|---|
| Story and achievements | The story checked SQLite directly. The popup queried ledger entries, deduplicated tiers and wrote notification flags. | Story and achievement services capture ownership and prepare notices. Acknowledgement remains after display and is scoped to the captured learner and IDs. |
| Lesson and quiz persistence | Services repeated state reads, writes, ID creation, default learner creation and completion queries. | Shared state and learner repositories own the SQL. Services retain eligibility, parsing, validation, transaction scope and retry decisions. |
| Handwriting | Practice built the evidence record and decided which rejections counted as misses. Quiz UI decided whether a prediction could be scored. | React-free writing assessment owns both decisions. The screens handle capture, cancellation, display and navigation. Model bytes and cached reference images have a dedicated loader. |
| Word practice | Route code checked access and learner changes, invoked recognition, chose when to save and evaluated individual fields. | A session use case manages access, recognition, account checks and grading. A separate repository persists evidence. The route retains canvas state and display choices. |
| Coins and hints | Policy and SQLite writes shared functions. A button opened the database to combine wallet and hint reads. | Policy, award calculation and redemption stay in application code. The reward repository handles ledger and hint SQL. The UI requests one hint state. |
| Identity and cloud | Credential handling lived in the form. React context, types and service setup were coupled. | A password workflow owns registration retries and session entry. Contracts stand alone. The cloud gateway owns SDK calls. Account, workspace and sync services validate identities and receipts. The provider manages React subscriptions. |
| Offline and sync | The provider registered workers, persisted flags and decided when to validate. Backup functions queried SQLite directly. | Installation coordinates verification. Preference storage is separate. Sync tasks control overlap and retry eligibility. Backup repositories store attempts, learning records and receipts. |
| Folder boundaries | Local use cases lived beside SQLite internals. Supabase connections and workspace rules shared a module. | Local services now live in `application/services`. Cloud storage, connection setup and transport live in `data/cloud`. The source lives under the three physical directories in `apps/mobile`. |
| Dependencies | Content imported media and icon types from UI files. Cloud and progress contracts referenced each other through a React module. | Content and icon contracts have independent files. Shared cloud result and workspace types break the type dependency loop. No runtime import cycle was found in either scan. |

## Checks and results

| Verification | Result |
|---|---|
| Baseline in the working tree | TypeScript and lint passed. 1,287 Jest tests passed in 110 suites. |
| Incremental regression runs | 139 database and progress tests, 116 reward, story and related tests, 143 writing and quiz tests, and 60 cloud, profile and offline tests passed. Selections overlap. |
| Final TypeScript, Expo lint and Jest | Passed. 1,314 tests in 111 suites. Architecture-specific coverage includes notice ownership, credential validation, registration retry, overlapping backups, missing acknowledgements, saved learner entry, offline restart and filtering unsupported progress IDs. The total also includes separate curriculum work in the shared checkout. |
| Architecture checks | Initial rules found 47 issues across 32 of 364 original sources. The expanded rules flagged 87 across 49 of the same 364 files, including old service imports under `database/`. The expanded check reported zero findings in 398 sources. A finding represents a rule match, and a file can match several rules. |
| Local restart and reconnect | A temporary SQLite file retained the same profile and completed topic. The 20-coin starting balance rose to 35 with one star and stayed there on replay. The test observed no gateway calls during offline work and one progress submission after simulated reconnection. |
| Progress integration | The application and installed Supabase client ran against PGlite with a simulated HTTP boundary and session. A mismatched account made no RPC request. Repeated sync left one completed topic in the mentor dashboard. |
| Isolated PostgreSQL via PGlite | 40 schema and identity checks, 21 management checks, 30 progress checks and 62 approval checks passed. Coin migration, replay, pricing and balance checks also passed. |
| Node worker and asset tests | Eight passed, covering cache corruption, interruption, range requests, updates and export asset checks. |
| Production web export | Passed pre-export model verification and 50 optimized asset checks. Expo generated the web bundle and the post-export worker indexed 482 assets. |
| Desktop Chrome and physical Android Chrome | Both WebGPU runs verified 236 references across 59 classes on the selected V6 topology profile and preserved an unresolved middle word unit. Each discarded the compiled model, disconnected the local test host and passed cold offline inference with 482 verified assets. The Android device was a Samsung SM-S911B. |

A separate character-mark validation edit arrived after the full run and export. TypeScript, the architecture check and 76 tests in five writing, quiz and progress suites passed on that revision. The full suite and browser results above refer to the earlier build.

### Recognition comparison

The browser replay used the existing `scripts/testing/verify-v4.mjs` harness and read-only model snapshots. The pre-refactor run substituted the saved original `ml/referenceBank.ts` and `ml/bayaModel.web.ts` into the same harness. This comparison predates the separate expansion of lesson content and applies to the recorded recognition inputs. Each run used the first original drawing per target from the local `tmp/v6/common.jsonl` fixture, then constructed guided and freehand word cases. The selected input file had SHA-256 `6a2f079c4a982192081547ffb5d2fd20861b0b19e9e45bc3754dd816f7019b6a`.

| Profile | Matching character records | Matching word records |
|---|---:|---:|
| V4 | 59 / 59 | 34 / 34 |
| V5 Hybrid, OCR + SNN + SSIM | 59 / 59 | 34 / 34 |
| V6 Final, spatial | 59 / 59 | 34 / 34 |
| V6 Final, spatial and topology (active) | 59 / 59 | 34 / 34 |

The comparison excludes per-drawing elapsed time. It compares the harness outputs, including character predictions, confidence, verdicts and word statuses. A rejection on both runs is a match. These results establish regression parity on the sampled inputs only. They provide no estimate of accuracy for new learners. The full suite separately tests screen behavior, saved rubrics and model bundle hashes. No model was reselected on disk.

### Repeat the main checks

From the repository root in PowerShell with the existing workspace dependencies installed and Chrome available for browser verification:

```powershell
Push-Location apps/mobile
npx tsc --noEmit
npm run lint
npm run check:architecture
npm test -- --runInBand --forceExit
Pop-Location
node scripts/test-cloud-db.mjs
node scripts/test-cloud-management.mjs
node scripts/test-cloud-progress.mjs
node scripts/test-coin-rewards.mjs
node scripts/test-workspace-approval.mjs
node --test apps/mobile/scripts/offline-worker.test.mjs scripts/optimization/verify-optimized-assets.test.mjs
npm run export:web
$env:BAYA_VERIFY_OFFLINE = '1'
node scripts/testing/verify-v4.mjs
# Optional second run with an unlocked, authorized Android phone.
# $env:BAYA_ANDROID_SERIAL = '<serial from adb devices>'
# node scripts/testing/verify-v4.mjs
# Remove-Item Env:BAYA_ANDROID_SERIAL
Remove-Item Env:BAYA_VERIFY_OFFLINE
```

The SDK integration test uses Node 22.18 or later for TypeScript support. The optional before/after replay requires the original loader sources and local research fixtures. The commands above verify the current checkout. The architecture check is a standalone npm script and leaves release gates unchanged.

## What the guard covers

[The check](../../apps/mobile/scripts/check-architecture.mjs) uses the existing TypeScript parser. It reads the production mobile source directories, resolves local relative and `@/` paths and checks default and web graphs. It detects direct SQLite operations outside the data boundary, selected UI access to storage and network APIs, dependencies on presentation from non-UI code, any data-layer import of application modules and runtime import cycles. The guard also rejects direct Supabase SDK calls outside `data/cloud` and checks for cloud dependencies in local learning services, curriculum, assessments, rewards and word recognition. Temporary invalid examples verified that the guard catches direct API calls, remote dependencies in a quiz, UI access to cloud storage, reverse dependencies and cycles.

Static rules cannot prove that every business decision is in the correct layer. They rely on directory and file conventions and literal module references. Tests, generated files, third-party packages, arbitrary computed imports, SQL scripts and server code require other checks or review.

## Remaining limits

- Expo routes, approved content, model implementations and static assets retain stable release paths. The file map distinguishes those roles. Application services use repository functions and a shared connection contract. The gateway type follows its implementation, so a change in SDK response shape can still require updates to validators.
- The hosted integration harness requires a separate Supabase test project and two confirmed test mentors. Those settings were unavailable. Local tests cover the SDK and SQL with simulated sessions and HTTP. Hosted Auth, email delivery and concurrent cross-device races remain unverified. No hosted records were changed.
- The Android and desktop browser checks covered the recognition harness and the release worker. They did not exercise every screen, a live account, a native app or iOS. The restart and reward checks ran through application services using SQLite. The Jest command uses forced exit. React test-update and preload warnings were present at baseline.
- The original eleven-topic curriculum changed to fifteen topics in a separate edit during verification. The refactor preserved those edits and updated the cloud snapshot, test fixtures and checks for the expanded set. No database migration, model weight, threshold, reward amount or release gate changed in this refactor. There was no production deployment.

## Source relocation

All paths below are relative to [apps/mobile](../../apps/mobile/). The source was reorganized in place. No separate editor project is needed.

| Previous location | Current location | Responsibility |
|---|---|---|
| `components/`, `hooks/`, `localization/` | [presentation](../../apps/mobile/presentation/) | Rendering, input, translations, layout and navigation |
| UI providers, hooks and controls under `modules/` | [presentation/cloud](../../apps/mobile/presentation/cloud/), [progress](../../apps/mobile/presentation/progress/), [audio](../../apps/mobile/presentation/audio/), [resume](../../apps/mobile/presentation/resume/), [offline](../../apps/mobile/presentation/offline/), [wordRecognition](../../apps/mobile/presentation/wordRecognition/) | React bindings separate from feature rules |
| `database/services/` | [application/services](../../apps/mobile/application/services/) | Curriculum, activity content, checkpoints, local learner and resume |
| `database/lifecycle.ts` | [localDatabase.ts](../../apps/mobile/application/services/localDatabase.ts) | Open SQLite, apply migrations, supply reward backfill and seed approved content |
| `localization/storage.ts` | [languagePreference.ts](../../apps/mobile/application/services/languagePreference.ts) and [language.ts](../../apps/mobile/application/language.ts) | Validate the device preference and call the state repository |
| Non-UI features in `modules/` | [application](../../apps/mobile/application/) | Achievements, audio, character activities, offline preparation, resume, rewards, stories and word recognition |
| `modules/cloud/supabaseAdapter.ts` | [cloudServices.ts](../../apps/mobile/application/cloud/cloudServices.ts), [workspaceService.ts](../../apps/mobile/application/cloud/workspaceService.ts), [workspaceReceipts.ts](../../apps/mobile/application/cloud/workspaceReceipts.ts), [failure.ts](../../apps/mobile/application/cloud/failure.ts), [gateway.ts](../../apps/mobile/data/cloud/gateway.ts) | Identity and receipt decisions are separate from the SDK |
| `modules/progress/supabaseProgress.ts` | [progressService.ts](../../apps/mobile/application/progress/progressService.ts) | Validate session ownership, snapshots and remote results |
| `modules/cloud/config.ts`, `sessionStorage.ts` and SDK wiring | [data/cloud](../../apps/mobile/data/cloud/) | Connection setup, session persistence and transport |
| `modules/offline/preferences.ts` | [data/offline](../../apps/mobile/data/offline/) | Browser preferences |
| SQLite files in `database/` | [data/database](../../apps/mobile/data/database/) | Connection, migrations, seed, SQL repositories and database tests |
| `database/debug/databaseInspectorService.ts` | [databaseInspectorService.ts](../../apps/mobile/application/services/databaseInspectorService.ts) and [inspectorRepository.ts](../../apps/mobile/data/database/debug/inspectorRepository.ts) | Overview orchestration and read-only diagnostics |

The root [README](../../README.md), [mobile README](../../apps/mobile/README.md), [walkthrough](README.md), [route guide](routes.md) and [file map](three-tier.md#file-to-layer-map) point to the new paths. Expo route names, public URLs and model paths remain stable. The image registry, generator, asset checks, audio tooling, word replay and browser verification scripts follow the relocated source files.

The [progress integration test](../../scripts/test-cloud-progress.mjs) uses [the installed client and a local SQL fixture](../../scripts/testing/progress-gateway.mjs). The fixture compares the evaluated curriculum with the eleven topics in the tested Supabase migration. Four additional local topics are outside that migration. The app preserves its existing nine-topic upload contract, excluding the separate Kudlit module and newer writing extensions. All completed topics remain in SQLite.
