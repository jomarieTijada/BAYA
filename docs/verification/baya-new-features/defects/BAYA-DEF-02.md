# BAYA-DEF-02 — Missing activity icon glyphs

Severity: Low. Failed case: BAYA-ASSET-03. Environment: Chrome 157.0.8103.79, Windows, 1280 × 800.

Reproduction: Open the live application, dismiss the introduction if needed, open learner Settings, select the storybook replay option, and advance to Page 3.

Expected: activity illustrations and their small search, sound, writing and growth icons display correctly.

Actual: the Baybayin character images and captions loaded, but the small icons rendered as empty square glyphs. Evidence: ../screenshots/BAYA-CONTENT-03.png. The independent asset audit found the Ionicons font URL and other font URLs returning the HTML shell: ../deployment-integrity.json.

Likely cause: incorrect static font delivery, supported by the HTML response at the icon-font URL. Proposed correction: deploy the required font files at their referenced paths and avoid HTML fallback for missing fonts; retest the icon glyphs. No fix or deployment was performed.


## Local retest on 18 November 2026

Status: Fixed and verified in the local production export. Deployment and live confirmation remain pending. The four Page 3 activity icons rendered correctly; Chrome reported Ionicons loaded from /assets/fonts/. See ../local-retest-results.json and ../local-fix-retest/. Original live failure retained above.
