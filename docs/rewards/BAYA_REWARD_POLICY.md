# Stars, performance and coins

## What earns a reward

| Existing activity | Evidence used | Best stars |
|---|---|---|
| Reading and character exploration topics | The learner finishes the published topic through its existing progression flow | 1 for completion |
| Vowel and consonant handwriting topics | Two validated correct trials per character, across a full traversal of the topic | 1–3 |
| Vowel, basic consonant, upper kudlit and lower kudlit quizzes, and the consonant writing checkpoint | The recorded correct answers divided by the number of scoreable questions in a finished checkpoint | 1–3 |

A completed scored activity earns three stars at 90% or above, two at 75% or above, and one below 75%. BAYA’s checkpoints currently require a finished set of scoreable answers and have no separate accuracy pass mark. An unfinished set or one with deferred items earns nothing. A matching quiz keeps its existing first-answer score while the learner practices the correction.

In handwriting practice, each required correct trial earns 10 points on the first submission, 7 after one recognized mistake, or 4 after further mistakes. The maximum is 10 times the number of required trials. The recognition layer filters empty input, technical errors and inconclusive predictions before they become scored submissions. Replaying a full topic can improve the best rating. Reading and exploration have a completion objective and no numerical accuracy score.

Achievements continue to unlock through their existing conditions. Module completion, individual quiz answers, viewing a result and replaying audio give no separate payout. Adventure is currently a locked placeholder. The 30-coin Level Pass price is reserved for a future playable Adventure level. Word recognition remains a disabled preview.

## Coin economy

| Event | Coins |
|---|---:|
| Starting balance, once per learner | +20 |
| First completion of each eligible topic or checkpoint | +10 |
| Each new best-star milestone for that activity | +5 |
| Existing handwriting clue | −5 |
| Existing matching answer reveal | −10 |

A first two-star completion pays 20 coins. Improving it to three stars pays 5. Tying or scoring lower pays zero. A hint purchase has one receipt per question per attempt. Reopening that hint is free. Spending leaves the permanent rating intact. The unassisted build setting continues to disable paid hints.

## Storage and migration

SQLite migration 010 preserves every historical credit and debit and interprets the remaining balance at one coin per spendable star. It grants the opening balance once to existing and new learners. The old ledger table name and cloud backup category remain part of the storage protocol.

The migration also applies the new completion and milestone rewards retrospectively to finished approved topics and validated checkpoint attempts. A recorded topic completion can establish one star. More stars require scored evidence. Previous purchases, module bonuses and badge values do not establish ratings. Earned badges, prior hint deliveries, and original attempt records are retained.

Each new receipt has a unique learner, activity and milestone identity. The best star total is the sum of the highest milestone for each activity. SQLite stores the highest numerical percentage separately, and recovery can rebuild it from synchronized assessment and handwriting evidence. Local completion and its rewards share a transaction.

Hints work offline for local, linked and restored learners. SQLite checks the available coins and saves the debit and clue together. Reopening the same question in that attempt is free. During backup, the app uploads credits first and submits each pending version-two hint using its original attempt and question IDs. The server checks the shared balance and returns the existing receipt on a retry. If another device spent the same coins offline, the server can decline the debit. The local clue remains available and the receipt stays pending until a later backup succeeds.

Apply the Supabase migration before releasing the updated client. Version-two receipts and hint prices require the new database functions. Roll out the updated client to learners who still use the earlier prices.

## Coin artwork

The bundled gold coin is the transparent PNG from *Ranks coins and more* by sinestesia, released under CC0. The shared CoinIcon component loads the local file. [Asset source and license](https://opengameart.org/content/ranks-coins-and-more)
