-- Preserve every row of ambiguous legacy groups for offline review.
CREATE TABLE membership_reconciliation_history AS
SELECT m.* FROM workspace_memberships m
WHERE EXISTS (SELECT 1 FROM workspace_memberships other WHERE other.learner_profile_id=m.learner_profile_id
  AND other.workspace_id=m.workspace_id AND other.membership_id<>m.membership_id);
-- A conflicting cached grant never wins over a revocation.
DELETE FROM workspace_memberships WHERE membership_id IN (
  SELECT membership_id FROM (
    SELECT membership_id,row_number() OVER (PARTITION BY learner_profile_id,workspace_id
      ORDER BY is_active ASC,coalesce(last_synced_at,joined_at) DESC,membership_id) AS position
    FROM membership_reconciliation_history
  ) WHERE position>1
);
CREATE UNIQUE INDEX workspace_memberships_owner_workspace ON workspace_memberships(learner_profile_id,workspace_id);
