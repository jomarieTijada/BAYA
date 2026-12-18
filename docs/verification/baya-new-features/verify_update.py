from pathlib import Path
from docx import Document
import json,csv,zipfile,hashlib,collections
r=Path('docs/verification/baya-new-features');rows=json.loads((r/'test-results.json').read_text(encoding='utf-8'));ret=json.loads((r/'local-retest-results.json').read_text(encoding='utf-8'));d=Document(r/'BAYA_New_Features_Functional_Test_Results.docx')
assert len(rows)==70 and len({x['id'] for x in rows})==70
assert len(ret)==15 and all(x['status']=='Passed' for x in ret)
assert len(d.tables)==17 and all(len(t.rows)==6 and len(t.columns)==6 for t in d.tables)
assert collections.Counter(x['status'] for x in rows)=={'Passed':62,'Failed':2,'Blocked':6}
for x in ret:assert all((r/e).is_file() for e in x['evidence'])
with (r/'BAYA_New_Features_Test_Cases.csv').open(encoding='utf-8-sig',newline='') as f:
 c=list(csv.DictReader(f));assert len(c)==70 and sum(x['Local Retest Status']=='Passed' for x in c)==15
sw=Path('apps/mobile/dist/sw.js').read_text();import re
cache=re.search(r'const CACHE_NAME = "([^"]+)"',sw)[1]
manifest={'local_retest_date':'2026-11-18','cache_version':cache,'url':'http://127.0.0.1:5055','live_deployment_updated':False,'live_baseline':{'Passed':62,'Failed':2,'Blocked':6},'local_retests':{'Passed':15,'Failed':0,'Blocked':0},'word_tables':17,'word_pages':34,'automated_tests':58,'visual_qa':'Pages 2–28 unchanged from reviewed baseline; updated page 1 and new pages 29–34 visually reviewed.'}
(r/'quality-verification.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
log='''\n\n## Corrections and local retest — 18 November 2026

The offline defect was corrected by exempting only the mutable HTML shell from an exact byte digest while checking its expected entry-script references. All 185 static asset digests remain enforced. The exported font plugin assigns root-relative /assets/fonts/ URLs, leaving Metro development paths unchanged. Netlify missing-asset rules precede the SPA fallback.

A test server injected a hosting comment into HTML and disabled normal HTTP caching. The corrected service worker activated and the five offline cases passed. Chrome reported Ionicons loaded; visual review confirmed the search, sound, pencil and leaf icons. All five resume checks passed, including offline draft restoration. The first font-path iteration was relative and was corrected before final retesting; final clean export cache: '''+cache+'''.

Validation: TypeScript exit 0; lint exit 0; clean Expo web export passed; 58 tests in 8 targeted suites passed. A read-only local asset audit verified 185 checksums and a 404 for a missing font. The original 70 live outcomes are unchanged. Fifteen local reruns are recorded separately in local-retest-results.json and the CSV retest columns. Word Tables 32–34 append the retests to the 14 historical tables. The document renders to 34 pages.

No deployment was performed. Do not use the local passing statuses as evidence that the existing Netlify deployment is fixed. The mentor test still needs authorized credentials.
'''
with (r/'execution-log.md').open('a',encoding='utf-8') as f:f.write(log)
with (r/'README.md').open('a',encoding='utf-8') as f:f.write('''\n\n## Updated local fixes

Latest local retests: 18 November 2026. Run `node scripts/testing/baya-fix-server.mjs` in one terminal after a clean web export, then run `baya-fix-offline.mjs`, `baya-fix-resume.mjs` and `baya-fix-audit.mjs` from scripts/testing. Scripts use localhost and isolated profiles; they do not deploy. Run the Python `update_after_fixes.py` after verified retesting to append local evidence to the original live baseline. Baseline deliverables are retained under history/live-2026-11-17. Do not rerun build_report.py after the update unless intentionally rebuilding the baseline.
''')
archive=Path('docs/verification/BAYA_Functional_Testing_Package.zip')
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
 for p in r.rglob('*'):
  if not p.is_file():continue
  rel=p.relative_to(r)
  if rel.parts[0]=='render-qa' or p.suffix=='.pdf' or p.name.startswith(('reference','manuscript','render-','render_')) or p.name in ['inspect_reference.py','style_reference.py','initial.png']:continue
  z.write(p,str(Path('docs/verification/baya-new-features')/rel))
 for pattern in ['baya-live-*.mjs','baya-fix-*.mjs']:
  for p in Path('scripts/testing').glob(pattern):z.write(p,str(p))
 z.write('scripts/testing/device-browser.mjs','scripts/testing/device-browser.mjs')
 for n in ['netlify.toml','apps/mobile/metro.config.js','apps/mobile/scripts/export-font-path.cjs','apps/mobile/scripts/generate-pwa-service-worker.mjs','apps/mobile/scripts/__tests__/pwaCache.test.ts','apps/mobile/public/404.html']:z.write(n,n)
print(json.dumps(manifest));print('Package size',round(archive.stat().st_size/1e6,1),'MB')
