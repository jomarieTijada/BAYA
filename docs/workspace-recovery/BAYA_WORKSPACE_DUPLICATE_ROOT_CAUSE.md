# workspace duplicate root cause

The old offline profile, the Auth session and the cloud profile had independent identifiers. Losing browser storage could lose the local mapping and session. Signing in or requesting access with a new identity could then produce a second pending or approved learner alongside the original.

Cloud membership uniqueness already applied to a workspace and learner UUID pair. Two different UUIDs bearing the name “jom” satisfy that constraint. A second issue existed in the SQLite roster cache, which allowed multiple membership rows for the same pair.

The screenshots show the symptom. They cannot prove who owns either UUID. The investigation used repository code and synthetic records. No live “jom” rows were examined. Recovery now reuses the verified UUID, and join retries carry a stable operation ID. The mentor still decides whether a new request becomes an active membership.

