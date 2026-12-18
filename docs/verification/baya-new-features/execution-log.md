# Execution log

Executed 17 November 2026 (Asia/Taipei). Raw test timestamps are UTC.

1. Read the pasted testing brief and inspected the Chapter III table structure, captions 14, 15 and 17, table widths and Times New Roman 12-point typography. Original manuscript hash retained in artifact.md.
2. Inspected current source and recent commits. Added lesson resume as a substantial fourteenth feature group. No tracked application source changed.
3. Opened the exact supplied deployment in isolated headless Chrome profiles. Captured DOM, screenshots, accessibility tree, viewport metrics and model outputs.
4. Retained initial harness serialization failures in harness-initial. Corrected DOM Boolean conversion and language checks. Corrected cumulative text scaling and waited for image loading. These were harness faults, not application failures.
5. Ran genuine WebGPU inference through shipped modules and pointer-driven UI submission. Created only local QA learner profiles. Captured attempt counts 0→1→2 and actual model outputs. The historical cache-check label in litert/production-browser.json says “successful installation” despite an empty inventory; it is not treated as a pass. Updated script wording makes this explicit for future runs. An offline-looking HTTP cache result is not evidence of successful PWA installation.
6. Diagnosed failed service-worker installation using Chrome service-worker errors and a read-only integrity audit of 186 deployed resources. The homepage and 18 font resources mismatched their digests. A fresh installation remained uncontrolled after 450 seconds. Identified Page 3 square icon glyphs by visual review; overrode its image-only automated pass with a visual failure.
7. Local TypeScript, lint and web export returned exit 0. Eight targeted Jest suites passed, 48 tests. Main deployed JS bytes matched the local export; HTML/font delivery differed.
8. Generated 14 six-column, five-case tables numbered 18–31, CSV, Markdown report, evidence index and summary. The report records 62 Passed, 2 Failed, 6 Blocked and no Not Executed cases. Blocked cases include attempted procedures whose prerequisite was absent.
9. Bundled render_docx.py failed because LibreOffice was unavailable. Used Microsoft Word PDF export and bundled pypdfium2 to render all 28 pages. Inspected all pages and re-reviewed changed pages after corrections. PDF and render PNGs are internal QA, not delivered artifacts.

No deployment or application fix was performed. Real learner data and the supplied manuscript were not modified.


## Corrections and local retest — 18 November 2026

The offline defect was corrected by exempting only the mutable HTML shell from an exact byte digest while checking its expected entry-script references. All 185 static asset digests remain enforced. The exported font plugin assigns root-relative /assets/fonts/ URLs, leaving Metro development paths unchanged. Netlify missing-asset rules precede the SPA fallback.

A test server injected a hosting comment into HTML and disabled normal HTTP caching. The corrected service worker activated and the five offline cases passed. Chrome reported Ionicons loaded; visual review confirmed the search, sound, pencil and leaf icons. All five resume checks passed, including offline draft restoration. The first font-path iteration was relative and was corrected before final retesting; final clean export cache: baya-pwa-a522c977ea9f7850.

Validation: TypeScript exit 0; lint exit 0; clean Expo web export passed; 58 tests in 8 targeted suites passed. A read-only local asset audit verified 185 checksums and a 404 for a missing font. The original 70 live outcomes are unchanged. Fifteen local reruns are recorded separately in local-retest-results.json and the CSV retest columns. Word Tables 32–34 append the retests to the 14 historical tables. The document renders to 34 pages.

No deployment was performed. Do not use the local passing statuses as evidence that the existing Netlify deployment is fixed. The mentor test still needs authorized credentials.
