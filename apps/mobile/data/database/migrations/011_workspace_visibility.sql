ALTER TABLE workspaces ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private'
  CHECK (visibility IN ('private', 'public'));
CREATE TABLE workspace_lobby_cache (
  learner_id TEXT PRIMARY KEY REFERENCES profiles(profile_id) ON DELETE CASCADE,
  summaries TEXT NOT NULL
);
