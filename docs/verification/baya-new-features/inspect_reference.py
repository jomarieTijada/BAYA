from docx import Document
import json
p=r'C:\Users\jomsa\Downloads\CHAP_3_draft_2 102626 (LATEST).docx'
d=Document(p)
o=[]
for b in d.element.body:
 if b.tag.endswith('}p'):
  t=''.join(b.itertext())
  if t.strip():o.append(t)
 elif b.tag.endswith('}tbl'):
  from docx.table import Table
  t=Table(b,d)
  o.append('TABLE '+json.dumps([[c.text for c in r.cells] for r in t.rows],ensure_ascii=False))
open('docs/verification/baya-new-features/manuscript-extract.txt','w',encoding='utf-8').write('\n'.join(o))
print([(s.page_width.inches,s.page_height.inches,s.left_margin.inches,s.right_margin.inches) for s in d.sections])
print('tables',len(d.tables))
for i,t in enumerate(d.tables):
 if len(t.columns)==6:
  print(i,[[c.text for c in r.cells] for r in t.rows][:2])
  print(t.rows[0].cells[0]._tc.xml[:1200])
