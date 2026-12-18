# database migration report

Apply repository migrations in filename order to an empty local Supabase project. The earlier workspace migrations provide the profiles, roster, request lifecycle, RLS and mentor ownership used below.

| Migration suffix | Change |
|---|---|
| 008 verified workspace requests | Established the verified join path, subsequently extended to recoverable learners |
| 009 learner recovery | Canonical ownership, recovery verifiers, bound installations, designated helpers and attempt limits |
| 010 personal attempt backup | Immutable outcome projection and paginated restore |
| 011 learning record backup | Private learner records, record-specific conflicts and single-installation spending permit |
| 012 workspace replay | Durable join operation IDs and checks against obsolete requests |
| 013 legacy progress restore | Verified learners can retrieve eligible legacy synced completions |
| 014 profile revision | Revision-checked display name updates |
| 015 individual enrollment | Learner-specific enrollment tickets with mentor approval |

SQLite migration 008 separately archives conflicting cached memberships and creates a unique index. Test a local upgrade and a fresh install independently. Database changes do not recover device-only records that were never uploaded. Production rollout requires an approved backup, a staged upgrade and recovery rehearsal. This run targeted the disposable local Supabase database.

