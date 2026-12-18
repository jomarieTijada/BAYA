import pypdfium2 as pdf
from PIL import Image,ImageDraw
from pathlib import Path
root=Path('docs/verification/baya-new-features');out=root/'render-qa';out.mkdir(exist_ok=True)
p=pdf.PdfDocument(root/'report-qa.pdf');print('pages',len(p))
for i,page in enumerate(p):
 im=page.render(scale=1.5).to_pil();im.save(out/f'page-{i+1}.png')
 txt=page.get_textpage().get_text_range();print(i+1,len(txt),txt[:50].replace('\r',' ').replace('\n',' '))
for b in range(0,len(p),4):
 canvas=Image.new('RGB',(1224,1584),'#ddd')
 for i in range(b,min(b+4,len(p))):
  im=Image.open(out/f'page-{i+1}.png');im.thumbnail((612,792));canvas.paste(im,((i-b)%2*612,(i-b)//2*792));ImageDraw.Draw(canvas).text(((i-b)%2*612+5,(i-b)//2*792+5),str(i+1),fill='red')
 canvas.save(out/f'contact-{b//4+1}.png')
