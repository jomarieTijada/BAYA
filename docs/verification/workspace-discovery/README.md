# BAYA workspace discovery

## Using the feature

Learners can choose **Explore Workspaces** or **Tuklasin ang mga Workspace** in the home menu under Workspace or on My Workspaces. Search matches part of a name and ignores case. **Join with ID** opens the existing form for workspace codes and individual enrollment codes.

**Request to Join** waits for a server receipt. A new or existing pending request shows **Pending Approval**. An active member sees **Joined**, which opens My Workspaces. The mentor reviews requests in Workspace Settings. After a rejection, the learner can submit a new request. Refresh, return to the lobby or bring the app to the foreground to check a decision. Current membership checks and progress sync continue to use the existing services. Learners can belong to multiple workspaces. Each workspace has its own request, retry and approval state. In the ID dialog, use **Join another workspace** for the next code. Settings keeps a link to My Workspaces while connected and allows another request during approval.

In **My Workspaces**, select **Leave Workspace** beside a membership. Confirm the workspace name and code or cancel. A confirmed departure stops sharing through that workspace, preserves personal learning records and keeps other memberships intact. A mentor who owns another active workspace with this learner still has access through that membership. Leaving needs an online connection. A fresh request and mentor approval are required to rejoin.

Mentors choose **Private** or **Public** on Create Workspace. The default is Private. To change it later, open **Manage Workspace**, select visibility under **Workspace details** and save. The badge shows the saved value. Publishing exposes the workspace name, so keep personal information out of the name. Archived workspaces stay out of discovery even when marked Public. Restoring one resumes its saved visibility.

## Screenshots

The populated Expo screens use snapshots from isolated local PostgreSQL tests. Names and codes are test data. The Android screenshot shows the connected phone when discovery was unavailable. There is no preview route or sample catalog in the release.

| Screen | English | Filipino |
| --- | --- | --- |
| Workspace Lobby | [Desktop](lobby-en-1280.png) · [Landscape phone](lobby-en-780.png) · [Small landscape phone](lobby-en-667.png) · [Service unavailable](error-en-780.png) | [Portrait phone](lobby-tl-360.png) · [Android, 747×315](android-lobby-tl-747.png) |
| Create Workspace | [Tablet](create-en-768.png) | [Portrait phone](create-tl-360.png) |
| Workspace Settings | [Desktop](manage-en-1280.png) | [Tablet](manage-tl-768.png) |

## Implementation and rollout

| Layer | Responsibility |
| --- | --- |
| Presentation | [Lobby screen](../../../apps/mobile/presentation/components/learner/WorkspaceLobbyScreen.tsx), [visibility selector](../../../apps/mobile/presentation/components/mentor/VisibilitySelector.tsx), existing mentor cards and forms, dashboard menu, shared ID dialog, localization and Expo Router routes |
| Application | [Discovery and filtering](../../../apps/mobile/application/cloud/workspaceDiscovery.ts), [workspace service](../../../apps/mobile/application/cloud/workspaceService.ts), cloud identity verification, receipt validation, session-scoped cache fallback and existing progress services |
| Data | [Supabase gateway](../../../apps/mobile/data/cloud/gateway.ts), [workspace repository](../../../apps/mobile/data/database/repositories/workspaceRepository.ts), SQLite migration 011 and PostgreSQL functions |

1. Back up the target database. Test [202612260001_workspace_visibility.sql](../../../supabase/migrations/202612260001_workspace_visibility.sql) on a separate Supabase project with the preceding migrations installed. Then test [202612260002_leave_workspace.sql](../../../supabase/migrations/202612260002_leave_workspace.sql). Apply both transactional migrations in order before distributing the new client. No hosted migration was run during implementation.
2. Existing and new workspaces default to `private`. Both databases constrain visibility to `private` or `public`. The new procedure overloads call the existing owner and capacity checks in the same transaction. Older clients keep their original creation and update paths. Existing IDs, codes, owners, memberships, requests and progress stay in place.
3. [SQLite 011](../../../apps/mobile/data/database/migrations/011_workspace_visibility.sql) runs on startup through the [migration registry](../../../apps/mobile/data/database/migrations/index.ts). No reset or reseed of learner data is required.
4. Verify that an existing workspace starts Private. Publish it, submit a request, switch it to Private and approve the preserved request. Verify that a stale lobby submission fails and that code-based requests still work. Test with separate owner, unrelated mentor and learner accounts.

### Authorization and privacy

The existing table RLS policies and write restrictions remain in force. Workspace reads still require ownership or active membership. Owner operations inherit the verified mentor and OTP requirements. The new security-definer procedures use an empty search path, explicit grants and server-derived identities.

- `discover_workspaces()` requires an authenticated learner. Its allowlist contains workspace UUID, name, public visibility and only the caller's membership state. The UUID is an internal request reference. It cannot replace the private workspace code. No descriptions or approved mentor display fields exist in the current schema. Counts, contact details, rosters, codes, progress and learner names are omitted.
- `request_public_workspace(uuid,uuid)` locks the active public row before resolving the code internally. It delegates to `submit_workspace_request` and returns only the outcome. Existing eligibility checks, operation IDs, unique pending requests, capacity checks on approval and owner review still apply. A repeated press is locked in the UI. A network retry reuses its operation ID.
- `leave_workspace(uuid,timestamptz)` uses the authenticated learner, membership ID and original join timestamp. A departure sets `is_active=false` and records `left_at`. The existing deactivation trigger revokes associated recovery privileges. The current learner list, request list and mentor roster omit departed memberships and their old requests. The mentor restore control cannot undo a departure. Reapproval rotates the enrollment timestamp, so an old leave retry cannot remove a later enrollment.
- SQLite stores only names and UUIDs per local learner. A matching saved session owner is required for fallback after a connection failure. Cached results carry a warning and no membership actions. They may include a formerly public name until the next successful refresh. No membership request is queued offline.

## Verification

| Check | Result |
| --- | --- |
| TypeScript and Expo ESLint | Passed |
| Architecture check | 419 sources, zero violations |
| Focused Jest | 329 tests passed across 30 suites, including migrations, identity, offline behavior, UI, localization, approval, progress and management |
| Workspace approval and discovery | 117 isolated PostgreSQL checks, including six rollback checks |
| Cloud database, management and progress scripts | 40, 21 and 30 checks passed respectively |
| Responsive web rendering | Three screens in two languages at 320×568, 360×800, 667×375, 768×1024 and 1280×960. No measured horizontal overflow |
| Android installed web app | After the manifest update, a cold launch with system rotation locked opened in landscape at 747×315. The Filipino lobby stayed in landscape and its unavailable state fit without scrolling. |
| Expo web export and service worker verification | Passed, 482 precached assets |

The progress fixture predates the local module-3 rename. The test now checks the app title `Assessment` and the older SQL title `Pagsusulat ng Baybayin` under the same key. No curriculum, recognition model or progress record changed.

**Limits.** PGlite uses simulated Auth identities and serializes connections. The progress gateway check uses the installed Supabase SDK with a simulated HTTP boundary. The database checks do not cover hosted writes, concurrent database sessions or live mentor approvals on Android. On the phone, discovery returned unavailable. The new hosted procedures still need deployment. Search filters the whole returned public list on the device. Consider server pagination for a large catalog. The offline cache is a last-known snapshot with no automatic expiration.

### Reproduce checks in PowerShell

```powershell
Set-Location C:\BAYA
node scripts/test-cloud-db.mjs
node scripts/test-cloud-management.mjs
node scripts/test-cloud-progress.mjs
node scripts/test-workspace-approval.mjs
Set-Location apps/mobile
npx tsc --noEmit
npm run lint
npm run check:architecture
npx jest --runInBand --silent "data/database/__tests__|application/cloud/__tests__|presentation/components/mentor/__tests__|presentation/localization/__tests__|application/progress/__tests__|presentation/components/progress/__tests__|presentation/components/learner/(home|settings)/__tests__|application/profile/__tests__|presentation/components/layout/__tests__"
$env:BAYA_WEB_OUTPUT_DIR = '../../.codex-tmp/lobby-web'
npm run export:web -- --output-dir ../../.codex-tmp/lobby-web --max-workers 3
node scripts/generate-pwa-service-worker.mjs --check
```

## Android phone

Use a test phone with USB debugging and an authorized USB connection. Set the two Expo public variables to an isolated, migrated test project in the shell before starting Metro or building a test export. Use its publishable key. Never use a service-role key. The project's existing environment file may point at a different project.

```powershell
Set-Location C:\BAYA\apps\mobile
$env:EXPO_PUBLIC_SUPABASE_URL = Read-Host 'Isolated Supabase project URL'
$env:EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = Read-Host 'Test publishable key'
adb devices
adb reverse tcp:8081 tcp:8081
npm run copy:litert-wasm
npm run patch:expo-sqlite
npx expo run:android --device
```

For a phone with the development build already installed, run `npm start -- --dev-client --localhost` instead of rebuilding. For Chrome on Android, keep the isolated project variables above and use the following commands. This serves a separate test export locally.

```powershell
Set-Location C:\BAYA\apps\mobile
$env:BAYA_WEB_OUTPUT_DIR = '../../.codex-tmp/lobby-phone'
npm run export:web -- --output-dir ../../.codex-tmp/lobby-phone
Set-Location C:\BAYA
$env:BAYA_WEB_OUTPUT_DIR = '.codex-tmp/lobby-phone'
$env:BAYA_QA_PORT = '5055'
adb reverse tcp:5055 tcp:5055
node scripts/serve-dist.mjs
```

Open `http://127.0.0.1:5055` in Chrome on the phone. Use a learner on the phone and a mentor in a separate desktop browser. Exercise approval and rejection, rotate, switch languages, disconnect after loading the lobby, refresh and reconnect. Stop the server with Ctrl+C and remove the test mappings with `adb reverse --remove tcp:5055` and `adb reverse --remove tcp:8081` as applicable.

The native app and web manifest request landscape at launch. The app keeps its orientation lock across routes and retries on resume. In Chrome, use **Open in landscape** if a browser tab or an older installation opens in portrait. Chrome can cache the installed app's orientation separately from the script bundle. See [Chrome's manifest update procedure](https://web.dev/articles/manifest-updates#test-manifest-updates) to refresh it without deleting app data.

## Rollback

1. Run [disable-discovery.sql](disable-discovery.sql) as the database migration owner to revoke client access to the four discovery entry points and voluntary leave if installed. This keeps the existing private ID, invitation, review and synchronization procedures available. It retains saved visibility decisions.
2. Restore the previous app or static export and service worker. Leave the additive database columns and migration records in place. Avoid clearing SQLite or site data, which can erase unsynced work. Previously downloaded names can remain on offline devices.
3. Check the original ID flow and pending approvals. Before re-enabling the feature, review saved Public selections with owners. Restore the authenticated execution grants from both migrations after testing. Do not rerun its schema changes.
