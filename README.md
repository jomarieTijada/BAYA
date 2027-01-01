# BAYA

BAYA is a monorepo for a landscape-first Baybayin learning PWA, mentor workspaces, handwriting recognition and supporting thesis research tooling.

## Explore the offline-first app

Open this repository in VS Code and expand [apps/mobile](apps/mobile/). The three folders below contain the learner app. Start with the [five-minute walkthrough](docs/architecture/README.md) or jump to the [architecture diagram](docs/architecture/three-tier.md#logical-architecture).

| Layer | Follow a reading lesson | Main folders in `apps/mobile` |
|---|---|---|
| 01 · Presentation | Shows the story and receives the learner's tap | [presentation](apps/mobile/presentation/) · [Expo routes](apps/mobile/app/) |
| 02 · Application | Checks prerequisites and decides what the learner earns | [application](apps/mobile/application/) · [services](apps/mobile/application/services/) |
| 03 · Data | Saves progress and reward receipts on the device | [data](apps/mobile/data/) · [SQLite](apps/mobile/data/database/) · [cloud](apps/mobile/data/cloud/) |

After online setup, a returning learner with a matching saved session can practice and save work offline. The service worker caches the application and model. SQLite stores progress. Connected accounts can synchronize eligible records with Supabase.

## Repository structure

- `apps/mobile/` — Expo SDK 57 application; the deployed learner recognition path is the web/PWA build.
- `packages/shared-types/` — shared handwriting and collection domain types.
- `packages/db/` — Drizzle SQLite schema, migrations, and repositories.
- `ml/` — ResNet18 deployment tooling, rollback models, preprocessing validation and dataset auditing.
- `docs/` — project and database documentation.
- `services/` — service-side work kept outside the mobile workspace.
- `infrastructure/` — infrastructure notes and future deployment material.

## Common commands

Run these from the repository root:

```powershell
npm install
npm run mobile
npm run web -- --clear
npm run db:generate
```

For web development, `npm run web -- --clear` starts the Expo app in
`apps/mobile` and resets Metro's cache. Stop an existing development server with
Ctrl+C before restarting. Running `npx expo start` directly from `C:\BAYA`
targets the monorepo root, which is not the Expo application and has no `App`
entry file. To use Expo commands directly, first run `cd C:\BAYA\apps\mobile`.

See `apps/mobile/AGENTS.md` before changing the Expo application and `ml/README.md` for ML validation commands.

## Environment Configuration

The Expo app uses `apps/mobile/.env`. From `C:\BAYA`, create it once from the
public template (the command copies over an existing file, so skip it if already configured):

```powershell
Copy-Item apps/mobile/.env.example apps/mobile/.env
npm run web -- --clear
```

| Variable | Required? | Default | Purpose |
|---|---|---|---|
| `EXPO_PUBLIC_ENABLE_DB_INSPECTOR` | No | `false` | Set to lowercase `true` to enable the existing `/debug/database` tool for local debugging. |

Missing, empty, or unsupported values leave the inspector disabled. Independent local learning needs no backend configuration. Online workspaces require the public Supabase URL and publishable key. Keep the flag false for shared and production builds;
it controls a debugging screen, not authentication or authorization.

Root npm scripts run Expo inside `apps/mobile`, where Expo loads `.env` and
inlines static `process.env.EXPO_PUBLIC_*` references into client JavaScript.
After changes, stop Expo, restart with the command above, and reload the app. Production
changes require a new export. Do not create a second `.env` at the repository root.

Never put secrets in frontend configuration: `EXPO_PUBLIC_` values are public in
the built app. `.env` is Git-ignored to keep local settings and any accidentally
added credentials off GitHub. Commit `.env.example`: it intentionally contains
only a safe default and explanatory comments and is safe to share publicly.

Netlify builds work without a local `.env`. If an override is needed, configure
the variable in Netlify's environment settings for the appropriate deploy context
and make it available to builds, then rebuild. Leave the inspector unset or false
in production. Existing Node/npm settings stay in `netlify.toml`.

See [environment configuration details](docs/development/environment.md) for the
configuration audit, loading rules, security boundaries, and verification commands.

## Mobile architecture

Read the [three-tier architecture and defense guide](docs/architecture/three-tier.md) for the layer diagram, directory map and six worked examples. The [audit and verification report](docs/architecture/three-tier-audit.md) lists the changed files and remaining boundaries. Run `npm run check:architecture --workspace=apps/mobile` to check imports, cycles and direct storage access.

See [the content architecture guide](apps/mobile/content/README.md) for adding approved modules, topics, activity types and local/remote media. [The cleanup report](docs/CODEBASE-CLEANUP-REPORT.md) records asset moves, experiments retained outside production, and verification results.

## Local research files

Training notebooks live under `ml/notebooks/`. Private research archives stay local. A web export includes the selected model's runtime weights, embeddings and reference images. See the [V8 import and verification guide](docs/implementation/BAYA_V8_INTEGRATION.md) before selecting a candidate.

## Recognition and deployment

This branch selects **V8 `F-review-1`**. A fresh checkout needs the authorized
fixed_02 archive before building. Follow the [V8 setup instructions](docs/implementation/BAYA_V8_INTEGRATION.md#fresh-checkout)
to restore the weights, embeddings, templates and verification files. These
files are excluded from Git. A Git-based build needs them provisioned too.

Run `npm run build` from the repository root to export and verify the web app
locally. To publish manually, drag the `apps/mobile/dist` folder into Netlify
with `index.html` at the top level. The build never logs in or uploads files.

The verified selector generates `apps/mobile/ml/bayaActiveModel.json` and
`bayaBundle.ts` together. The export checks the current selection and its asset
hashes before bundling. See the [recognition guide](apps/mobile/ml/README.md)
for verification and the limits of the evaluation. Selecting this model for the
thesis build does not establish independent validation or production approval.

Word practice unlocks in the web app once the active learner completes all
the topics in the approved curriculum. Practice has no quiz points
or wallet rewards. See the [word writing guide](docs/word-recognition/WORD_WRITING.md).

| Responsibility | Location |
|---|---|
| Expo routes and guards | apps/mobile/app |
| Lessons and approved content | apps/mobile/presentation/components/learner, apps/mobile/content |
| Canvas and recognition feedback | apps/mobile/presentation/components/learner/writing |
| Preprocessing and LiteRT runtime | apps/mobile/ml |
| Local learning use cases | apps/mobile/application/services |
| SQLite profiles, attempts and progress | apps/mobile/data/database |
| Account, workspace and progress rules | apps/mobile/application/cloud, apps/mobile/application/progress |
| Remote requests, clients and session storage | apps/mobile/data/cloud |
| Shared loading and progress displays | apps/mobile/presentation/progress |
| Mentor approval and workspace screens | apps/mobile/presentation/components/mentor |
| Shared dialogs, menus, buttons, notifications | apps/mobile/presentation/components/ui |
| PostgreSQL schema and RLS history | supabase/migrations |
| Original training artifacts | research/models, research/notebooks, ml/training |
| Recoverable legacy runtime models | ml/rollback |

Online features require EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY from apps/mobile/.env.example, applied migrations, and the matching Supabase Auth configuration. Never use a service-role key in the client. Pending learner join requests require mentor approval before membership is created. See docs/workspace-approval-report.md for hosted-environment limitations.

Validation: from apps/mobile run npx tsc --noEmit, npm run lint, and npm test -- --runInBand --forceExit. From the root run npm run export:web and node scripts/test-workspace-approval.mjs.
