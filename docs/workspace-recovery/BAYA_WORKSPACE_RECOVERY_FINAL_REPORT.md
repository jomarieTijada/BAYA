# Permanent learner identity and workspace recovery

Learners create a password, receive a permanent BAYA ID and enter only a workspace code to request membership. Signing back in restores the original learner. Verified email and private cards remain available for legacy and optional recovery. The mentor reviews ordinary requests and receives a warning for similar accounts in that classroom.

The old system could lose the link between local and cloud identities when browser storage disappeared. The app could then create a new learner with the same name and the database would correctly treat the UUIDs as distinct. The old SQLite cache also lacked a unique membership pair. Server joins now use durable operation IDs, one pending request and one membership per learner/workspace. Mentor decisions remain authoritative after recovery. SQLite preserves evidence of same-pair duplicates during upgrade. Different UUIDs still require proof before reconciliation.

A local Supabase project with dedicated accounts exercised real approval, backup, data loss and recovery. Windows Chrome uninstalled and reinstalled the PWA. The connected Android phone recovered after its isolated browser storage was erased and also restored an identity created on Windows. The tests checked the actual learner UUID, original approved membership, assessment history, handwriting outcome, achievements, Stars, purchased hint and offline learning. The mentor roster contained one membership for the recovered learner. The private backup and authorization tests passed, including attempts by unrelated identities and mentors to read or change protected data.

SQLite remains the offline working database. Automatic synchronization retries unacknowledged records. Immutable attempt IDs, reward sources and monotonic progress protect against common replay and conflict cases. Only the original authorized spending installation can purchase hints offline. Previously purchased hints remain available after recovery.

## Implementation locations

| Area | Files or directories |
|---|---|
| Server identity, recovery, backup and workspace API | `supabase/migrations/202611290008_*.sql` through `202611290015_*.sql` |
| Local migration and identity | `apps/mobile/database/migrations/008_workspace_identity.sql`, migration registry, workspace repository and `database/services/localLearnerService.ts` |
| Registration, sync and restoration | `apps/mobile/modules/cloud/{learnerRecovery,attemptBackup,learningRecordBackup,learnerIdentity,CloudProvider,supabaseAdapter,services}`, `modules/secureId.ts` |
| Learner and mentor UI | Learner setup and recovery routes, learner settings and cloud-account components, mentor workspace management and English/Tagalog catalogs |
| Wallet | `apps/mobile/modules/rewards/hints.ts` and server-side spending permit |
| Verification | `scripts/test-workspace-approval.mjs`, SQLite migration regression, `scripts/testing/workspace-recovery.mjs`, device and PWA browser helpers |

## Remaining limits

- Full Android **package** removal and reinstallation remains unverified. Physical Android origin erasure and recovery, and Windows package uninstall/reinstall, were verified independently.
- Previously unsynchronized records cannot be recovered after complete storage loss. Legacy cloud accounts restore only the categories they previously uploaded. Raw handwriting is excluded.
- The school must approve processing purposes, guardian authorization, retention and deletion procedures before using private backups with real learners. A formal independent security audit and production load test were outside this local verification.
- Losing the original authorized spending installation currently prevents new offline hint purchases from a recovered device. Existing purchases and earning continue.
- No production accounts or learner records were inspected, merged or changed. The identity behind the two real “jom” entries remains unconfirmed. Production migration and any individually verified record repair require separate authorization.

[Verification results and setup](BAYA_WORKSPACE_RECOVERY_TEST_RESULTS.md) · [Data mapping](BAYA_CLOUD_BACKUP_DATA_MAPPING.md) · [Duplicate reconciliation procedure](BAYA_DUPLICATE_RECONCILIATION_PLAN.md) · [Privacy and authorization](BAYA_PRIVACY_AND_AUTHORIZATION.md)

## Current implementation

Migration 202611300002 adds password enrollment, a private rate limiter, reset authorization and mentor-scoped similarity matching. Migration 202611300003 adds both Kudlit topics to the cloud catalog so all eleven curriculum completions can synchronize. See [test results](BAYA_WORKSPACE_RECOVERY_TEST_RESULTS.md) and [security details](BAYA_AUTH_SECURITY.md).

## Release and rollback

The local preview uses the published Expo bundle, the local Auth service and the local learner-password Edge Function. A hosted release needs a database backup, the repository migrations in order, the learner-password function with its server-only configuration, and an app build pointing at that same Supabase project. Keep anonymous Auth enabled for the initial device identity and verify personal backup and mentor approval in staging before release. The function accepts unauthenticated sign-in and checks the authenticated caller explicitly for setup. No production migrations or releases were performed.

If a deployment needs to be rolled back, retain the new identity mappings and synchronized data. Roll back the frontend first and preserve the password endpoint for learners already using it. Removing public IDs or restoring an old database snapshot after learners have resumed work can lose newly enrolled identities or acknowledged progress.
