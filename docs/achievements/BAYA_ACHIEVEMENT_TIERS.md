# Achievement tiers

Seven of the 50 existing achievements now recognize intermediate progress. The thresholds use each achievement’s original counter and final requirement. The shorter milestones in the same families remain useful as individual accomplishments.

| Achievement | What counts | Bronze | Silver | Gold |
|---|---|---:|---:|---:|
| Fourteen Feathers | Distinct base consonants explored | 4 | 8 | 14 |
| Symbol Collector | Distinct foundation characters explored | 4 | 9 | 17 |
| Listening Legend | Distinct recordings listened to | 4 | 8 | 15 |
| Sound Scholar | Distinct sound questions answered correctly | 4 | 8 | 15 |
| Baybayin Decoder | Distinct decoding questions answered correctly | 3 | 5 | 10 |
| Symbol Builder | Distinct symbol-building questions answered correctly | 3 | 5 | 10 |
| Baybayin Writing Hero | Distinct handwriting questions answered correctly | 6 | 13 | 25 |

## Achievements retained as single-tier

The following 43 entries retain their original requirements. They cover firsts, shorter stepping stones, specific lessons, complete modules, and unique accomplishments. Values Hero retains its coming-soon status.

- **Learning Journey** — Unang Hakbang, Time Traveler, Script Sleuth, Seventeen Stars, Heritage Keeper, Vowel Voyager, Consonant Companion, Character Champion, Kudlit Climber, Kudlit Diver.
- **Baybayin Discovery** — Tatlong Patinig, First Feather, Seven Symbols, Upper Mark Explorer, Lower Mark Explorer, Kudlit Explorer, Writing Pathfinder, Writing Foundation.
- **Listening Matching** — First Sound, Sound Collector, Pair Pioneer, Triple Connection, Sound Sleuth, Perfect Pairboard.
- **Handwriting** — First Stroke, First Recognition, Little Writer, Growing Writer, Confident Writer, Master of Strokes, Base Character Artist, Upper Kudlit Artist, Lower Kudlit Artist.
- **Milestones Adventures** — Checkpoint Clearer, Checkpoint Explorer, Baybayin Trailblazer, Second Chance Champion, Practice Makes Progress, Welcome Back, Learner!, BAYA Story Explorer, Story Revisited, Offline Adventurer, Values Hero.

## Existing learners and synchronization

On the next achievement reconciliation, BAYA calculates Bronze and Silver from the learner’s existing evidence. Every previous full unlock represents Gold and retains its original unlock date. An intermediate milestone is stored once in the existing achievement event log using the learner, milestone type and original achievement ID. These events travel through the existing event backup and restore flow. Replaying a receipt preserves the higher tier and the progress counter continues toward Gold.

The catalog stays at 50 entries. Each achievement uses its original icon. The card and detail view share the same thresholds and English or Tagalog tier labels. The coin wallet and permanent performance stars follow the existing activity reward policy.

No SQLite or Supabase schema migration is required.

## Modified files

| Area | Files |
|---|---|
| Definitions and persistence | `apps/mobile/content/achievements/tiers.ts`, `apps/mobile/modules/achievements/service.ts` |
| Achievement grid and details | `apps/mobile/components/learner/achievements/AchievementsScreen.tsx`, `AchievementCard.tsx`, `AchievementIconBadge.tsx` |
| Recognition | `apps/mobile/components/learner/achievements/AchievementNotice.tsx`, `apps/mobile/components/learner/home/LearnerHomeScreen.tsx` |
| Regression tests | `apps/mobile/database/__tests__/achievements.test.ts` |
| Catalog review | `docs/achievements/BAYA_ACHIEVEMENT_TIERS.md` |
