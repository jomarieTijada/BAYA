# Documentation

- [Start here · Five-minute code walkthrough](architecture/README.md)
- [Three-tier architecture and defense guide](architecture/three-tier.md)
- [Architecture audit and verification](architecture/three-tier-audit.md)

- `database/erd.mmd` — editable Mermaid source for the conceptual database model.
- `database/erd.png` — rendered database diagram.

The deployed learner app uses [mobile SQLite migrations](../apps/mobile/data/database/migrations/index.ts). The Drizzle schema under `packages/db/` is separate. Hosted PostgreSQL changes live under `supabase/migrations/`.
