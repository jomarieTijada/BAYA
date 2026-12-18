# Duplicate prevention and mentor review

The former device-based flow could assign another Auth account after local storage was lost. A matching display name therefore appeared against two different learner UUIDs. A second issue in older SQLite installations allowed repeated cached membership rows for the same UUID pair.

The cloud membership pair is unique. Returning learners sign in to the existing owner. Each submission carries an operation ID, and the current pending request and approval are checked on the server. Replaying a revoked operation cannot reinstate access. SQLite migration 008 archives confirmed duplicate pairs and retains the conservative membership state until the next authoritative read.

The owning mentor sees **Potential duplicate learner** for a pending request that resembles another active member or pending applicant in that workspace. Normalization handles Unicode compatibility forms, case, whitespace and punctuation. Longer names can also match with one insertion, deletion or substitution after the first three letters. Short, differently spelled names may escape this heuristic. A warning shows the relevant names and BAYA IDs. A mentor may help the family recover the original account, reject the extra request, or approve a genuinely different learner. The warning grants no access and performs no merge.

For an existing pair with distinct UUIDs, follow the [reconciliation procedure](BAYA_DUPLICATE_RECONCILIATION_PLAN.md). A matching name or identical score does not establish that both accounts belong to one person.
