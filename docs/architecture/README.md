# BAYA · Five-minute code walkthrough

[Open the mobile source](../../apps/mobile/) · [Architecture diagram](three-tier.md#logical-architecture) · [Verification report](three-tier-audit.md) · [Route map](routes.md)

**Can a learner finish a lesson without internet, close BAYA and come back to the same progress?** Follow a reading topic through the three layers to see where the answer comes from.

## 1 · Find the three layers

Open `C:\BAYA` with **File → Open Folder** in VS Code. Expand `apps/mobile` and follow the files below.

| Source folder | What it owns | Where to look |
|---|---|---|
| [presentation](../../apps/mobile/presentation/) | Touch, navigation, screens and feedback | [Routes](../../apps/mobile/app/) · [Components](../../apps/mobile/presentation/components/) |
| [application](../../apps/mobile/application/) | Learner identity, prerequisites, scoring and rewards | [Learning services](../../apps/mobile/application/services/) · [Curriculum](../../apps/mobile/content/) · [Recognition](../../apps/mobile/ml/) |
| [data](../../apps/mobile/data/) | Transactions, model files, saved sessions and remote requests | [SQLite](../../apps/mobile/data/database/) · [Model loader](../../apps/mobile/ml/modelAssets.ts) · [Cloud gateway](../../apps/mobile/data/cloud/) · [Supabase](../../supabase/) |

## 2 · Trace a completed reading topic

| Stop | Open this file and find the named function | What to show |
|---|---|---|
| 01 | [StorybookTopicScreen.tsx](../../apps/mobile/presentation/components/learner/story/StorybookTopicScreen.tsx) → `completeTopic` | The learner taps Next. Navigation waits for the save. |
| 02 | [localLearnerService.ts](../../apps/mobile/application/services/localLearnerService.ts) → `completeTopic` | The service checks the learner and prerequisites. It groups progress and reward writes into one transaction. |
| 02 | [awards.ts](../../apps/mobile/application/rewards/awards.ts) → `rewardTopic` | Reading earns one star. The [policy](../../apps/mobile/application/rewards/policy.ts) gives 10 completion coins and 5 star coins. A new learner goes from 20 to 35 coins. |
| 03 | [rewardRepository.ts](../../apps/mobile/data/database/repositories/rewardRepository.ts) → `credit` | SQLite ignores a second receipt with the same learner, kind and source. A replay cannot pay twice. |

## 3 · Demonstrate offline learning

Use a test learner. While connected, sign in and let the PWA finish offline preparation. Keep the same browser profile and origin throughout the demo.

1. Disconnect and finish a previously unfinished reading topic. Show the balance change.
2. Close and reopen BAYA while offline. Show the saved topic, unlocked next topic and balance.
3. Repeat the completed reading topic. The same reward stays in the wallet.
4. Reconnect. For a learner with an active workspace membership, use **Settings** to sync and check the mentor dashboard. Use the first reading topic for this demonstration. The workspace upload includes nine established topic IDs. Additional writing exercises and the Kudlit module stay local for this sync. Personal backup has its own opt-in and receipts.

The [service worker](../../apps/mobile/scripts/offline-worker.js) caches release files. [SQLite](../../apps/mobile/application/services/localDatabase.ts) keeps learner records. [Startup](../../apps/mobile/application/cloud/learnerEntry.ts) checks the saved owner locally. A first sign-in, account recovery, workspace operations and uploads require connectivity. Clearing site data can remove both the package and local records.

## 4 · Show the evidence

From the repository root, run these commands with dependencies installed. They use temporary data and require no hosted credentials. The local progress test uses Node 22.18 or later for TypeScript support.

```powershell
npm run check:architecture --workspace=apps/mobile
npm test --workspace=apps/mobile -- --runInBand --forceExit data/database/__tests__/database.test.ts -t "offline completion survives"
node scripts/test-cloud-progress.mjs
```

The [restart test](../../apps/mobile/data/database/__tests__/database.test.ts) uses a real temporary SQLite file and a simulated connection. The [progress test](../../scripts/testing/progress-gateway.mjs) sends a snapshot through the installed Supabase client to an isolated PostgreSQL fixture with simulated sessions and HTTP. See the [audit](three-tier-audit.md) for browser and deployment coverage.

## A short defense answer

> The screen receives the learner's action. The application checks the rules. The data layer saves the result on the device. All three can run inside the installed web app, which is why a lesson can finish offline. When connectivity returns, the app can share eligible progress with a mentor through Supabase.
