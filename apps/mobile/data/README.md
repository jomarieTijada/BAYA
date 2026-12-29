# Data

[Back to the app](../README.md) · [Database guide](database/README.md)

| Folder | Responsibility |
|---|---|
| [database](database/) | SQLite connections, migrations, seed data and repository queries |
| [cloud](cloud/) | Supabase clients, Auth storage, request parameters and network calls |
| [offline](offline/) | Browser preferences used when preparing the PWA |

The [service worker](../scripts/offline-worker.js) caches release resources. SQLite stores learner evidence separately. [Repositories](database/repositories/) accept transaction handles so the application can save progress and rewards together. A cloud receipt is recorded only after the application accepts it.
