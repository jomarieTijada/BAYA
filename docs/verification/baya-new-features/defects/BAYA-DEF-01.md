# BAYA-DEF-01 — Service worker installation fails

Severity: High. Feature: Offline PWA preparation. Failed case: BAYA-OFFLINE-01. Dependent blocked cases: BAYA-OFFLINE-02 through 05 and BAYA-RESUME-05.

Reproduce: (1) Open the exact deployed URL in a fresh Chrome profile online. (2) Observe service-worker installation and CacheStorage. (3) Reload a learner route with network disabled.

Expected: installation validates and caches the application shell and required assets, then controls the page.

Actual: the homepage digest was sha256-cxtVeHYz0YsTjJ4siTNYxiLCTIf2BsTQNF7Zw31leD4=, while the service-worker manifest expected sha256-9sqWy+kF7Jd+o/qdn6bzESl1fqf2mYfamw96BZL794w=. Chrome reported SRI failure, rejected installation and removed the cache. The audit found 19 mismatching resources among 186: the homepage plus 18 font paths returning the same 2,088-byte HTML shell.

Evidence: ../sw-errors.json, ../deployment-integrity.json, ../offline-retest.log and ../screenshots/BAYA-OFFLINE-02.png. Environment: Chrome 157.0.8103.79, Windows, isolated profile.

Supported cause: integrity mismatch aborts the service worker's all-or-nothing install. The reason deployment delivery differs from exported bytes is not independently established; inspect Netlify processing, publish contents and asset rewrites.

Proposed correction: ensure every manifest asset URL serves the intended bytes and MIME type; prevent HTML fallback for missing static assets; align the homepage digest with final served HTML without weakening model validation. Rebuild and redeploy only with authorization, then verify a clean installation and offline reload. No code fix or deployment was performed in this test session.


## Local retest on 18 November 2026

Status: Fixed and verified in the local production export. Deployment and live confirmation remain pending. The worker activated with a simulated hosting HTML comment; all 185 checksummed assets matched and five offline cases passed. See ../local-retest-results.json and ../local-fix-retest/. Original live failure retained above.
