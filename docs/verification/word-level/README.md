# Word Level pilot

Open **Learner → Lessons → Syllables** (Pantig) in the web app. The six topics lead into **Words** (Salita). The three existing notebook choices stay accessible from Words, including before the new Pantig check is passed.

## Learner screens

| Step | What to check |
| --- | --- |
| [Lesson map](map.png) | First-time learners start with P1. The other five topics are visible and locked. |
| [Model](demo.png) | Play BA and TA separately and blend them into BATA. |
| [Count](count.png) | Tap once per beat. Undo a tap or reset before checking. |
| [Build](order.png) | Drag or tap two signs for the single spoken syllable LAN. Tap a placed card to remove it. |
| [Handwriting](paper.png) | Try boxes with or without tracing. Compare the result or continue without recognition. |
| [Check](summary.png) | Five skill pairs, a pause after five items, and two optional writing prompts. Only the ten non-ink responses affect readiness. |
| [Next lesson](salita.png) | P6 opens the seven Salita topics. |
| [Continuous paper](landscape.png) | Use Draw, Pan, navigation arrows and More paper. Compare uses the full line, including ink beyond the viewport. |

## Implementation boundaries

- The existing web gate checks completion of the four Character modules. Development or a build explicitly using `EXPO_PUBLIC_BAYA_WORD_PREVIEW=1` allows earlier access. Incomplete preview profiles use separate records that cannot satisfy the normal gate.
- `apps/mobile/content/wordLevel.ts` holds the two lesson lists, meanings, and explicit syllable-to-unit groups. Fourteen existing lesson words are used. BAN is a worked syllable, never a dictionary word. The provisional lexicon remains excluded. Audio uses exact available recordings. Combined readings and unrecorded closed syllables never masquerade as whole-word audio.
- `apps/mobile/application/wordLevel/` owns the activities, progression, validation, and feedback. Practice checks require 8 of 10 with a correct answer in every skill pair. A repeat archives the previous round and preserves any readiness already earned. New progress uses a versioned profile key in local SQLite via the existing app-state repository. A step resumes after the last committed answer. Unsubmitted selections and ink are session-only.
- `apps/mobile/presentation/components/learner/wordLevel/` renders the shared player, cards, pictures, and notebook. The learner route allows portrait. The existing standalone word-practice route keeps its original orientation policy.
- Handwriting compares V6 observations only after recognition. The writing module returns feedback and safe retry positions. It cannot award points, coins, stars, achievements, or readiness. No pilot activity writes to Character attempts, the word-preview history, or workspace reporting.

## Verification

From `apps/mobile` run the following local checks.

```powershell
node ../../node_modules/typescript/bin/tsc --noEmit
node scripts/check-architecture.mjs
node scripts/select-model.mjs --check
node ../../node_modules/jest/bin/jest.js --runInBand --ci application/wordLevel
node --test scripts/offline-worker.test.mjs
```

The full mobile run passed 1,338 tests in 115 suites. A subsequent focused run passed all ten Word Level tests, including three additional handwriting tests. TypeScript, scoped lint, the architecture check, the selected model check and six offline worker tests passed.

The screenshots come from a local Expo web preview in an isolated Chrome profile. The browser harness used a test learner and advanced intervening steps through the application service to check representative screens. It exercised tapping, dragging, opening the summary, continuing to Salita, extending paper and retaining ink. The prepared package verified 482 resources. With networking disabled and the browser HTTP cache disabled, an ambiguous single stroke returned a retry and the saved Pantig state remained accessible. This was a warm browser session, not a cold installed-device trial.

## Pending before a graded release

The pilot covers final closures and the one existing four-syllable example KAIBIGAN. The Salita result describes the covered practice items only. Internal closures such as AKLAT and ISDA, a second long-word target, whole-word listening and dictation still require reviewed content and media. Review new copy, cues and items with educators before classroom release. No physical phone or classroom reliability study was conducted here. Keep OCR-derived grades and rewards disabled pending separate verification. No deployment was performed.
