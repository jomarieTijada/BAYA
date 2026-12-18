from docx import Document
from lxml import etree
import json,hashlib
p=r'C:\Users\jomsa\Downloads\CHAP_3_draft_2 102626 (LATEST).docx'
d=Document(p)
for i,t in enumerate(d.tables):
 if t.cell(0,0).text=='Test Case ID':
  print('TABLE',i,'widths',[c.width.inches for c in t.columns]);print('row',[[c.text for c in r.cells] for r in t.rows][:2]); print('font',[(r.font.name,r.font.size.pt if r.font.size else None) for r in t.cell(1,1).paragraphs[0].runs]);print('table props',t._tbl.tblPr.xml)
print('Normal',d.styles['Normal'].font.name,d.styles['Normal'].font.size)
open('docs/verification/baya-new-features/artifact.md','w').write('Reference: '+p+'\nSHA256: '+hashlib.sha256(open(p,'rb').read()).hexdigest()+'\nLetter portrait 8.5 x 11 inches. Margins left 1.5, right 1 inch. Six columns: Test Case ID, Description, Steps, Expected Results, Actual Results, Status. Captions above, introductory and discussion paragraphs; five cases per logical table. Source uses manually split continuation tables. New insert uses repeating column headings and continuation captions, preserving readable table widths. Source final caption is Table 17. Historical source content is not reused as current results.\n')
