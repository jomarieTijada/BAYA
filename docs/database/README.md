# BAYA database diagrams

| Database | Zoomable diagram | Editable Mermaid with all application columns | Verified scope |
|---|---|---|---|
| SQLite on the learner's device | [Local ERD](local-sqlite.svg) | [SQLite source](local-sqlite.mmd) | 20 tables, 20 foreign keys |
| Supabase PostgreSQL | [Cloud ERD](cloud-supabase.svg) | [Supabase source](cloud-supabase.mmd) | 22 application tables plus the external Auth user entity, 34 foreign keys |

The diagrams describe the repository schema as of November 30, 2026. SQLite was reconstructed in memory from the mobile runtime's [eight registered migrations](../../apps/mobile/database/migrations/index.ts). The cloud schema was reconstructed in an isolated PostgreSQL engine from [all 18 Supabase migrations](../../supabase/migrations), through 202611300003. The test Auth schema supplies the referenced user key. The comparison uses schema metadata only. It does not establish which migration is currently deployed in production.

## Reading the diagrams

Follow a line between a parent key and the child column that references it. Two bars mean exactly one, a circle and bar mean zero or one, and a circle and fork mean zero or many. PK marks a primary-key column, FK a foreign-key column, and UK an individually unique column. Multiple PK marks in one table form a composite key. In the Mermaid source, U(a, b) denotes uniqueness of the combination. Conditional unique indexes are recorded as comments. Lines represent declared foreign keys. Application-managed references inside text, JSON or the key-value store have no line.

## Local SQLite

- Curriculum follows content_versions → lessons → activities. Activity attempts link one learner to one activity. A writing_attempts row extends an activity attempt with handwriting details.
- Achievements, Star transactions, and purchased hints have dedicated tables. A hint's transaction_id is both its primary key and a foreign key, so one debit can identify at most one hint usage.
- The workspace cache enforces one membership per learner and workspace. membership_reconciliation_history is a historical snapshot created from older duplicate rows. SQLite did not copy the source table's constraints into this archive.
- local_app_state also holds application-managed values such as assessment checkpoints. schema_migrations tracks schema upgrades. SQLite permits NULL in text primary keys declared without an explicit NOT NULL in ordinary rowid tables, including the activity_content and writing_attempts extension keys. Their optional parent markers reflect that DDL detail.

## Supabase cloud

- The diagram includes 11 public tables, 11 baya_private tables and the referenced auth.users key. A profile has a unique Auth user ID. The permanent public BAYA learner ID is a separate unique column on baya_private.learner_recovery, keyed by the original profile UUID.
- A workspace belongs to one mentor profile. Join requests record applications and their reviewer. A conditional unique index allows only one pending request for a learner/workspace pair, and the membership table independently enforces one row for that pair.
- Personal backups and mentor reporting use different records. The private backed_up_attempts table stores acknowledged attempts. learning_records uses the composite key (owner_id, category, record_key) for categories such as assessments, achievements and Stars.
- A recovered device can resolve to the same recovery owner. profiles.auth_user_id and recovered_devices.auth_id therefore serve different purposes. login_windows uses rate-limit buckets and has no foreign key to a learner.

The older [conceptual ERD](erd.png) and its [source](erd.mmd) are retained for reference.
