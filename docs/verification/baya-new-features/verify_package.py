from pathlib import Path
from docx import Document
import json,hashlib,zipfile,collections
r=Path('docs/verification/baya-new-features');rows=json.loads((r/'test-results.json').read_text(encoding='utf-8'));d=Document(r/'BAYA_New_Features_Functional_Test_Results.docx')
assert len(d.tables)==14 and all(len(t.rows)==6 and len(t.columns)==6 for t in d.tables)
assert len(rows)==70 and len({x['id'] for x in rows})==70
assert collections.Counter(x['status'] for x in rows)=={'Passed':62,'Failed':2,'Blocked':6}
for x in rows:
 assert x['actual'] and x['expected']!=x['actual']
 assert all((r/e).exists() for e in x['evidence'])
ref=Path(r'C:\Users\jomsa\Downloads\CHAP_3_draft_2 102626 (LATEST).docx');sha=hashlib.sha256(ref.read_bytes()).hexdigest();assert sha in (r/'artifact.md').read_text()
qa={'cases':70,'groups':14,'tables':14,'table_numbers':'18–31','statuses':dict(collections.Counter(x['status'] for x in rows)),'unique_ids':True,'evidence_exists':True,'source_unchanged_sha256':sha,'rendered_pages':28,'render_method':'Microsoft Word PDF export, rendered with bundled pypdfium2; bundled LibreOffice unavailable','visual_review':'All 28 pages reviewed; changed pages re-reviewed after edits; no clipping, overlaps or blank pages.'}
(r/'quality-verification.json').write_text(json.dumps(qa,indent=2),encoding='utf-8')
(r/'execution-log.md').write_text('''# Execution log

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
''',encoding='utf-8')
with (r/'BAYA_New_Features_Test_Report.md').open('a',encoding='utf-8') as f:f.write('\n\nAdditional visual defect: **BAYA-DEF-02 (Low)** — Page 3 activity icons rendered as empty square glyphs while the character images loaded. See [defect details](defects/BAYA-DEF-02.md) for reproduction, evidence and the proposed font-delivery correction.\n')
(r/'README.md').write_text('''# BAYA functional testing package

Start with BAYA_Functional_Testing_Summary.md. The editable Word document contains Tables 18–31. Use BAYA_New_Features_Test_Cases.csv or test-results.json for adjudicated results and BAYA_Test_Evidence_Index.md for evidence links.

Raw observations.json and earlier harness logs intentionally retain original outcomes; they are not the final status authority. See execution-log.md for corrections and adjudication. Reusable scripts are under scripts/testing in the archive and in the repository. Run them from the BAYA repository root with Node.js and Chrome available. The tests are hardcoded to the supplied deployment and use isolated profiles. Content comparison requires the existing TypeScript dependency and repository source. Build the report with the bundled Python interpreter and build_report.py, retaining its source manuscript path or updating that path for another machine. The main harness does not autonomously adjudicate visual defects; inspect screenshots before finalizing new results.

No physical-device, OS-installed PWA, authenticated mentor or recognition accuracy claim is made. Repair deployment asset delivery, then rerun PWA-dependent cases and repeat the Page 3 visual check.
''',encoding='utf-8')
archive=Path('docs/verification/BAYA_Functional_Testing_Package.zip')
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
 for p in r.rglob('*'):
  if not p.is_file():continue
  rel=p.relative_to(r)
  if rel.parts[0]=='render-qa' or p.suffix=='.pdf' or p.name.startswith('reference') or p.name.startswith('manuscript') or p.name.startswith('render-') or p.name.startswith('render_') or p.name in ['inspect_reference.py','style_reference.py','initial.png']:continue
  z.write(p,str(Path('docs/verification/baya-new-features')/rel))
 for p in Path('scripts/testing').glob('baya-live-*.mjs'):z.write(p,str(p))
 z.write('scripts/testing/device-browser.mjs','scripts/testing/device-browser.mjs')
print(qa);print('archive MB',round(archive.stat().st_size/1e6,2))
