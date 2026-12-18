# Update — 18 November 2026

Update of 18 November 2026: both reported defects passed local retesting after corrections. Fifteen cases were rerun across offline operation, visual assets and lesson resume; all 15 passed. Tables 18–31 retain the original live results. Tables 32–34 record the local retests separately. Production deployment and live verification remain pending; the authenticated mentor case remains blocked.

The service worker now accepts hosting-added HTML comments while verifying the expected entry-script references. Exact checksums remain enforced for scripts, model files, runtime files and other static assets. Exported fonts use root-relative /assets/fonts/ URLs. Missing static asset routes return 404 rather than the application HTML shell.

Local production export at http://127.0.0.1:5055; Windows; isolated Chrome 157; 1280 × 800; HTTP cache disabled for offline checks; hosting-added HTML comment simulated. Not the live Netlify deployment.

**Live baseline:** 70 cases, 62 passed, 2 failed, 6 blocked. **Local retest:** 15 existing cases rerun, 15 passed, 0 failed. These counts describe separate executions and must not be merged into a live pass total.

58 targeted automated tests passed; clean export, TypeScript and lint passed. No deployment was performed.

# BAYA functional testing summary

The researchers examined the current BAYA deployment on 17 November 2026. Fourteen feature groups contained five cases each. Of 70 planned cases, 62 passed, 2 failed and 6 were blocked. The offline installation failure prevented completion of dependent offline checks. Earlier Chapter III results were retained as historical evidence and were not counted as current results.

Target: https://baya-baybayin-interactive-learning.netlify.app/. Browser: Chrome 157.0.8103.79 on Windows, isolated temporary profiles, controlled through CDP. Default viewport: 1280 × 800. Emulated viewports: 320 × 568, 390 × 844, 844 × 390 and 768 × 1024. Execution date: 17 November 2026, Asia/Taipei; raw logs use UTC. No production account or learner record was changed; recognition and resume used local-only QA learners. The main deployed JavaScript bundle SHA-256 matched the local export: c45939c550f6491cf68d895127bc4f064550e69cd9eafae3ba5d8b4055e9b0c5. Git HEAD at inspection: 87aed72. The homepage and font responses nevertheless differed from the precache manifest.

Executed to a conclusive outcome: 64. Passed: 62. Failed: 2. Blocked: 6. Not Executed: 0. Pass rate among conclusive cases: 96.9%; blocked cases excluded. Blocked cases may include attempted procedures that could not meet their prerequisites.

High-severity defect BAYA-DEF-01: homepage SRI mismatch aborts service-worker installation; 18 font URLs also returned the HTML shell. Repair deployed asset delivery and regenerate the manifest against final served bytes, then retest offline installation and all dependent cases. No application fix or deployment was made.

Local validation: TypeScript, lint and web export exited 0; 8 targeted Jest suites and 48 tests passed. These supplement, rather than replace, live results.

Testing used headless Chrome on Windows and browser viewport, reduced-motion and offline emulation. No physical mobile device, screen-reader speech, OS-installed PWA launch or authenticated mentor workspace was tested. Story text was compared with the repository, not independently certified for historical or educational accuracy. Image display does not establish publication permission. Generated handwriting strokes tested integration, not recognition accuracy or learner usability. The intermediate input tensor was not independently inspected.

Low-severity defect BAYA-DEF-02: Page 3 activity icons rendered as empty square glyphs while the character images loaded. Correct font delivery and retest the rendered icons. Evidence: screenshots/BAYA-CONTENT-03.png and deployment-integrity.json.
