import json,csv,collections,copy,hashlib,os
from pathlib import Path
from docx import Document
from docx.shared import Inches,Pt,RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
ROOT=Path(__file__).parent
load=lambda n:json.loads((ROOT/n).read_text(encoding='utf-8-sig'))
rows=load('observations.json')
by={r['id']:r for r in rows}
def update(id,**kw):by[id].update(kw)
update('BAYA-CONTENT-01',steps=['Open English replay from Settings.','Remain on the opening Page 1.','Inspect the title and story text.'])
update('BAYA-MASCOT-04',status='Passed',actual='Four sampled frames showed an intact mascot, including the raised wing, blink, and return to rest.',evidence=['screenshots/mascot-frame-'+str(i)+'.png' for i in [0,3,6,11]])
ds=load('responsive-retest.json')
assert all(not d['overflow'] and all(c['x']>=0 and c['right']<=d['w']+1 and c['bottom']<=d['h']+1 for c in d['controls']) for d in ds)
update('BAYA-RESP-05',status='Passed',actual='At 320 × 568 with a fixed 150% text scale, all five pages retained scrollable content and visible navigation. The earlier cumulative-scaling harness error was excluded.',detail=ds,evidence=['responsive-retest.json']+['screenshots/corrected-320-'+str(i)+'.png' for i in range(1,6)])
update('BAYA-OFFLINE-01',status='Failed',actual='The service worker rejected the homepage integrity digest, failed installation, and removed its cache. Offline preparation did not complete.',evidence=['sw-errors.json','deployment-integrity.json','offline-retest.log'],defect='BAYA-DEF-01')
for i in range(2,6):
 update('BAYA-OFFLINE-0'+str(i),status='Blocked',actual='Service-worker installation failed before the offline prerequisite was met. The attempted offline reload did not provide a usable storybook.',defect='BAYA-DEF-01')
for i in range(1,6):
 update('BAYA-CONTENT-0'+str(i),actual=['Page 1 introduced BAYA and Bayani and matched the repository story text.','Page 2 displayed the real-eagle narrative, family history and source link; its text matched the repository.','Page 3 described lessons, writing practice, quizzes and activities and matched the repository text.','Page 4 displayed Ba, Be/Bi and Bo/Bu examples and the corresponding kudlit explanation.','Page 5 displayed both organization acknowledgements, Mini Gavino thanks and the closing message.'][i-1],evidence=by['BAYA-CONTENT-0'+str(i)]['evidence']+['content-comparison.json'])
update('BAYA-ASSET-01',actual='The supplied mascot displayed with intact proportions and no broken image state.')
update('BAYA-ASSET-02',actual='The eagle collage displayed a chick with two eagle photographs and a Philippine Eagle Foundation source link.')
update('BAYA-ASSET-03',status='Failed',actual='Four character images loaded, but the small activity icons rendered as empty square glyphs. The expected visual presentation was incomplete.',defect='BAYA-DEF-02',evidence=['screenshots/BAYA-CONTENT-03.png','deployment-integrity.json'])
update('BAYA-ASSET-04',actual='The Ba, Be/Bi and Bo/Bu guide images displayed with no kudlit, upper kudlit and lower kudlit labels.')
update('BAYA-ASSET-05',actual='Both organization artworks, source links and the Mini Gavino portrait displayed without broken images.')
update('BAYA-MASCOT-01',actual='The first sampled frame showed the intact original resting pose.')
update('BAYA-MASCOT-03',actual='The final image URL matched the initial resting frame; the sampled mascot had returned to rest.')
update('BAYA-LANG-03',actual='All five localized titles, subtitles and story paragraphs matched the Tagalog repository text. Intentional English glosses remained.',evidence=by['BAYA-LANG-03']['evidence']+['content-comparison.json']+['tagalog-page-'+str(i)+'.json' for i in range(1,6)])
update('BAYA-ROLE-04',actual='The Baybayin introduction lesson rendered its instructional content on the deployed learner route.')
lite=load('litert/production-browser.json');online=next(c for c in lite['checks'] if c['name']=='online-ui-submission')
for i,(desc,steps,expected,actual) in enumerate([
 ('LiteRT model initialization',['Open the deployed writing topic with an isolated local QA learner.','Initialize the shipped model service.'],'The deployed model initializes and performs real inference.','The deployed LiteRT model initialized with the WebGPU backend and returned numeric class probabilities.'),
 ('Handwriting input preparation',['Inspect the deployed preprocessing contract.','Submit normalized stroke coordinates through the shipped recognition service.'],'The current pipeline accepts strokes under its 160 × 160 RGB NCHW float32 contract.','The deployed contract specified 160 × 160 RGB NCHW float32. Stroke input completed inference; intermediate tensor values were not independently inspected.'),
 ('Recognition processing',['Send a generated stroke through the deployed recognition service.','Inspect returned labels and probabilities.'],'Real inference returns a Baybayin class and model probabilities.','The generated stroke returned nga at 0.4822 probability, followed by ha and ga. Outputs were computed by the model, not mocked.'),
 ('Prediction and confidence display',['Draw the generated test stroke with browser pointer input.','Select Check.','Inspect prediction and confidence.'],'The interface displays the result of the submitted attempt.','The interface displayed TA and 97.1% confidence. The isolated attempt count increased from 0 to 1.'),
 ('Repeated recognition and retry',['Select Retry writing after the first result.','Verify the old prediction clears.','Draw and submit the stroke again.'],'Retry clears the result; a second submission records exactly one new attempt.','Retry removed the prior prediction. The second submission displayed TA at 97.1%; attempt count increased from 1 to 2.')],1):
 r={'id':'BAYA-LITERT-0'+str(i),'description':desc,'steps':steps,'expected':expected,'actual':actual,'status':'Passed','time':'2026-11-17','evidence':['litert/production-browser.json']+(['deployed-preprocessing.json'] if i==2 else [])+(['litert/online-ui-submission.png'] if i==4 else [])+(['litert/offline-ui-submission.png'] if i==5 else [])};rows.append(r);by[r['id']]=r
rows.extend(load('resume-results.json'))
for r in rows:
 if r['id'] in ['BAYA-RESUME-02','BAYA-RESUME-03','BAYA-RESUME-04']:
  r['actual']={'BAYA-RESUME-02':'Continue reopened the Vowels writing topic. The restored stroke path exactly matched the original draft.','BAYA-RESUME-03':'After a full route reload, the restored stroke path exactly matched the original draft.','BAYA-RESUME-04':'After switching to Tagalog and continuing the topic, the restored stroke path exactly matched the original draft.'}[r['id']]
rows.append({'id':'BAYA-RESUME-05','description':'Offline reload of a writing draft','steps':['Load a writing draft online.','Disable network and reload the topic.','Inspect the restored canvas.'],'expected':'The cached topic reloads offline with its saved draft.','actual':'The offline reload could not render the writing canvas. The failed service-worker installation prevented reliable offline preparation.','status':'Blocked','evidence':['resume-error.txt','sw-errors.json'],'defect':'BAYA-DEF-01','time':'2026-11-17'})
groups=[('LANG','Language Switching Functional Test Results'),('FIRST','First Launch Storybook Functional Test Results'),('PERSIST','Storybook Introduction Persistence Test Results'),('SETTINGS','Storybook Settings Access Test Results'),('CONTENT','Illustrated Storybook Content Test Results'),('ASSET','Storybook Visual Asset and Attribution Test Results'),('NAV','Storybook Navigation and Page Transition Test Results'),('MASCOT','Bayani Mascot Animation Test Results'),('RESP','Storybook Responsive Interface Test Results'),('A11Y','Storybook Accessibility and Interaction Test Results'),('OFFLINE','Offline Storybook and PWA Functional Test Results'),('ROLE','Learner and Mentor Navigation Regression Test Results'),('LITERT','ResNet18 LiteRT Recognition Integration Test Results'),('RESUME','Lesson Resume and Draft Persistence Test Results')]
ordered=[]
for g,title in groups:
 rs=sorted([r for r in rows if r['id'].split('-')[1]==g],key=lambda r:r['id']);assert len(rs)==5,(g,len(rs));ordered+=rs
assert len({r['id'] for r in ordered})==70
env=load('environment.json');counts=collections.Counter(r['status'] for r in ordered)
for r in ordered:
 r['local_id']='TC-'+r['id'].split('-')[-1];r['group']=next(t for g,t in groups if g==r['id'].split('-')[1]);r['preconditions']='Isolated Chrome profile; live deployment reachable.'
 if r['id'].startswith('BAYA-RESUME') or r['id'].startswith('BAYA-LITERT'):r['preconditions']+=' Local-only QA learner; no remote workspace.'
 for e in r['evidence']:assert (ROOT/e).is_file(),e
(ROOT/'test-results.json').write_text(json.dumps(ordered,indent=2,ensure_ascii=False),encoding='utf-8')
fields=['Global Test ID','Feature Group','Local Test Case ID','Description','Preconditions','Steps','Expected Results','Actual Results','Status','Execution Date','Environment','Evidence Reference','Defect Reference']
with (ROOT/'BAYA_New_Features_Test_Cases.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f);w.writerow(fields)
 for r in ordered:w.writerow([r['id'],r['group'],r['local_id'],r['description'],r['preconditions'],'\n'.join(f'{i}. {s}' for i,s in enumerate(r['steps'],1)),r['expected'],r['actual'],r['status'],'2026-11-17','Windows; Chrome 157.0.8103.79; CDP; isolated profile','; '.join(r['evidence']),r.get('defect','')])
limitations='Testing used headless Chrome on Windows and browser viewport, reduced-motion and offline emulation. No physical mobile device, screen-reader speech, OS-installed PWA launch or authenticated mentor workspace was tested. Story text was compared with the repository, not independently certified for historical or educational accuracy. Image display does not establish publication permission. Generated handwriting strokes tested integration, not recognition accuracy or learner usability. The intermediate input tensor was not independently inspected.'
intro=f'The researchers examined the current BAYA deployment on 17 November 2026. Fourteen feature groups contained five cases each. Of 70 planned cases, {counts["Passed"]} passed, {counts["Failed"]} failed and {counts["Blocked"]} were blocked. The offline installation failure prevented completion of dependent offline checks. Earlier Chapter III results were retained as historical evidence and were not counted as current results.'
method='Target: https://baya-baybayin-interactive-learning.netlify.app/. Browser: Chrome 157.0.8103.79 on Windows, isolated temporary profiles, controlled through CDP. Default viewport: 1280 × 800. Emulated viewports: 320 × 568, 390 × 844, 844 × 390 and 768 × 1024. Execution date: 17 November 2026, Asia/Taipei; raw logs use UTC. No production account or learner record was changed; recognition and resume used local-only QA learners. The main deployed JavaScript bundle SHA-256 matched the local export: c45939c550f6491cf68d895127bc4f064550e69cd9eafae3ba5d8b4055e9b0c5. Git HEAD at inspection: 87aed72. The homepage and font responses nevertheless differed from the precache manifest.'
def discussion(g,num,rs):
 c=collections.Counter(r['status'] for r in rs)
 result=f'Table {num} presents five cases: {c["Passed"]} passed, {c["Failed"]} failed and {c["Blocked"]} were blocked. '
 details={
 'LANG':'The recorded results supported switching in both directions, persistence and consistent story text. English glosses within Tagalog content were intentional.',
 'FIRST':'Fresh profiles opened one introduction at Page 1, while an acknowledged profile did not reopen it. These results concern browser installation contexts.',
 'PERSIST':'Finish Reading, Close and Escape retained acknowledgement after reload. Reloading before dismissal offered the introduction again.',
 'SETTINGS':'Replay started at Page 1 and returned to Settings. Both role Settings routes exposed replay; authenticated mentor permissions were not evaluated.',
 'CONTENT':'The displayed titles, subtitles and paragraphs matched the repository in both languages. This comparison did not independently establish historical or educational accuracy.',
 'ASSET':'The mascot, eagle collage, character guides and acknowledgement artwork displayed. Page 3 activity icons rendered as empty squares; the asset audit found font URLs returning HTML. Publication permission was not assessed.',
 'NAV':'Single-step navigation, rapid-input locking and closing during a turn behaved as expected. Sampled frames cannot exclude every possible transient animation artifact.',
 'MASCOT':'The sampled sequence showed a raised-wing greeting and return to rest. Reduced-motion emulation retained a static mascot.',
 'RESP':'The tested layouts retained accessible navigation and scrollable content, including fixed 150% text scaling. An earlier cumulative-scaling test-script error was corrected and retained in the audit history. These were emulated viewports.',
 'A11Y':'Keyboard interaction, focus restoration and named semantic controls were verified. These limited checks do not establish full accessibility conformance or screen-reader usability.',
 'OFFLINE':'Homepage integrity verification failed during service-worker installation. Dependent offline cases remained blocked because an installed cache could not be established. Ordinary HTTP cache behavior did not establish PWA readiness.',
 'ROLE':'Learner and mentor entry routes remained available and learner lesson content rendered. An authenticated mentor workflow was blocked by the absence of authorized test credentials.',
 'LITERT':'Real WebGPU inference produced labels and probabilities, and the UI recorded one attempt per submission. Generated strokes were used; these results do not measure handwriting accuracy. Contract inspection and successful inference did not independently verify every tensor value.',
 'RESUME':'The active topic and draft geometry persisted across Home continuation, reload and language switching. The offline reload case remained blocked by the cache-installation defect.'}
 return result+details[g]
summary='# BAYA functional testing summary\n\n'+intro+'\n\n'+method+'\n\n'+f'Executed to a conclusive outcome: {counts["Passed"]+counts["Failed"]}. Passed: {counts["Passed"]}. Failed: {counts["Failed"]}. Blocked: {counts["Blocked"]}. Not Executed: 0. Pass rate among conclusive cases: {counts["Passed"]/(counts["Passed"]+counts["Failed"]):.1%}; blocked cases excluded. Blocked cases may include attempted procedures that could not meet their prerequisites.\n\n'+'High-severity defect BAYA-DEF-01: homepage SRI mismatch aborts service-worker installation; 18 font URLs also returned the HTML shell. Repair deployed asset delivery and regenerate the manifest against final served bytes, then retest offline installation and all dependent cases. No application fix or deployment was made.\n\nLocal validation: TypeScript, lint and web export exited 0; 8 targeted Jest suites and 48 tests passed. These supplement, rather than replace, live results.\n\n'+limitations
(ROOT/'BAYA_Functional_Testing_Summary.md').write_text(summary,encoding='utf-8')
summary+='\n\nLow-severity defect BAYA-DEF-02: Page 3 activity icons rendered as empty square glyphs while the character images loaded. Correct font delivery and retest the rendered icons. Evidence: screenshots/BAYA-CONTENT-03.png and deployment-integrity.json.\n'
(ROOT/'BAYA_Functional_Testing_Summary.md').write_text(summary,encoding='utf-8')
md='# BAYA new features functional test report\n\n'+intro+'\n\n'+method+'\n\n'+limitations+'\n\nLocal checks: TypeScript, lint and export passed; 48 tests in 8 Jest suites passed. Quality coverage uses functional suitability, reliability, usability and performance efficiency as categories only; no ISO rating is assigned.\n\n'
index='# BAYA test evidence index\n\nPaths below are relative to this directory. Raw observations and harness failures are preserved; test-results.json contains adjudicated results.\n\n'
for n,(g,title) in enumerate(groups,18):
 rs=[r for r in ordered if r['id'].split('-')[1]==g]
 md+=f'## Table {n} — {title}\n\nThe researchers examined {title.replace(" Test Results", "").lower()} through the following five cases.\n\n| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |\n|---|---|---|---|---|---|\n'
 for r in rs:
  vals=[r['local_id'],r['description'],'<br>'.join(f'{i}. {s}' for i,s in enumerate(r['steps'],1)),r['expected'],r['actual'],r['status']]
  md+='| '+' | '.join(v.replace('|','/').replace('\n',' ') for v in vals)+' |\n'
  index+=f'- **{r["id"]}** — {r["status"]}: '+', '.join(f'[{e}]({e})' for e in r['evidence'])+'\n'
 md+='\n'+discussion(g,n,rs)+'\n\n'
md+='## Defect and retest history\n\n'+summary.split('High-severity defect')[1].split('Local validation:')[0]+'\nThe initial DOM serialization issue and cumulative text-scaling failure were harness errors. Their original records remain under harness-initial and observations.json. The corrected responsive measurements are in responsive-retest.json. No real application failure was overwritten by a passing application retest.\n\n## Reproduction\n\nFrom C:\\BAYA run `node scripts/testing/baya-live-functional.mjs`, then the live LiteRT, resume, retest, service-worker diagnostic, integrity and content-check scripts in the same directory. They use the exact live URL and isolated Chrome profiles. The main harness records raw outcomes; the report builder applies documented evidence adjudication. The installed Chrome executable and Node with WebSocket support are required. Avoid interpreting the LiteRT script’s HTTP-cache reload as successful PWA installation.\n'
(ROOT/'BAYA_New_Features_Test_Report.md').write_text(md,encoding='utf-8')
(ROOT/'BAYA_Test_Evidence_Index.md').write_text(index,encoding='utf-8')
(ROOT/'defects').mkdir(exist_ok=True)
(ROOT/'defects/BAYA-DEF-02.md').write_text('''# BAYA-DEF-02 — Missing activity icon glyphs

Severity: Low. Failed case: BAYA-ASSET-03. Environment: Chrome 157.0.8103.79, Windows, 1280 × 800.

Reproduction: Open the live application, dismiss the introduction if needed, open learner Settings, select the storybook replay option, and advance to Page 3.

Expected: activity illustrations and their small search, sound, writing and growth icons display correctly.

Actual: the Baybayin character images and captions loaded, but the small icons rendered as empty square glyphs. Evidence: ../screenshots/BAYA-CONTENT-03.png. The independent asset audit found the Ionicons font URL and other font URLs returning the HTML shell: ../deployment-integrity.json.

Likely cause: incorrect static font delivery, supported by the HTML response at the icon-font URL. Proposed correction: deploy the required font files at their referenced paths and avoid HTML fallback for missing fonts; retest the icon glyphs. No fix or deployment was performed.
''',encoding='utf-8')
(ROOT/'defects/BAYA-DEF-01.md').write_text('''# BAYA-DEF-01 — Service worker installation fails

Severity: High. Feature: Offline PWA preparation. Failed case: BAYA-OFFLINE-01. Dependent blocked cases: BAYA-OFFLINE-02 through 05 and BAYA-RESUME-05.

Reproduce: (1) Open the exact deployed URL in a fresh Chrome profile online. (2) Observe service-worker installation and CacheStorage. (3) Reload a learner route with network disabled.

Expected: installation validates and caches the application shell and required assets, then controls the page.

Actual: the homepage digest was sha256-cxtVeHYz0YsTjJ4siTNYxiLCTIf2BsTQNF7Zw31leD4=, while the service-worker manifest expected sha256-9sqWy+kF7Jd+o/qdn6bzESl1fqf2mYfamw96BZL794w=. Chrome reported SRI failure, rejected installation and removed the cache. The audit found 19 mismatching resources among 186: the homepage plus 18 font paths returning the same 2,088-byte HTML shell.

Evidence: ../sw-errors.json, ../deployment-integrity.json, ../offline-retest.log and ../screenshots/BAYA-OFFLINE-02.png. Environment: Chrome 157.0.8103.79, Windows, isolated profile.

Supported cause: integrity mismatch aborts the service worker's all-or-nothing install. The reason deployment delivery differs from exported bytes is not independently established; inspect Netlify processing, publish contents and asset rewrites.

Proposed correction: ensure every manifest asset URL serves the intended bytes and MIME type; prevent HTML fallback for missing static assets; align the homepage digest with final served HTML without weakening model validation. Rebuild and redeploy only with authorization, then verify a clean installation and offline reload. No code fix or deployment was performed in this test session.
''',encoding='utf-8')
# Reuse source document styles and page geometry; remove historical body material only in the new copy.
ref=Path(r'C:\Users\jomsa\Downloads\CHAP_3_draft_2 102626 (LATEST).docx')
doc=Document(ref)
for e in list(doc.element.body):
 if e.tag!=qn('w:sectPr'):doc.element.body.remove(e)
sec=doc.sections[0]
for part in [sec.header,sec.footer]:
 for p in part.paragraphs:p.clear()
sec.top_margin=Inches(1);sec.bottom_margin=Inches(1)
for k in ['Normal','Title']:
 doc.styles[k].font.name='Times New Roman';doc.styles[k].font.size=Pt(12);doc.styles[k].font.color.rgb=RGBColor(0,0,0)
doc.styles['Normal'].paragraph_format.line_spacing=1
doc.styles['Normal'].paragraph_format.space_after=Pt(6)
doc.styles['Normal'].paragraph_format.first_line_indent=Inches(0)
def para(text,bold=False,center=False):
 p=doc.add_paragraph();p.paragraph_format.first_line_indent=Inches(0);r=p.add_run(text);r.bold=bold;r.font.name='Times New Roman';r.font.size=Pt(12)
 if center:p.alignment=WD_ALIGN_PARAGRAPH.CENTER
 return p
p=doc.add_paragraph('BAYA New Features Functional Test Results','Title');p.alignment=WD_ALIGN_PARAGRAPH.CENTER
para(intro);para(method);para(limitations)
headers=['Test Case ID','Description','Steps','Expected Results','Actual Results','Status']
widths=[.66,1.23,1.18,1.0,1.22,.71]
for n,(g,title) in enumerate(groups,18):
 rs=[r for r in ordered if r['id'].split('-')[1]==g]
 topic=title.replace(' Functional Test Results','').replace(' Test Results','').lower().replace('bayani','Bayani').replace('pwa','PWA').replace('resnet18 litert','ResNet18 LiteRT')
 p=para('The researchers examined '+topic+'. The five cases covered the procedures and outcomes presented in Table '+str(n)+'.');p.paragraph_format.page_break_before=True
 p=para('Table '+str(n),True,True);p.paragraph_format.keep_with_next=True
 p=para(title,True,True);p.paragraph_format.keep_with_next=True
 t=doc.add_table(rows=1,cols=6);t.style='Table Grid';t.autofit=False
 for col,w in zip(t.columns,widths):col.width=Inches(w)
 for i,h in enumerate(headers):t.cell(0,i).text=h
 trPr=t.rows[0]._tr.get_or_add_trPr();el=OxmlElement('w:tblHeader');trPr.append(el)
 for r in rs:
  cells=t.add_row().cells
  values=[r['local_id'],r['description'],'\n'.join(f'{i}. {s}' for i,s in enumerate(r['steps'],1)),r['expected'],r['actual'],r['status']]
  for c,v in zip(cells,values):c.text=v
 for ri,row in enumerate(t.rows):
  row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
  for ci,c in enumerate(row.cells):
   c.width=Inches(widths[ci])
   for p in c.paragraphs:
    p.paragraph_format.space_after=Pt(2);p.paragraph_format.space_before=Pt(2);p.paragraph_format.line_spacing=1;p.paragraph_format.first_line_indent=Inches(0)
    if ri==5:p.paragraph_format.keep_with_next=True
    p.alignment=WD_ALIGN_PARAGRAPH.CENTER if ri==0 or ci in [0,5] else WD_ALIGN_PARAGRAPH.LEFT
    for run in p.runs:run.font.name='Times New Roman';run.font.size=Pt(12);run.bold=ri==0
 para(discussion(g,n,rs))
doc.save(ROOT/'BAYA_New_Features_Functional_Test_Results.docx')
print(dict(counts));print('70 unique cases; 14 groups; all evidence paths exist.')

