exec(open('replay.py').read().split("with open('replay")[0])
from collections import Counter
out=[]
for label in labels[:59]:
 png=(root/f'apps/mobile/assets/illustrations/baybayin/gavino/{label}.png').read_bytes()
 im=Image.open(__import__('io').BytesIO(png)).convert('RGBA')
 mask=np.asarray(im)[:,:,3]
 sk=rt.skeletonize(cv2.resize(mask,(160,160),interpolation=cv2.INTER_AREA)>80)
 paths=rt._trace_skeleton(sk)[0]
 lines=[(l/160).tolist() for l in paths]
 for y,x in zip(*np.where(sk & (cv2.filter2D(sk.astype(np.uint8),-1,np.ones((3,3)))==1))):lines.append([[x/160,y/160]])
 for mode,c in [('png',rt.capture(B,png=png,target=label)),('skeleton',rt.capture(B,paths=lines,w=im.width,h=im.height,target=label))]:
  assert c['usable'],label
  net.set_tensor(0,rt.tensor_for(c['ink']));net.invoke()
  result=rt.assess(B,c,[net.get_tensor(t)[0] for t in [87,91,94]])
  out.append(dict(target=label,mode=mode,**{k:v for k,v in result.items() if k!='evidence'}))
  if mode=='skeleton':Image.fromarray(255-c['ink']).save('rasters/guide-'+label+'.png')
print(Counter((d['mode'],d['outcome']) for d in out))
with open('guides.csv','w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(out[0]));w.writeheader();w.writerows(out)
with open('widths.json','w') as f:
 widths={}
 for r in rs:
  lines=[[[p['x'],p['y']] for p in l] for l in json.loads(r['stroke_json'])]
  pts=rt._frame([np.array(l)*[379,200] for l in lines],112)
  widths[r['rid']]=cfg['guard_width'] if rt._ink_counts(rt._draw(pts,cfg['width']))!=rt._ink_counts(rt._draw(pts,cfg['guard_width'])) else cfg['width']
 json.dump(widths,f)
