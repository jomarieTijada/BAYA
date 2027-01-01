import csv,math
from PIL import Image,ImageFont,ImageDraw
data=list(csv.DictReader(open('all_v8.csv',encoding='utf-8-sig')))
bad=[r for r in data if r['mode']=='practice' and r['gate']!='accepted']
def font(size,b=False):return ImageFont.truetype('C:/Windows/Fonts/'+('arialbd' if b else 'arial')+'.ttf',size)
def build(rows,cols,name):
 w,h=242,248
 page=Image.new('RGB',(cols*w+12,math.ceil(len(rows)/cols)*h+76),'#e7edf2')
 d=ImageDraw.Draw(page)
 d.text((14,8),'BAYA   /   V8    •    '+('Practice rejections' if name=='contact-sheet' else 'Accepted practice controls')+'    /    Galaxy S23',font=font(22,True),fill='#143647')
 d.text((14,39),'SQLite row  •  target > top reading  •  raw OCR and replayed validity  •  first gate and feedback category',font=font(16),fill='#294854')
 for i,r in enumerate(rows):
  x=10+(i%cols)*w;y=66+i//cols*h
  d.rounded_rectangle((x,y,x+w-8,y+h-7),9,fill='white')
  d.text((x+9,y+6),r['key']+'   '+r['target'].upper()+' > '+r['pred'].upper(),font=font(15,True),fill='#153b49')
  page.paste(Image.open(r['raster']),(x+37,y+25))
  d.text((x+9,y+185),'OCR %.4f   Valid %.4f'%(float(r['raw']),float(r['validity'])),font=font(15),fill='#264559')
  g=r['gate']; msg={'invalid-handwriting':'shape','fusion':'clarity','profile':'clarity','low-confidence':'clarity','additional modifier':'extra','incorrect modifier':'mark','wrong-character':'target','accepted':'pass'}[g]
  d.text((x+9,y+211),g+' / '+msg,font=font(14,True),fill=('#ac3522' if g!='accepted' else '#06755c'))
 page.save(name+'.png')
build(bad,6,'contact-sheet')
build([r for r in data if r['mode']=='practice' and r['gate']=='accepted'],6,'passes')
comp=Image.new('RGB',(160*6,182*5),'white')
d=ImageDraw.Draw(comp)
for i,label in enumerate(['la','ba','be_bi','sa','ng']):
 rr=[r for r in bad if r['target']==label]
 p=next(r for r in data if r['target']==label and r['gate']=='accepted')
 pairs=[('Guide '+label,'rasters/guide-'+label+'.png'),('Bank 00','../../apps/mobile/model-bundles/v8/reference_templates/'+label+'/00.png')]+[(r['key']+' '+r['gate'][:9],r['raster']) for r in rr[:3]]
 pairs+=[(p['key']+' pass',p['raster'])]
 for j,(text,src) in enumerate(pairs):
  comp.paste(Image.open(src),(160*j,182*i+21))
  d.text((160*j+6,182*i+2),text,font=font(14,True),fill='#193747')
comp.save('examples.png')
