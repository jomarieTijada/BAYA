CREATE TABLE word_practice_attempts (
  learner_id TEXT NOT NULL REFERENCES profiles(profile_id) ON DELETE CASCADE,
  attempt_id TEXT NOT NULL, created_at TEXT NOT NULL, evidence TEXT NOT NULL,
  PRIMARY KEY (learner_id, attempt_id)
);
CREATE INDEX word_practice_latest ON word_practice_attempts(learner_id, created_at DESC);
