# identity architecture

New cloud learners receive a permanent ID during password setup. Independent learners can keep working offline and enroll later. A workspace request uses the signed-in identity. See [Learner ID and password](BAYA_LEARNER_ID_AUTHENTICATION.md).

SQLite assigns a UUID when the learner creates a profile, including offline. Starting another learner on a shared installation allocates a different UUID even when the names match. Updating the current profile keeps its UUID. A new anonymous Auth signup can register the local UUID only by inserting a new profile. A collision fails, so supplying someone else's UUID cannot claim their profile.

The public Learner ID locates a recovery card. The private credential proves possession. On a clean installation, successful recovery links the installation's Auth subject to the existing canonical profile. Server functions resolve the caller through `baya_private.own_profile()`. Memberships, results and ledger records continue to reference the original learner. An Auth subject created during recovery can have a bootstrap profile row. The number of Auth subjects therefore differs from the number of roster members.

Returning verified-email learners have a separate OTP path. A legacy learner who lost the only installation before establishing a recoverable credential may need an authorized case review. The public name and roster alone cannot recover that identity.

