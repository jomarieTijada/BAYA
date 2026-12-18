# cloud backup data mapping

| Data | Cloud identity and restoration rule |
|---|---|
| Profile | Canonical UUID, public ID and revision-checked display name. Auth secrets are handled separately. |
| Topics and activity results | Attempt ID, activity, result, recognition output, confidence, feedback and time. Insert once, restore paginated and rebuild topic progress from local attempts. |
| Modules | Lesson ID, status and times. Completed status survives a stale update. |
| Assessment history | Attempt/set ID, ordered responses, cursor and progress. Independent attempts coexist. |
| Handwriting | Recognition outcome plus attempt, character and scoring metadata. Raw drawings and stroke traces stay local. |
| Achievements | One unlock per achievement and learner, with evidence and reward references. |
| Stars and hints | One transaction per kind/source and learner. Restore ledger and purchased hint details. |
| Bookmarks and preferences | Topic bookmark with supported draft state, interface language and story-intro flag. |
| Workspace | Query authorized memberships and pending state from the workspace service. Cached grants cannot approve a member. |
| Application resources | The service worker downloads curriculum, media, inference and SQLite runtime resources separately. |

A successful backup timestamp follows acknowledgement of the supported projections. New local work remains exposed to storage loss until synchronization succeeds. This is a selected educational-record backup, so a reinstall does not reproduce every device preference or historical pen stroke.

## Storage and verification

For the personal records below, the authenticated subject must resolve to the expected canonical owner. Startup, reconnect, periodic sync and manual backup use the same projections. A fresh recovery reads these projections into the staged local learner. Workspace membership uses a separate authorized read.

| SQLite source | PostgreSQL destination | Evidence |
|---|---|---|
| `profiles` | `public.profiles`, revision in `baya_private.learner_recovery` | Original UUID checked after storage loss, across devices and during legacy email recovery |
| `activity_attempts` | `baya_private.backed_up_attempts` | Compared outcome, confidence, feedback and attempt IDs after restore |
| `learner_progress` | `baya_private.learning_records`, module category | Six completed topics restored, with independent offline continuation |
| `local_app_state`, character assessment entries | Same private table, assessment category | Compared restored matching assessment JSON |
| `writing_attempts` joined to the owner's attempts | Same private table, writing category | Real inference outcome restored; raw input excluded |
| `learner_achievements`, `achievement_events` | Same private table, achievement and event categories | Compared unlock count and corresponding ledger. Event payloads were not individually compared in the device test. |
| `learner_star_transactions`, `learner_hint_usage` | Same private table, stars category | Compared transaction kind, source, amount, purchased question, level and payload |
| `local_app_state`, activity resume and two supported setting keys | Same private table, bookmark and setting categories | Implementation inspected. Language switching tested; no dedicated cross-device bookmark fixture. |
| `workspace_memberships` cache | `public.workspace_memberships` and join request history | Real approval, concurrent submissions, single recovered roster entry and later removal |

