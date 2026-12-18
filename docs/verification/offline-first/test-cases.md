# BAYA offline-first functional tests

Date: 2026-11-20. Results apply to the corrected localhost export, with real Supabase only where stated. Original production test results remain unchanged.

{"Passed":27,"Failed":0,"Blocked":8,"Not Executed":0}

## BAYA-OFF-A1 — Open learner home offline

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Load the named screen, disconnect with CDP, perform the described action, and inspect UI and persisted state.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Learning offline — Your progress is saved on this device.
Offline audit isolated learner
Independent; offline route rendered.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: browser/results.json

## BAYA-OFF-A2 — Open foundational lesson catalog offline

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Load the named screen, disconnect with CDP, perform the described action, and inspect UI and persisted state.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Learning offline — Your progress is saved on this device.
Baybayin Basics
Learn the foundation befor; offline route rendered.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: browser/results.json

## BAYA-OFF-A3 — Read individual lesson offline

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Load the named screen, disconnect with CDP, perform the described action, and inspect UI and persisted state.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Learning offline — Your progress is saved on this device.
Introduction to Baybayin
History and Impor; offline route rendered.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: browser/results.json

## BAYA-OFF-A4 — Navigate between local lessons offline

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Load the named screen, disconnect with CDP, perform the described action, and inspect UI and persisted state.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Learning offline — Your progress is saved on this device.
Introduction to Baybayin
Baybayin: A Sylla; offline route rendered.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: browser/results.json

## BAYA-OFF-A5 — Reload a previously available lesson offline

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Load the named screen, disconnect with CDP, perform the described action, and inspect UI and persisted state.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Learning offline — Your progress is saved on this device.
Introduction to Baybayin
Baybayin: A Sylla; offline route rendered.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: browser/results.json

## BAYA-OFF-B1 — Open handwriting practice offline

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Cache export; disable HTTP cache and network; reload writing route; draw; submit; inspect predicted label and SQLite attempts; retry offline.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Actual model and runtime loaded locally; offline UI feedback and repeated submissions persisted writing attempts. Synthetic strokes test execution, not recognition accuracy.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: litert/production-browser.json; litert-wasm/production-browser.json

## BAYA-OFF-B2 — Draw on the offline canvas

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Cache export; disable HTTP cache and network; reload writing route; draw; submit; inspect predicted label and SQLite attempts; retry offline.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Actual model and runtime loaded locally; offline UI feedback and repeated submissions persisted writing attempts. Synthetic strokes test execution, not recognition accuracy.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: litert/production-browser.json; litert-wasm/production-browser.json

## BAYA-OFF-B3 — Submit through local LiteRT

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Cache export; disable HTTP cache and network; reload writing route; draw; submit; inspect predicted label and SQLite attempts; retry offline.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Actual model and runtime loaded locally; offline UI feedback and repeated submissions persisted writing attempts. Synthetic strokes test execution, not recognition accuracy.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: litert/production-browser.json; litert-wasm/production-browser.json

## BAYA-OFF-B4 — Display offline recognition feedback

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Cache export; disable HTTP cache and network; reload writing route; draw; submit; inspect predicted label and SQLite attempts; retry offline.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Actual model and runtime loaded locally; offline UI feedback and repeated submissions persisted writing attempts. Synthetic strokes test execution, not recognition accuracy.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: litert/production-browser.json; litert-wasm/production-browser.json

## BAYA-OFF-B5 — Retry handwriting offline

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Cache export; disable HTTP cache and network; reload writing route; draw; submit; inspect predicted label and SQLite attempts; retry offline.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Actual model and runtime loaded locally; offline UI feedback and repeated submissions persisted writing attempts. Synthetic strokes test execution, not recognition accuracy.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: litert/production-browser.json; litert-wasm/production-browser.json

## BAYA-OFF-C1 — Open an approved quiz offline

- Preconditions: An approved, implemented quiz and result persistence workflow is required.
- Steps: Inspect approved content, seeded activity types and ActivityRenderer quiz branch before attempting the requested quiz workflow.
- Expected: An approved quiz executes and retains scores offline.
- Actual: No approved quiz questions/answer keys or executable quiz renderer exist in the current curriculum. No content was invented.
- Status: **Blocked**
- Environment: Repository inspection; browser quiz execution blocked
- Evidence: ../../../apps/mobile/components/learner/activity/ActivityRenderer.tsx; ../../../apps/mobile/content/approvedCurriculum.ts

## BAYA-OFF-C2 — Submit quiz answers offline

- Preconditions: An approved, implemented quiz and result persistence workflow is required.
- Steps: Inspect approved content, seeded activity types and ActivityRenderer quiz branch before attempting the requested quiz workflow.
- Expected: An approved quiz executes and retains scores offline.
- Actual: No approved quiz questions/answer keys or executable quiz renderer exist in the current curriculum. No content was invented.
- Status: **Blocked**
- Environment: Repository inspection; browser quiz execution blocked
- Evidence: ../../../apps/mobile/components/learner/activity/ActivityRenderer.tsx; ../../../apps/mobile/content/approvedCurriculum.ts

## BAYA-OFF-C3 — Compute quiz score offline

- Preconditions: An approved, implemented quiz and result persistence workflow is required.
- Steps: Inspect approved content, seeded activity types and ActivityRenderer quiz branch before attempting the requested quiz workflow.
- Expected: An approved quiz executes and retains scores offline.
- Actual: No approved quiz questions/answer keys or executable quiz renderer exist in the current curriculum. No content was invented.
- Status: **Blocked**
- Environment: Repository inspection; browser quiz execution blocked
- Evidence: ../../../apps/mobile/components/learner/activity/ActivityRenderer.tsx; ../../../apps/mobile/content/approvedCurriculum.ts

## BAYA-OFF-C4 — Save quiz result locally

- Preconditions: An approved, implemented quiz and result persistence workflow is required.
- Steps: Inspect approved content, seeded activity types and ActivityRenderer quiz branch before attempting the requested quiz workflow.
- Expected: An approved quiz executes and retains scores offline.
- Actual: No approved quiz questions/answer keys or executable quiz renderer exist in the current curriculum. No content was invented.
- Status: **Blocked**
- Environment: Repository inspection; browser quiz execution blocked
- Evidence: ../../../apps/mobile/components/learner/activity/ActivityRenderer.tsx; ../../../apps/mobile/content/approvedCurriculum.ts

## BAYA-OFF-C5 — Reload retained quiz result

- Preconditions: An approved, implemented quiz and result persistence workflow is required.
- Steps: Inspect approved content, seeded activity types and ActivityRenderer quiz branch before attempting the requested quiz workflow.
- Expected: An approved quiz executes and retains scores offline.
- Actual: No approved quiz questions/answer keys or executable quiz renderer exist in the current curriculum. No content was invented.
- Status: **Blocked**
- Environment: Repository inspection; browser quiz execution blocked
- Evidence: ../../../apps/mobile/components/learner/activity/ActivityRenderer.tsx; ../../../apps/mobile/content/approvedCurriculum.ts

## BAYA-OFF-D1 — Open approved workspace learner offline

- Preconditions: New email-verified mentor, new approved test learner and dedicated QA workspace; real Supabase sessions.
- Steps: Open locally linked authorized learner; disconnect; read lesson; invoke shipped completion service; reload; reconnect; query server records; reconnect again.
- Expected: Local learning continues, pending completion persists, and authorized retries do not duplicate progress.
- Actual: Approved learner continued offline. Durable completion survived reload. Online event uploaded one record; repeated reconnect kept one server record and unchanged local data.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation + real Supabase API
- Evidence: workspace-browser/results.json

## BAYA-OFF-D2 — Continue workspace learner lesson offline

- Preconditions: New email-verified mentor, new approved test learner and dedicated QA workspace; real Supabase sessions.
- Steps: Open locally linked authorized learner; disconnect; read lesson; invoke shipped completion service; reload; reconnect; query server records; reconnect again.
- Expected: Local learning continues, pending completion persists, and authorized retries do not duplicate progress.
- Actual: Approved learner continued offline. Durable completion survived reload. Online event uploaded one record; repeated reconnect kept one server record and unchanged local data.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation + real Supabase API
- Evidence: workspace-browser/results.json

## BAYA-OFF-D3 — Save workspace learner completion offline

- Preconditions: New email-verified mentor, new approved test learner and dedicated QA workspace; real Supabase sessions.
- Steps: Open locally linked authorized learner; disconnect; read lesson; invoke shipped completion service; reload; reconnect; query server records; reconnect again.
- Expected: Local learning continues, pending completion persists, and authorized retries do not duplicate progress.
- Actual: Approved learner continued offline. Durable completion survived reload. Online event uploaded one record; repeated reconnect kept one server record and unchanged local data.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation + real Supabase API
- Evidence: workspace-browser/results.json

## BAYA-OFF-D4 — Retain pending snapshot across reload

- Preconditions: New email-verified mentor, new approved test learner and dedicated QA workspace; real Supabase sessions.
- Steps: Open locally linked authorized learner; disconnect; read lesson; invoke shipped completion service; reload; reconnect; query server records; reconnect again.
- Expected: Local learning continues, pending completion persists, and authorized retries do not duplicate progress.
- Actual: Approved learner continued offline. Durable completion survived reload. Online event uploaded one record; repeated reconnect kept one server record and unchanged local data.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation + real Supabase API
- Evidence: workspace-browser/results.json

## BAYA-OFF-D5 — Reconnect and synchronize authorized completion

- Preconditions: New email-verified mentor, new approved test learner and dedicated QA workspace; real Supabase sessions.
- Steps: Open locally linked authorized learner; disconnect; read lesson; invoke shipped completion service; reload; reconnect; query server records; reconnect again.
- Expected: Local learning continues, pending completion persists, and authorized retries do not duplicate progress.
- Actual: Approved learner continued offline. Durable completion survived reload. Online event uploaded one record; repeated reconnect kept one server record and unchanged local data.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation + real Supabase API
- Evidence: workspace-browser/results.json

## BAYA-OFF-E1 — Complete and verify offline preparation

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Load the named screen, disconnect with CDP, perform the described action, and inspect UI and persisted state.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: All 186 required cache entries present; 185 static checksums match; missing font URL returns 404.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: browser/preparation.json

## BAYA-OFF-E2 — Launch installed PWA offline

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Load the named screen, disconnect with CDP, perform the described action, and inspect UI and persisted state.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Installed PWA launch was not performed; no Android device attached.
- Status: **Blocked**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: adb.txt

## BAYA-OFF-E3 — Refresh lesson deep link offline

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Load the named screen, disconnect with CDP, perform the described action, and inspect UI and persisted state.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Direct lesson route reload rendered while offline.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: browser/results.json

## BAYA-OFF-E4 — Load images, glyphs and fonts offline

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Load the named screen, disconnect with CDP, perform the described action, and inspect UI and persisted state.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Required references rendered; icon fonts loaded; all static checksums matched. Pre-existing illustration placeholders remain unchanged.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: asset-audit.json

## BAYA-OFF-E5 — Preserve learning through failed and successful updates

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Load the named screen, disconnect with CDP, perform the described action, and inspect UI and persisted state.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Controlled version fixture: failed shell verification removed only new cache; valid update waited, then activated after browser close and served lesson offline.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation; actual app with controlled worker version fixture
- Evidence: update/results.json

## BAYA-OFF-F1 — Disconnect during a lesson

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Load the named screen, disconnect with CDP, perform the described action, and inspect UI and persisted state.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Lesson text was identical before and after disconnection.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: browser/results.json

## BAYA-OFF-F2 — Disconnect with a handwriting draft

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Draw without submitting; disconnect; reload writing route; compare original and restored SVG paths.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Writing draft geometry survived disconnect and offline reload.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: resume/resume-results.json

## BAYA-OFF-F3 — Disconnect after a saved quiz result

- Preconditions: An approved, implemented quiz and result persistence workflow is required.
- Steps: Inspect approved content, seeded activity types and ActivityRenderer quiz branch before attempting the requested quiz workflow.
- Expected: An approved quiz executes and retains scores offline.
- Actual: No approved quiz questions/answer keys or executable quiz renderer exist in the current curriculum. No content was invented.
- Status: **Blocked**
- Environment: Repository inspection; browser quiz execution blocked
- Evidence: ../../../apps/mobile/components/learner/activity/ActivityRenderer.tsx; ../../../apps/mobile/content/approvedCurriculum.ts

## BAYA-OFF-F4 — Reconnect without leaving the screen

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Load the named screen, disconnect with CDP, perform the described action, and inspect UI and persisted state.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Reconnection preserved the current route; workspace test also remained on its lesson.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: browser/results.json; workspace-browser/results.json

## BAYA-OFF-F5 — Resume synchronization without restart

- Preconditions: New email-verified mentor, new approved test learner and dedicated QA workspace; real Supabase sessions.
- Steps: Open locally linked authorized learner; disconnect; read lesson; invoke shipped completion service; reload; reconnect; query server records; reconnect again.
- Expected: Local learning continues, pending completion persists, and authorized retries do not duplicate progress.
- Actual: Approved learner continued offline. Durable completion survived reload. Online event uploaded one record; repeated reconnect kept one server record and unchanged local data.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation + real Supabase API
- Evidence: workspace-browser/results.json

## BAYA-OFF-G1 — Retain local learner profile

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Create isolated learner and record completion using shipped service; stop server; close browser; reopen same test profile offline; read SQLite.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Same profile UUID and topic completion survived browser-process restart with server stopped.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation; server process stopped; fresh browser process
- Evidence: restart/results.json

## BAYA-OFF-G2 — Retain lesson completion

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Create isolated learner and record completion using shipped service; stop server; close browser; reopen same test profile offline; read SQLite.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Same profile UUID and topic completion survived browser-process restart with server stopped.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation; server process stopped; fresh browser process
- Evidence: restart/results.json

## BAYA-OFF-G3 — Retain quiz scores

- Preconditions: An approved, implemented quiz and result persistence workflow is required.
- Steps: Inspect approved content, seeded activity types and ActivityRenderer quiz branch before attempting the requested quiz workflow.
- Expected: An approved quiz executes and retains scores offline.
- Actual: No approved quiz questions/answer keys or executable quiz renderer exist in the current curriculum. No content was invented.
- Status: **Blocked**
- Environment: Repository inspection; browser quiz execution blocked
- Evidence: ../../../apps/mobile/components/learner/activity/ActivityRenderer.tsx; ../../../apps/mobile/content/approvedCurriculum.ts

## BAYA-OFF-G4 — Retain writing attempts

- Preconditions: Production export prepared on localhost; isolated local learner; Chrome HTTP cache disabled.
- Steps: Load the named screen, disconnect with CDP, perform the described action, and inspect UI and persisted state.
- Expected: The supported local workflow remains usable and preserves its records.
- Actual: Writing attempt count increased on actual UI submissions and survived an offline page reload.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation
- Evidence: litert/production-browser.json

## BAYA-OFF-G5 — Deduplicate synchronization retries

- Preconditions: New email-verified mentor, new approved test learner and dedicated QA workspace; real Supabase sessions.
- Steps: Open locally linked authorized learner; disconnect; read lesson; invoke shipped completion service; reload; reconnect; query server records; reconnect again.
- Expected: Local learning continues, pending completion persists, and authorized retries do not duplicate progress.
- Actual: Approved learner continued offline. Durable completion survived reload. Online event uploaded one record; repeated reconnect kept one server record and unchanged local data.
- Status: **Passed**
- Environment: Windows desktop Chrome; localhost production export; CDP offline emulation + real Supabase API
- Evidence: workspace-browser/results.json
