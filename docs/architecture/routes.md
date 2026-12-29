# Application routes

`apps/mobile/app` is the Expo Router entry tree. Routes compose feature screens,
read navigation parameters and connect navigation. Call the application services
in `application/services` and the relevant feature modules. Keep SQL in the data
layer, recognition in `ml` and the recognition modules, and reusable UI in
`presentation/components`. See the [three-tier architecture](three-tier.md).

- `_layout.tsx`: root providers and navigation.
- `index.tsx`: role selection and saved learner entry.
- `learner/`: onboarding, home, profile, achievements, settings, lessons,
  dynamic lesson/activity routes and workspace entry/account routes.
- `learner/adventure` opens the five Values Adventure stories from learner home.
  In development, `debug/adventure-preview` opens the same picker without signing in.
  Edit [story text and illustrations](../../apps/mobile/content/adventureStories.ts)
  or the [story player](../../apps/mobile/presentation/components/learner/adventure/AdventureScreen.tsx).
  [Writing prompts](../../apps/mobile/presentation/components/learner/adventure/AdventureWriting.tsx)
  use Word Level's freehand checker in the browser. An exact match to the page's Baybayin
  answer unlocks the next step. On native builds the learner compares the answer manually.
- [`learner/workspaces/lobby`](../verification/workspace-discovery/README.md) lists public workspaces and reuses the ID join form.
- `mentor/`: authentication, registration, verification, recovery and progress.
- `mentor/workspaces/`: selection, creation, management and dynamic dashboard.
- `debug/`: development diagnostics. Database inspection additionally requires
  `EXPO_PUBLIC_ENABLE_DB_INSPECTOR=true`; production cannot enable it.

The former top-level achievements, activities, authentication, handwriting, home,
lessons, onboarding, profile, progress and settings folders held planning READMEs,
not routes. Their responsibilities are implemented under the learner and mentor
trees. No actual route was deleted or renamed in this cleanup.

Preserve dynamic route names, layouts, deep links and authentication redirects.
Do not infer that a route is unused from ordinary import counts.
