# sync and conflict resolution

Local SQLite writes support learning offline. For a learner with backup enabled, startup, online reconnection, periodic attempts and manual sync send durable records. Client receipts are scoped to local and resolved remote owner. A failed request leaves work eligible for retry, including after restart. The server checks the expected owner before accepting a batch. Restoring stages the profile and records before activating it.

The server preserves immutable attempt IDs, unique achievement IDs and unique wallet sources. Assessment updates must share a compatible response prefix. Two divergent histories for the same attempt cause a conflict instead of replacing one another. Newer compatible updates advance the cursor. Display names use a revision check. Bookmark updates use timestamps, so conflicting edits from devices with incorrect clocks can resolve unexpectedly.

Workspace approval and revocation are owned by the server. Join retries reuse an operation UUID. A replay after removal cannot reactivate an old grant. New explicit requests still require approval.

One original spending installation holds the permit for offline hint purchases. Recovered devices can earn Stars and read existing purchases. They cannot open a second offline spending balance. A lost spending installation currently has no automated transfer. Star amounts and unique sources are validated, but local learning outcomes are client-reported educational records.

