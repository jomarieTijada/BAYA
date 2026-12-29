# BAYA · Offline-first learner app

Open `C:\BAYA` in VS Code and expand `apps/mobile`. These directories contain the three layers of the same Expo application.

| Folder | Responsibility | Start here |
|---|---|---|
| [presentation/](presentation/) | Screens, hooks, text, interactions and feedback | [Storybook screen](presentation/components/learner/story/StorybookTopicScreen.tsx) |
| [application/](application/) | Learning, accounts, assessment, rewards and synchronization | [Local learner service](application/services/localLearnerService.ts) |
| [data/](data/) | SQLite, migrations, repositories, offline preferences and remote requests | [Reward repository](data/database/repositories/rewardRepository.ts) |

Expo Router uses [app/](app/) for route discovery. The [approved curriculum](content/README.md) and [model pipeline](ml/README.md) retain their release paths. The production handwriting target is the web PWA. [Scripts](scripts/) build and verify the offline package.

## Follow a save

The screen requests completion. The application checks ownership and prerequisites, calculates rewards and coordinates a transaction. SQLite commits the attempt and each unique reward. After online installation and sign-in, the learner can resume offline when the saved session matches. Eligible uploads run separately.

## Checks

Run from this directory after reading [AGENTS.md](AGENTS.md).

```powershell
npm run check:architecture
npx tsc --noEmit
npm run lint
npm test -- --runInBand --forceExit
npm run export:web
```

[Code walkthrough](../../docs/architecture/README.md) · [Architecture and flows](../../docs/architecture/three-tier.md) · [Routes](../../docs/architecture/routes.md) · [Verification](../../docs/architecture/three-tier-audit.md)
