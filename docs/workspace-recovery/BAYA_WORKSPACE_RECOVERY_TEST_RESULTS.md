# Workspace recovery verification

Tests ran on an isolated local Supabase project using synthetic accounts. The database was rebuilt from all repository migrations through 202611300003. The browser used the production-mode Expo web export with local Auth and PostgREST endpoints. Private values were held by the test process and omitted from the saved evidence.

| Scenario | Observed result |
|---|---|
| Windows installed PWA | Chrome installed the PWA, uninstalled it, cleared the QA origin, verified an empty learner database, reinstalled and restored the original UUID. |
| Physical Android Chrome | Cleared the dedicated QA origin on the connected phone and verified an empty SQLite database. Recovery restored the approved workspace and previously backed-up learning. An Android WebAPK package uninstall/reinstall was not verified. |
| Windows to physical Android | The phone recovered the learner created on Windows, with the same UUID and purchased hint. A separate local learner with the same display name had a different UUID and empty progress. |
| Existing email account | A separate verified learner signed in through the recovery UI using a real OTP delivered by local Supabase to Mailpit. The original UUID and an older synced topic were restored without creating a card. |
| Mentor workflow | Five concurrent calls returned one pending request. A mentor approved it in the management screen. After recovery the roster contained exactly one membership for the UUID. Two sessions observed revocation and stale replay failed. |
| Learning data | Completed six topics in the activity UI. The harness exercised matching, hint purchase and writing persistence through application services. Actual local inference produced the handwriting result. Compared result fields, assessment state, ledger entries and hint contents before and after recovery. |
| Offline | A topic completed after disconnecting was absent on a clean restore. After downloading the 258-asset package and validating runtime dependencies, the restored app cold-navigated and completed another topic offline on both platforms. |
| Responsive UI | Registration recovery action, mentor approval and manual backup were reachable at all nine requested sizes. Masked recovery inputs fit at each width. Switched between Tagalog and English and verified translated recovery on screen. Native keyboard occlusion was not separately measured. |
| Local migration | Archived duplicate memberships with the same UUID pair, preserved the inactive state, a separate same-name learner, and the original historical attempt. A new duplicate insert failed. |

Automated results: 93 mobile Jest suites, 1,116 tests passed. The strengthened SQLite regression was also rerun in its 19-test suite. TypeScript, Expo lint and production web export passed. Workspace and recovery SQL tests passed 62 assertions, including multi-device reward replay, insufficient funds, helper authorization, one-time use and enrollment. The original cloud database suite passed 40 assertions. The mentor-capacity suite and all six offline worker tests passed. PostgreSQL-in-WASM tests use simulated Auth claims. The browser tests use real local Supabase Auth, independent network requests and PostgreSQL.

[Windows and cross-device assertions](../verification/workspace-recovery/desktop-recovery.json) · [Physical Android assertions](../verification/workspace-recovery/android-recovery.json) · [Blank landscape recovery form](../verification/workspace-recovery/blank-recovery-landscape.png)

## ID and password verification

| Case ID | Description | Steps | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| ID-01 | Concurrent enrollment | Register two learners and retry each setup concurrently | One permanent ID per learner | Both retries returned their original ID and the learners received distinct IDs | Pass |
| ID-02 | Sign-in authorization | Try lowercase ID, wrong password and reset without proof | Authorize only valid credentials | Valid sign-in returned the original UUID and both invalid calls failed | Pass |
| ID-03 | Duplicate review | Submit two identical names and a spelling variant | Warn in owning workspace | Mentor saw both warnings and approved distinct learners separately. Unrelated learner was denied | Pass |
| ID-04 | Password reset | Consume private proof and try it again | Preserve owner and prevent reuse | New password restored existing membership, original password and proof reuse failed | Pass |
| ID-05 | Verified-email migration | Enable ID login on an existing password account | Preserve UUID and email password | Both sign-in methods succeeded with the original password | Pass |
| ID-06 | Reinstall | Erase QA origin and sign in with ID and password | Recover acknowledged records and workspace | UUID, roster count, Star transactions and hints matched on Windows and Android Chrome | Pass |
| ID-07 | Rate limiting | Submit repeated incorrect passwords | Limit requests | Received HTTP 429 | Pass |
| ID-09 | Optional recovery card | Back up an attempt before issuing any card, then sign in from a fresh session | Recover the attempt with ID and password | Original attempt ID was returned | Pass |
| ID-10 | Removal across installs | Revoke membership and start a fresh password session | Preserve learner identity and deny workspace access | Original learner UUID was returned with no active membership | Pass |
| ID-08 | Curriculum sync | Submit all approved topics | Accept Kudlit and reach full progress | All 30 cloud-progress assertions passed | Pass |

Run `node scripts/testing/learner-password.mjs` with the local test keys for the Auth, migration and duplicate-review checks. The first physical Android clean-storage run passed. A later repeat encountered Xiaomi App Lock before Chrome opened. Android package uninstall and reinstall remain unverified.

## Reproducing the isolated test

1. Install the repository dependencies, Docker, Supabase CLI, Windows Chrome and Android platform tools. Reserve unused ports 54321–54324 and web origins 51982 and 51984. These two web origins are disposable and the harness clears them.
2. Initialize a **new** Supabase CLI project in an empty directory. Copy the repository's `supabase/migrations` and `supabase/templates` directories there. In the generated config enable anonymous sign-ins and set the Auth email magic-link template content path to `./supabase/templates/magic-link.html`. Mailpit must expose port 54324 so the legacy test can receive its OTP.
3. Copy the learner-password function into the disposable project. In that disposable directory run `supabase start -x studio,imgproxy,storage-api,realtime,edge-runtime,logflare,vector,supavisor,postgres-meta` and `supabase db reset --local --no-seed`. Do not link a remote project. Serve the local function with `supabase functions serve learner-password --no-verify-jwt`. Setup verifies the caller with Auth. Load the local publishable and secret keys from `supabase status -o json` into process variables without printing them. The test process uses `BAYA_QA_PUBLIC` and `BAYA_QA_SECRET`. Only the publishable key belongs in the frontend.
4. From a disposable repository checkout set `EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the local publishable key. Run `npm run export:web --workspace mobile`. In separate terminals serve the export with `node scripts/serve-dist.mjs`, setting `BAYA_QA_PORT` to 51982 and 51984 respectively.
5. Run `node scripts/testing/workspace-recovery.mjs` for the Windows pass at 51982. For a physical second-device check set `BAYA_SECOND_ANDROID_SERIAL` to an authorized device and reverse the local API port with `adb -s SERIAL reverse tcp:54321 tcp:54321`. For the phone's own fresh-storage pass use `BAYA_ANDROID_SERIAL` and port 51984. Keep the phone unlocked. The harness generates separate mentor and learner credentials and writes only assertion names and a screenshot of an empty form.
6. Remove the QA API reverse, stop the two QA web servers and run `supabase stop` in the disposable project's directory. Do not reset an existing developer database or clear the user's general Chrome storage.
