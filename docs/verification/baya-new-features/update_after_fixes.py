from pathlib import Path
import json,csv,copy,hashlib
from docx import Document
from docx.shared import Inches,Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
R=Path(__file__).parent; H=R/'history/live-2026-11-17'; F=R/'local-fix-retest'
load=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
original=load(H/'test-results.json');by={r['id']:r for r in original}
offline=load(F/'offline-retest.json');sw=load(F/'offline-preparation.json');fonts=load(F/'font-check.json');resume=load(F/'resume-results.json');audit=load(F/'asset-audit.json')
assert sw['controller'] and len(offline)==7
assert [s['progress'] for s in offline[:5]]==['20','40','60','80','100']
assert all(not s['online'] for s in offline)
assert all(i['loaded'] for s in offline[:5] for i in s['images'])
assert any(f['family']=='ionicons' and f['status']=='loaded' for f in fonts['fonts'])
assert all(a['match'] for a in audit['assets']) and audit['missingFontStatus']==404
assert len(resume)==5 and all(r['status']=='Passed' for r in resume)
env='Local production export at http://127.0.0.1:5055; Windows; isolated Chrome 157; 1280 × 800; HTTP cache disabled for offline checks; hosting-added HTML comment simulated. Not the live Netlify deployment.'
intro='Update of 18 November 2026: both reported defects passed local retesting after corrections. Fifteen cases were rerun across offline operation, visual assets and lesson resume; all 15 passed. Tables 18–31 retain the original live results. Tables 32–34 record the local retests separately. Production deployment and live verification remain pending; the authenticated mentor case remains blocked.'
fix='The service worker now accepts hosting-added HTML comments while verifying the expected entry-script references. Exact checksums remain enforced for scripts, model files, runtime files and other static assets. Exported fonts use root-relative /assets/fonts/ URLs. Missing static asset routes return 404 rather than the application HTML shell.'
actuals={
 'OFFLINE':[
 'The corrected service worker activated and cached the export despite the injected hosting comment. All 185 checksummed assets matched.',
 'With HTTP cache disabled and network emulation offline, Settings reloaded and opened storybook Page 1.',
 'All five pages advanced in order offline, with every recorded local image loaded.',
 'Offline Settings accepted Tagalog; replay opened Kilalanin ang BAYA! without a network connection.',
 'The welcome screen reloaded offline in Tagalog without reopening the acknowledged introduction.'
 ],
 'ASSET':[
 'The intact Bayani mascot loaded on Page 1 in the cached offline storybook.',
 'The real-eagle collage and source caption loaded on Page 2 while offline.',
 'The search, sound, pencil and leaf icons rendered correctly. Ionicons loaded from the root-relative font URL; the four character images also loaded.',
 'Ba, Be/Bi and Bo/Bu guide images loaded on Page 4 while offline.',
 'Both organization artworks and the Mini Gavino portrait loaded on Page 5 while offline.'
 ],
 'RESUME':[
 'Home identified the active Vowels topic and offered Continue.',
 'Continue restored the Vowels writing topic with a stroke path identical to the original draft.',
 'The original stroke path survived a full reload of the writing topic.',
 'Switching to Tagalog and continuing the topic retained the original draft geometry.',
 'After successful cache installation, an offline reload restored the writing draft exactly, with the HTTP cache disabled.'
 ]}
ret=[]
for group in ['OFFLINE','ASSET','RESUME']:
 for i in range(1,6):
  row=copy.deepcopy(by[f'BAYA-{group}-{i:02}']);row['execution_round']='local-fix-2026-11-18';row['execution_date']='2026-11-18';row['environment']=env;row['actual']=actuals[group][i-1];row['status']='Passed'
  if group=='ASSET':ev=['font-check.json','screenshots/icons-online.png'] if i==3 else [f'verified-offline-{i}.json',f'screenshots/verified-offline-{i}.png']
  elif group=='RESUME':ev=['resume-results.json',f'screenshots/BAYA-RESUME-{i:02}.png']
  else:ev=[['offline-preparation.json','asset-audit.json'],['verified-offline-1.json','screenshots/verified-offline-1.png'],['offline-retest.json','screenshots/verified-offline-5.png'],['verified-offline-tagalog.json','screenshots/verified-offline-tagalog.png'],['verified-offline-reload.json','screenshots/verified-offline-reload.png']][i-1]
  row['evidence']=['local-fix-retest/'+e for e in ev]
  for e in row['evidence']:assert (R/e).is_file()
  ret.append(row)
(R/'local-retest-results.json').write_text(json.dumps(ret,indent=2,ensure_ascii=False),encoding='utf-8')
retby={r['id']:r for r in ret}
for row in original:
 if row['id'] in retby:row['local_retest']=retby[row['id']]
(R/'test-results.json').write_text(json.dumps(original,indent=2,ensure_ascii=False),encoding='utf-8')
with (H/'BAYA_New_Features_Test_Cases.csv').open(encoding='utf-8-sig',newline='') as f:
 reader=csv.DictReader(f);fields=list(reader.fieldnames);records=list(reader)
extra=['Local Retest Status','Local Retest Actual Results','Local Retest Date','Local Retest Environment','Local Retest Evidence']
with (R/'BAYA_New_Features_Test_Cases.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.DictWriter(f,fieldnames=fields+extra);w.writeheader()
 for r in records:
  rr=retby.get(r['Global Test ID'])
  if rr:r.update(dict(zip(extra,[rr['status'],rr['actual'],rr['execution_date'],env,'; '.join(rr['evidence'])])))
  w.writerow(r)
groups=[('OFFLINE','Offline Storybook and PWA Local Retest Results'),('ASSET','Storybook Visual Assets Local Retest Results'),('RESUME','Lesson Resume and Draft Persistence Local Retest Results')]
discussions={
 'OFFLINE':'All five local retests passed. Installation tolerated the simulated hosting comment and offline replay, language selection and state retention worked with the normal HTTP cache disabled. These results validate the corrected local export, not an installed native PWA or the current Netlify deployment.',
 'ASSET':'All five local visual-asset retests passed. Page 3 no longer displayed empty-square icons, and the font loaded from its root-relative URL. The other four pages retained their imagery offline. This closes BAYA-DEF-02 locally; production confirmation remains pending.',
 'RESUME':'All five local resume retests passed. The draft geometry survived continuation, reload, language switching and an offline reload after successful service-worker installation. The original offline blocker is resolved in this local environment.'}
doc=Document(H/'BAYA_New_Features_Functional_Test_Results.docx')
p=doc.paragraphs[1].insert_paragraph_before(intro);p.paragraph_format.space_after=Pt(8)
def para(text,bold=False,center=False):
 p=doc.add_paragraph(text);p.paragraph_format.first_line_indent=Inches(0);p.paragraph_format.space_after=Pt(6)
 if center:p.alignment=WD_ALIGN_PARAGRAPH.CENTER
 for r in p.runs:r.bold=bold;r.font.name='Times New Roman';r.font.size=Pt(12)
 return p
headers=['Test Case ID','Description','Steps','Expected Results','Actual Results','Status'];widths=[.66,1.23,1.18,1,1.22,.71]
md='\n\n# Local correction and retest update — 18 November 2026\n\n'+intro+'\n\n'+fix+'\n\n'+env+'\n\nValidation: 58 tests in 8 targeted suites passed; TypeScript, lint and the clean web export passed. Asset audit: 185/185 checksum matches and missing-font request returned 404.\n\n'
index='\n\n## Local retest evidence — 18 November 2026\n\n'
for number,(g,title) in enumerate(groups,32):
 p=para('Local retest on 18 November 2026. '+env);p.paragraph_format.page_break_before=True
 if number==32:para(fix)
 para('Table '+str(number),True,True).paragraph_format.keep_with_next=True
 para(title,True,True).paragraph_format.keep_with_next=True
 table=doc.add_table(rows=1,cols=6);table.style='Table Grid';table.autofit=False
 for c,w in zip(table.columns,widths):c.width=Inches(w)
 for c,h in zip(table.rows[0].cells,headers):c.text=h
 table.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:tblHeader'))
 md+=f'## Table {number} — {title}\n\n| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |\n|---|---|---|---|---|---|\n'
 for r in [r for r in ret if r['id'].split('-')[1]==g]:
  vals=[r['local_id'],r['description'],'\n'.join(f'{i}. {s}' for i,s in enumerate(r['steps'],1)),r['expected'],r['actual'],r['status']]
  for c,v in zip(table.add_row().cells,vals):c.text=v
  md+='| '+' | '.join(v.replace('\n','<br>').replace('|','/') for v in vals)+' |\n'
  index+=f'- **{r["id"]} local retest — Passed**: '+', '.join(f'[{e}]({e})' for e in r['evidence'])+'\n'
 for ri,row in enumerate(table.rows):
  row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
  for ci,c in enumerate(row.cells):
   c.width=Inches(widths[ci])
   for p in c.paragraphs:
    p.paragraph_format.space_before=Pt(2);p.paragraph_format.space_after=Pt(2);p.paragraph_format.line_spacing=1;p.paragraph_format.first_line_indent=Inches(0)
    if ri==5:p.paragraph_format.keep_with_next=True
    p.alignment=WD_ALIGN_PARAGRAPH.CENTER if ri==0 or ci in [0,5] else WD_ALIGN_PARAGRAPH.LEFT
    for run in p.runs:run.font.name='Times New Roman';run.font.size=Pt(12);run.bold=ri==0
 para('Table '+str(number)+'. '+discussions[g]);md+='\n'+discussions[g]+'\n\n'
doc.save(R/'BAYA_New_Features_Functional_Test_Results.docx')
(R/'BAYA_New_Features_Test_Report.md').write_text((H/'BAYA_New_Features_Test_Report.md').read_text(encoding='utf-8')+md,encoding='utf-8')
(R/'BAYA_Test_Evidence_Index.md').write_text((H/'BAYA_Test_Evidence_Index.md').read_text(encoding='utf-8')+index,encoding='utf-8')
(R/'BAYA_Functional_Testing_Summary.md').write_text('# Update — 18 November 2026\n\n'+intro+'\n\n'+fix+'\n\n'+env+'\n\n**Live baseline:** 70 cases, 62 passed, 2 failed, 6 blocked. **Local retest:** 15 existing cases rerun, 15 passed, 0 failed. These counts describe separate executions and must not be merged into a live pass total.\n\n58 targeted automated tests passed; clean export, TypeScript and lint passed. No deployment was performed.\n\n'+(H/'BAYA_Functional_Testing_Summary.md').read_text(encoding='utf-8'),encoding='utf-8')
for id in ['01','02']:
 p=R/f'defects/BAYA-DEF-{id}.md';text=p.read_text(encoding='utf-8');tag='\n\n## Local retest on 18 November 2026\n\n'
 if tag in text:text=text.split(tag)[0]
 text+=tag+'Status: Fixed and verified in the local production export. Deployment and live confirmation remain pending. '+('The worker activated with a simulated hosting HTML comment; all 185 checksummed assets matched and five offline cases passed.' if id=='01' else 'The four Page 3 activity icons rendered correctly; Chrome reported Ionicons loaded from /assets/fonts/.')+' See ../local-retest-results.json and ../local-fix-retest/. Original live failure retained above.\n'
 p.write_text(text,encoding='utf-8')
print('Updated 70-case ledger with 15 separate passing local retests; 17 five-case Word tables.')
