# duplicate reconciliation plan

Before upgrading a legacy SQLite copy, take an application-consistent backup and run this read-only inventory:

```sql
SELECT workspace_id, learner_profile_id, count(*) AS records
FROM workspace_memberships
GROUP BY workspace_id, learner_profile_id
HAVING count(*) > 1;
```

SQLite migration 008 copies every member of each confirmed duplicate pair into `membership_reconciliation_history`. It keeps an inactive row in preference to a cached grant. Within the same state it keeps the latest synchronization or join timestamp, with membership ID as a deterministic tie breaker. It then enforces uniqueness. It edits only membership cache rows. Historical attempts, Stars and achievements keep their learner references. Verify the inventory returns zero and compare pre/post attempt IDs and ledger totals by learner. Refresh approved membership from the server.

For different cloud UUIDs, record the two IDs, workspace, approval history and available proof of control in an access-restricted case. Keep both learners separate until the authorized administrator establishes that both records represent the same learner. A name, device, email string or matching score alone is insufficient. If proof is inconclusive, leave both records intact. For confirmed cases, stage a mapping and rehearse on a protected copy. Compare attempts by immutable ID, review conflicting payloads, deduplicate rewards by source and preserve revocations. Require a reviewed transaction, snapshot, reconciliation totals and rollback rehearsal before a production repair. No cross-UUID repair was executed in this project.

