# BAYA functional testing package

Start with BAYA_Functional_Testing_Summary.md. The editable Word document contains Tables 18–31. Use BAYA_New_Features_Test_Cases.csv or test-results.json for adjudicated results and BAYA_Test_Evidence_Index.md for evidence links.

Raw observations.json and earlier harness logs intentionally retain original outcomes; they are not the final status authority. See execution-log.md for corrections and adjudication. Reusable scripts are under scripts/testing in the archive and in the repository. Run them from the BAYA repository root with Node.js and Chrome available. The tests are hardcoded to the supplied deployment and use isolated profiles. Content comparison requires the existing TypeScript dependency and repository source. Build the report with the bundled Python interpreter and build_report.py, retaining its source manuscript path or updating that path for another machine. The main harness does not autonomously adjudicate visual defects; inspect screenshots before finalizing new results.

No physical-device, OS-installed PWA, authenticated mentor or recognition accuracy claim is made. Repair deployment asset delivery, then rerun PWA-dependent cases and repeat the Page 3 visual check.


## Updated local fixes

Latest local retests: 18 November 2026. Run `node scripts/testing/baya-fix-server.mjs` in one terminal after a clean web export, then run `baya-fix-offline.mjs`, `baya-fix-resume.mjs` and `baya-fix-audit.mjs` from scripts/testing. Scripts use localhost and isolated profiles; they do not deploy. Run the Python `update_after_fixes.py` after verified retesting to append local evidence to the original live baseline. Baseline deliverables are retained under history/live-2026-11-17. Do not rerun build_report.py after the update unless intentionally rebuilding the baseline.
