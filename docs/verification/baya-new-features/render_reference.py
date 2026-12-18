import pypdfium2 as pdf
p=pdf.PdfDocument('docs/verification/baya-new-features/reference.pdf'); print('pages',len(p))
for i in range(len(p)):
 page=p[i];t=page.get_textpage().get_text_range()
 if any(x in t for x in ['Table 14','Table 15','Table 17']):
  page.render(scale=1.3).to_pil().save(f'docs/verification/baya-new-features/reference-page-{i+1}.png');print(i+1,t[:60])
