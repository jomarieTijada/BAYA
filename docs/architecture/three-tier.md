# BAYA software architecture

BAYA uses three **logical layers**. The easiest way to see them is to follow one drawing. The screen collects strokes. The application checks whether those strokes match the requested character. The data layer supplies model assets and stores the attempt. The screen waits for a successful save before increasing the learner's mastery count.

[Walkthrough](README.md) · [Audit, changed files and verification](three-tier-audit.md) · [Routes](routes.md) · [Model selection](../../apps/mobile/ml/README.md) · [Word practice](../word-recognition/WORD_WRITING.md)

## Logical architecture

```mermaid
flowchart TB
  subgraph P["1 · Presentation"]
    UI["Expo Router screens, React components, canvas, dialogs and localization"]
  end
  subgraph A["2 · Application"]
    Learning["Learner, curriculum, quiz, rewards and achievements"]
    Recognition["Character and word recognition, grading and feedback decisions"]
    Online["Account, workspace, backup and offline preparation workflows"]
  end
  subgraph D["3 · Data"]
    Local["Repositories and Expo SQLite"]
    Assets["Model and template loaders, worker cache and session storage"]
    Remote["Supabase adapters, Auth, Edge Function and PostgreSQL"]
  end
  UI -->|Actions and inputs| Learning
  UI -->|Strokes and geometry| Recognition
  UI -->|Sign in, join or prepare| Online
  Recognition -->|Attempt evidence| Learning
  Learning -->|Read or commit| Local
  Recognition -->|Load verified assets| Assets
  Online -->|Snapshots and receipts| Local
  Online -->|Cache and session operations| Assets
  Online -->|Authenticated requests| Remote
```

Arrows show requests. Results and errors return to the caller. The diagram groups responsibilities, so a single use case can call several modules within one layer. For example, the writing screen passes the assessed attempt to the learner service after checking that the drawing is still current. The diagram does not represent a network hop for every arrow.

### Physical deployment

- **Browser or installed PWA** runs the Expo web bundle, React Native Web, the application rules and the local data adapters. LiteRT runs the selected TensorFlow Lite model locally using WebGPU with a WASM fallback. Expo SQLite manages `baya.db` with browser storage and connection ownership controls. A service worker caches release resources separately from learner records.
- **Static host** serves the web export. [Netlify configuration](../../netlify.toml) publishes `apps/mobile/dist`. The export checks the active model and optimized assets, copies the LiteRT runtime, applies the SQLite web patch and generates the offline manifest and worker.
- **Configured Supabase project** provides Auth, PostgreSQL tables, row-level security, remote procedures and the learner password Edge Function. Server-side checks enforce identity and membership. A local role, stored profile ID or screen guard does not authorize a cloud request.
- **Native target** shares much of the Expo app. The checked-in `ml/bayaModel.ts` reports unsupported recognition outside the browser. Metro selects `ml/bayaModel.web.ts` for web. Native sessions use Expo SecureStore, while web sessions use browser storage.

These responsibilities do not require three servers. A learner can complete local activities while disconnected once the required resources are installed. Signing in to a cloud account, joining a workspace and sending updates need connectivity.

## Where the code lives

Paths in this tree are relative to the repository root. Generated build output and unrelated research directories are omitted.

```text
apps/mobile/
  app/                          Expo Router routes and layouts
  presentation/
    components/  hooks/         Learner and mentor UI, dialogs, screens and input
    localization/               Language selector, translations and formatting
    cloud/  progress/           React context, operation hooks and display helpers
    resume/  offline/           Resume boundary and installation hook
    audio/  wordRecognition/    Playback controls and word diagnostics
  application/
    services/                   Startup, learner, curriculum, assessment and preferences
    characterActivities/        Assessment, quiz capture and writing decisions
    wordRecognition/            Segmentation, evidence, language, alignment and sessions
    rewards/  achievements/     Policy, awards, hints, wallet and reconciliation
    cloud/  progress/           Account rules, receipt validation and sync
    offline/  resume/  story/   Installation, checkpoints and story introduction
    audio/                      Playback controller, platform drivers and audio mapping
  data/
    database/repositories/      Local queries, writes and transactional receipts
    database/migrations/        Runtime SQLite schema
    database/debug/             Read-only inspector queries
    cloud/                      Supabase SDK, request mapping and stored sessions
    offline/                    Device preferences for offline preparation
  content/                      Approved curriculum, media catalog and writing rules
  ml/                           Inference, validation, runtime and model asset adapters
  model-bundles/  public/       Selection registry, models, references and web assets
  constants/  types/            Named constants and shared type declarations
  scripts/                      Export gates, worker source and architecture check
supabase/
  functions/learner-password/   Password operation endpoint
  migrations/                   Hosted PostgreSQL schema, functions and policies
packages/db/  packages/shared-types/
scripts/  ml/  experiments/      Repository tests, deployment and research tools
```

The active learner database is defined by [mobile migrations](../../apps/mobile/data/database/migrations/index.ts), [lifecycle](../../apps/mobile/application/services/localDatabase.ts) and [seed logic](../../apps/mobile/data/database/seed.ts). The separate Drizzle schema in `packages/db` and collection types in `packages/shared-types` are outside the deployed learner database path. The collector, data-gathering copies, training notebooks, experiments and rollback files support research. The `services/api`, `contracts`, `infrastructure` and root `tests` planning directories do not establish a running custom API. Executable tests are mainly in the mobile workspace and repository scripts.

### File-to-layer map

The following paths are relative to `apps/mobile`. UI bindings, workflows and repositories have separate source directories. Expo discovers routes in `app/`. The release tools use stable file paths under `content/` and `ml/` for curriculum and model selection.

| Area | Presentation | Application | Data |
|---|---|---|---|
| Launch and accounts | `app/_layout.tsx`, `presentation/components/learner/LearnerPasswordForm.tsx`, `presentation/cloud/CloudProvider.tsx` | `application/services/localLearning.ts`, `application/cloud/learnerPassword.ts`, `learnerEntry.ts`, `learnerIdentity.ts` | `data/cloud/{sessionStorage,connections,gateway}.ts`, `data/database/repositories/learnerRepository.ts` |
| Lessons and progression | `presentation/components/learner/lessons/LessonScreen.tsx`, `presentation/resume/ActivityResumeBoundary.tsx` | `application/services/{curriculumService,activityContentService,activityResumeService,localLearnerService}.ts`, `content/approvedCurriculum.ts` | `data/database/repositories/{lessonRepository,activityContentRepository,appStateRepository,learnerRepository}.ts` |
| Handwriting | `presentation/components/learner/writing/{WritingCanvas,WritingPracticeScreen}.tsx`, `recognitionPresentation.ts` | `application/characterActivities/writingAssessment.ts`, `ml/{writingRecognition,recognitionReliability,referenceBank,handwritingShape,v6Topology}.ts`, `content/writingMastery.ts` | `ml/modelAssets.ts`, `ml/bayaBundle.ts`, `public/assets/models` |
| Words | `app/learner/word-practice.tsx`, `presentation/components/learner/writing/Word*.tsx` | `application/wordRecognition/{session,service,segmentation,evidence,language,alignment,practice}.ts` | `data/database/repositories/wordPracticeRepository.ts` |
| Quizzes | `presentation/components/learner/characterActivities/{QuestionScreen,MatchingChallenge}.tsx` | `application/services/characterActivityService.ts`, `application/characterActivities/{assessment,quizWriting,curriculum}.ts` | `data/database/repositories/appStateRepository.ts` |
| Rewards and achievements | `HintButton.tsx`, `AchievementNotice.tsx`, `OriginStorybook.tsx` under `presentation/components` | `application/rewards/{policy,awards,hints,wallet}.ts`, `application/achievements/{evaluate,reconciliation,service,story}.ts` | `data/database/repositories/{rewardRepository,achievementRepository}.ts` |
| Offline and backup | `presentation/components/learner/OfflinePackageProvider.tsx`, `presentation/progress/useCloudRead.ts` | `application/offline/installation.ts`, `application/cloud/sync.ts`, `application/progress/{localProgressSnapshot,progressService}.ts` | `scripts/offline-worker.js`, `data/offline/preferences.ts`, `data/database/repositories/{attemptBackupRepository,learningRecordRepository}.ts`, `data/cloud/gateway.ts` |

**Cloud boundary.** `data/cloud/connections.ts` reuses separate mentor and learner clients. Its short-lived recovery clients do not persist sessions. `data/cloud/gateway.ts` handles the Supabase SDK, endpoint names and request parameters. `application/cloud/workspaceService.ts` decides which identity and action to use. `workspaceReceipts.ts` parses responses, while `application/progress/progressService.ts` checks ownership, totals and timestamps. The gateway never decides whether to accept a membership or credit a reward.

**Wiring and contracts.** `application/cloud/runtime.ts` connects the gateway to local profile and progress operations and installs lifecycle callbacks. `application/cloud/contracts.ts`, `types.ts` and `application/progress/contracts.ts` contain React-free contracts. `presentation/cloud/services.ts` exposes the React context and user-facing failure messages. Local services pass the existing `DatabaseConnection` contract into repositories, including the transaction handle for atomic operations. The curriculum also has an injectable `ActivityContentSource`. The optional database inspector has its own service in `application/services/databaseInspectorService.ts` with reads in `data/database/debug/inspectorRepository.ts`.

**SQLite startup.** `application/services/localDatabase.ts` coordinates opening, migration and seeding. It supplies `backfillRewards` to the migration runner. The runner performs the backfill inside the existing migration transaction. This keeps SQL in `data/database` and reward decisions in `application/rewards`. Both use the shared versioned opening grant.

## Six flows to demonstrate

### 1. Learner authentication

The form collects input and displays validation messages. `learnerPassword.ts` validates the request and stages a local registration once. A failed online request leaves that draft available for retry. Login uses the configured `learnerAuth` methods in `learnerRecovery.ts`, the `learner-password` function and a verified Supabase session. Recovery checks the remote profile, stages local identity, restores applicable records and activates the recovered profile. After successful creation or login the application clears the pending registration and remembers the selected learner. Startup checks saved session ownership before resuming. A returning learner can reopen offline when the saved role, completed registration, active profile and stored session owner agree. This check reads local storage without requesting a token refresh. Signing out or switching to an unmatched account prevents automatic entry.

### 2. Handwritten character recognition

The canvas captures normalized strokes and dimensions. `practiceInputIssue` checks canvas validity and extent. `assessPracticeWriting` invokes the existing rasterization, preprocessing and LiteRT pipeline. `modelAssets.ts` loads integrity-checked model bytes and reference images. The selected profile determines which OCR, No Class, validity, Siamese similarity (SNN), foreground structural similarity (SSIM), spatial and topology checks run. The current selection is V6 Final with topology. Older profiles and saved quiz rubrics retain their own behavior.

A No Class rejection yields no saved guess. A wrong or low-confidence character can count as a miss. The screen discards stale results and sends a recordable attempt to `localLearnerService.recordWritingAttempt`. That service revalidates the evidence and learner before saving the activity and writing rows together. Only a successful save advances the displayed mastery state. The current policy requires two valid trials per character.

### 3. Word recognition

`openPractice` checks the curriculum and active learner and reads the last practice. Normal web access requires completion of the approved modules. Development preview has a separate gate. `checkWord` sends guided fields or a freehand line to `recognizeWord`. Segmentation associates marks and groups strokes before inference. Validated tokens feed `language.ts` for Baybayin concatenation and possible readings. A gap stays uncertain. The expected word is used for evaluation after recognition.

Guided and whole-word exercises compare the observed sequence with approved spellings through `evaluateWord`. The service verifies the learner again in the transaction, persists evidence by attempt ID and returns feedback for the screen. Open writing returns readings without a graded receipt. Word practice grants no quiz points, stars or coins and is outside personal backup.

### 4. Quiz submission

`QuestionScreen` collects a choice or drawing. For writing, `quizWriting.ts` prepares the frame and `assessQuizWriting` decides whether to submit or request another attempt. `characterActivityService.submit` reloads the active learner's attempt, checks the current question and calls `evaluateAnswer`. The service saves the response before advancing. Resubmitting a saved question returns its original response. Writing failures are recorded separately. `advance` moves the cursor and invokes checkpoint rewards in the same SQLite transaction. Checkpoint prerequisites are checked when beginning an attempt.

### 5. Stars, coins, hints and achievements

`policy.ts` defines prices and rating thresholds. `awards.ts` calculates the award. For example, a completed reading topic earns one star, a 10-coin completion receipt and a 5-coin star receipt. Repeating it keeps the same receipt keys. Performance activities award up to three stars, with the second at 75% and third at 90%. `rewardRepository.ts` inserts only missing milestones. The wallet derives balances and best stars from the ledger.

A paid hint checks ownership, question state and prior use. Debit and clue commit together. SQLite enforces funds and uniqueness. Achievement reconciliation evaluates persisted evidence separately, then records unlocks and tiers. The popup reads learner-scoped notices and marks full unlocks notified after displaying them. Failure to refresh achievements leaves the educational save intact.

### 6. Offline storage and synchronization

1. The service worker prepares or verifies the versioned release. The application tests the database, model and applicable media before confirming readiness. A saved launch preference can suppress a splash screen. It cannot certify the cache.
2. Learner actions commit locally. When a linked learner is online, the web and native apps start a backup on entry, resume, reconnect and topic completion. They also retry every 30 seconds in the foreground. Personal backup requires a saved backup owner. The application suppresses overlapping backup calls.
3. `attemptBackup.ts` sends batches and records acknowledgements only after the server confirms them. `learningRecordBackup.ts` reconciles selected records, restores credits before debits and prevents older progress from replacing completed work. The backup excludes raw writing strokes. An interrupted transfer leaves unacknowledged records available to retry.
4. The signed-in learner session checks workspace membership on entry, resume, reconnect and topic completion. While online in the foreground, it checks every 10 seconds for pending approvals and every 30 seconds otherwise. Home, Settings and My Workspaces share the result. The app remembers dismissed approvals on the device.
5. For active memberships the app sends a cumulative snapshot on those events, when membership changes or after a failed upload. Settings also offers manual sync. The `sync_learning_progress` procedure checks session ownership and server-side membership. The [workspace curriculum](../../apps/mobile/application/progress/workspaceCurriculum.ts) preserves the nine established upload keys. It excludes the local Kudlit module and additional writing exercises that the older progress endpoint cannot accept. A local completion count can therefore differ from the mentor view. The generic `sync_outbox` repository exists, but these workflows use snapshots and receipts.

## Final-defense explanation

> When a learner writes a Baybayin character, the presentation layer draws the ink and shows the result. The application layer checks the handwriting and decides whether the learner earned progress. The data layer loads the model and saves the evidence. We can test the scoring rule without opening a screen and test a database transaction without drawing on the canvas. All three responsibilities can run on the learner's device. When connectivity returns, the app can synchronize eligible records with Supabase.

A useful demonstration is to complete a reading topic offline, reopen it and show that the same milestone does not pay twice. Explain the three checks separately — the UI displays the balance, the award policy chooses the amount, and the database enforces a unique receipt.
