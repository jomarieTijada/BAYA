# Kudlit and Pangkaltas in Character Level

[View the 25 screenshots](gallery.html) · [Check all 42 character and recording mappings](mapping.md) · [Read the bilingual lesson copy](../../../../apps/mobile/content/modifierLessons.ts)

## Curriculum

Character Level now has 17 topics in four modules. The five introductory stories and the Vowels and Consonants topics retain their original order. The Kudlit module follows them.

| Order | Topic | Durable topic ID | Practice |
|---|---|---|---|
| 1 | [Introduction to Kudlit](screenshots/k1.png) | `topic-kudlit-intro` | Three pages with sound and a selector |
| 2 | [Upper Kudlit (E/I)](screenshots/upper.png) | `topic-kudlit-upper` | 14 characters, then the 27-question quiz |
| 3 | [Lower Kudlit (O/U)](screenshots/lower.png) | `topic-kudlit-lower` | 14 characters, then the 23-question quiz |
| 4 | [Introduction to Pangkaltas](screenshots/p1.png) | `topic-pangkaltas-intro` | Three pages with comparisons and word endings |
| 5 | [Krus-Kudlit (X)](screenshots/virama.png) | `topic-kudlit-virama` | 14 characters, then the 14-question quiz |

Assessment remains the fourth module. Its five handwriting topics cover vowels, consonants, upper kudlit, lower kudlit and Krus-Kudlit in order. The IDs remain `topic-3-1` through `topic-3-5`. Quiz IDs retain the prefix `checkpoint-v1-` and their original topic IDs. There are still nine checkpoints and 156 questions across Character Level.

## What learners see

| Page | Introduction to Kudlit | Introduction to Pangkaltas |
|---|---|---|
| 1 | [Watch BA change to BE/BI](screenshots/k1.png). A small mark changes the consonant’s vowel. Tap the buttons to hear the difference. | [Compare KA with K and BA with B](screenshots/p1.png). The cross below the consonant removes A. X describes the shape and adds no sound. |
| 2 | [Compare BA, BE/BI and BO/BU](screenshots/k2.png). A gold circle highlights the mark above or below the same base. Each sound has a button. | [Compare all four forms](screenshots/p2.png). A dot below changes the vowel. The cross below removes it. |
| 3 | [Try the three positions](screenshots/k3.png). Select no mark, above or below. The glyph, reading, recordings and short feedback change together. | [Find the last sound](screenshots/p3.png) in ANA**K**, BAYA**N** and AKLA**T**. The learner sees only the target glyph and the familiar Latin word. |

The vowel rule follows the [NCCA orthography overview](https://ncca.gov.ph/about-ncca-3/subcommissions/subcommission-on-cultural-disseminationscd/language-and-translation/orthography-evolution/). The BA comparison and cancellation rule were checked against section 3 of [Sanghabi’s instructional guide](https://asiasociety.org/sites/default/files/2020-11/4ThingsAboutBaybayin_LEC%2C%20Sanghabi.pdf). BAYA uses the complete Mini Gavino images, including its own cross shape, throughout.

## Implementation and progress

The existing Vowels and Consonants viewer already paired a large reference with an example and independently scrolling cards. The old modified forms put the explanation and sound buttons together in the speech bubble. The revised viewer reserves the bubble for the example, marks the same unit in both scripts, and places audio outside it. The reading sits below the full glyph. On small portrait screens the arrows move below the lesson. Rotation keeps the current selection visible.

The new introduction pages use the same screen, header, arrows and profile-owned resume service. The content layer holds the bilingual pages and examples. Application services handle eligibility, grading and prior credit. SQLite uses the existing seed and repositories. The V6 inventory, shared D/R forms, OCR models, thresholds, previous model files, handwriting mastery policy, word allowlist, release gates and workspace upload contract remain unchanged.

The last remaining card of a modified-character build round used to be the only choice. Learners now choose among different forms of that same consonant. The [cancellation example](screenshots/quiz.png) asks for D/R without A. The first response counts, and learners may retry for practice. Review shows the selected alternative. Existing listening and identification rounds, board boundaries, saved answers, score denominators, star thresholds and reward receipt keys remain in place.

New learners complete the introductions in sequence. For returning learners, completed Upper Kudlit and Krus-Kudlit count toward their respective introductions because those lessons previously included the explanation. This credit creates no attempt or coin receipt. Completing a new introduction explicitly earns its normal reading reward once. Progress uses 17 topics, so a partially completed learner’s percentage may change. A learner halfway through a previously embedded lesson can finish the new prerequisite before resuming the saved character.

## Verification

[Regression summary and offline playback log](results.txt)

| Check | Result |
|---|---|
| Jest | 1,427 passing tests across 119 suites |
| Content and pronunciation | All 42 example spellings, highlighted units, reference images and clip counts checked. SHA-256 matched the manifest for all 54 modified vowel recordings. |
| Offline Chrome | The preview worker verified 482 assets. With the browser cache cleared and network disabled, the six introduction pages opened, all 42 selections loaded, viewer height remained stable and playback advanced for all 54 mapped vowel clips. |
| Responsive screens | 25 captures from 320 × 568 to 1440 × 900, including narrow landscape, tablet portrait, both languages, D/R, NG and the quiz |
| SQLite | The legacy 15-topic fixture retained its rows and wallet on reseed and reward reconciliation. All three quizzes stayed accessible. Intro review was idempotent. Separate tests covered draft bounds, fresh prerequisite locks, file-backed restart, saved answers and writing mastery. |
| Build | TypeScript, targeted ESLint and Expo web export passed. The architecture checker inspected 424 sources with zero violations. All six offline-worker tests passed. |

Browser evidence comes from isolated headless Chrome profiles and a temporary local Expo preview that rendered the actual lesson components and a sample quiz board. This bypassed account setup. The preview route was removed before the normal export. Automated component and SQLite tests cover saved progress and navigation. There was no live account, physical-device or native rotation test. The native app retains its landscape configuration. On the web, portrait is enabled for the five lesson routes and rotation is requested where the browser supports it.

## Teacher review

- Review the bilingual lesson wording and the new same-consonant quiz choices with Ma’am Gavino.
- Of the 42 word examples, 22 occur in the foundation lessons or quiz bank, three came from the brief, and 17 are proposed. The [audit](mapping.md) identifies each one. Confirm the loanword WOK and the final H in AH! in particular. No Word Level item was added.
- Validate the paired lower D/R recordings before enabling them. Supply standalone consonant sounds for the 14 cancellation forms if suitable recordings become available. Until then these forms remain silent. Playback tests verify asset delivery, not linguistic approval.

