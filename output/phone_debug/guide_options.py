exec(open('replay.py').read().split("with open('replay")[0])
from collections import Counter
import io
out=[]
for i,label in enumerate(labels[:59]):
 for j,(_,ref) in enumerate(bank[i]):
  ink=ref['ink']
  rgba=np.zeros((160,160,4),np.uint8)
  rgba[:,:,3]=ink
  buf=io.BytesIO(); Image.fromarray(rgba).save(buf,format='PNG')
  sk=rt.skeletonize(ink>80)
  paths=[(l/160).tolist() for l in rt._trace_skeleton(sk)[0]]
  for y,x in zip(*np.where(sk & (cv2.filter2D(sk.astype(np.uint8),-1,np.ones((3,3)))==1))):paths.append([[x/160,y/160]])
  row=dict(target=label,reference=j)
  for mode,c in [('png',rt.capture(B,png=buf.getvalue(),target=label)),('skeleton',rt.capture(B,paths=paths,w=160,h=160,target=label))]:
   if not c['usable']:row[mode]='unusable';continue
   net.set_tensor(0,rt.tensor_for(c['ink']));net.invoke()
   result=rt.assess(B,c,[net.get_tensor(t)[0] for t in [87,91,94]])
   row[mode]=result['outcome']
  out.append(row)
with open('recheck/guide_options.csv','w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=list(out[0]));w.writeheader();w.writerows(out)
print(Counter(r['target'] for r in out if r['png']==r['skeleton']=='accepted'))
