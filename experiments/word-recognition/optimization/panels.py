"""Render diagnostic panels from actual segmentation and measure detached-mark ownership."""
import argparse
import json
import subprocess
import tempfile
from collections import defaultdict
from pathlib import Path

import cv2
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import Rectangle
from PIL import Image
from source_audit import gray, reference, ROOT

parser=argparse.ArgumentParser()
parser.add_argument('images',type=Path)
args=parser.parse_args()
rows=[json.loads(s) for s in (ROOT/'integrated/word-results.jsonl').read_text(encoding='utf8').splitlines()]
stats=defaultdict(lambda:[0,0])
for row in rows:
    if row['partition']!='regression':continue
    im=np.array(Image.open(args.images/row['image']).convert('RGBA'))
    mask=((255-(im[:,:,:3]@[.299,.587,.114]))*im[:,:,3]/255>30).astype('uint8')
    _,ids,comp,centers=cv2.connectedComponentsWithStatsWithAlgorithm(mask,8,cv2.CV_32S,cv2.CCL_WU)
    for label,(x,y,r,t) in zip(row['written'],row['boxes']):
        if '_' not in label and len(label)>2:continue
        if label in ('a','e_i','o_u','da_ra') or label.endswith('a'):continue
        # Only components entirely within one annotated character can receive an owner.
        contained=[i for i,(a,b,w,h,area) in enumerate(comp) if i and x<=a and y<=b and a+w<=r and b+h<=t
                   and sum(X<=a and Y<=b and a+w<=R and b+h<=T for X,Y,R,T in row['boxes'])==1]
        if len(contained)<2:continue
        body=max(contained,key=lambda i:comp[i,-1])
        a,b,w,h,_=comp[body]
        for i in contained:
            A,B,W,H,area=comp[i]
            if i==body or area>=comp[body,-1]*.55 or not (B+H<=b or B>=b+h):continue
            stats[row['source']][1]+=1
            stats[row['source']][0]+=any(i in s['members'] and body in s['members'] for s in row['segments'])
(ROOT/'modifier-ownership-proxy.json').write_text(json.dumps(stats,indent=2))

for source,folder in [('capture','baya-word-paired-596'),('mixed','baya-synthetic-596')]:
    old={r['image']:r for r in json.loads((ROOT/('baseline-'+folder)/'benchmark.json').read_text(encoding='utf8'))['results'] if r['split']=='test' and r['mode']=='projection'}
    choices=[r for r in rows if r['source']==source and r['partition']=='regression']
    row=next(r for r in choices if (old[r['image'][len(source)+1:]]['status']=='technical-error' if source=='mixed' else r['assessment']=='correct' and r['tokens']!=old[r['image'][len(source)+1:]]['tokens']))
    for row in [row]+([next(r for r in rows if r['partition']=='control' and r['assessment']=='correct')] if source=='capture' else []):
        name=row['image'];path=args.images/name
        before=old.get(name[len(source)+1:])
        with tempfile.TemporaryDirectory() as tmp:
            dest=Path(tmp)
            subprocess.run(['node',str(Path(__file__).with_name('geometry.cjs')),'--panel',str(path),tmp],check=True)
            data=json.loads((dest/'segments.json').read_text())
            assert [g['members'] for g in data['groups']]==[s['members'] for s in row['segments']]
            encoded=np.array(Image.open(dest/'ids.png')).astype(int)
            ids=256*encoded[:,:,0]+encoded[:,:,1]
            fig,ax=plt.subplots(3,max(4,len(data['groups'])+1),figsize=(13,8.4),layout='constrained')
            for a in ax.flat:a.axis('off')
            def show(a,img,title):
                a.imshow(img,cmap='gray',interpolation='nearest');a.set_title(title,fontsize=10)
            show(ax[0,0],Image.open(path),'Original')
            show(ax[0,1],ids==0,'Ink mask')
            ax[0,2].imshow(np.ma.masked_equal(ids,0),cmap='tab20',interpolation='nearest');ax[0,2].set_title('Connected components')
            show(ax[0,3],Image.open(path),'Projection baseline')
            if before:
                for b in before['boxes']:
                    ax[0,3].add_patch(Rectangle((b['left'],b['top']),b['right']-b['left']+1,b['bottom']-b['top']+1,fill=False,color='red'))
            else:ax[0,3].set_title('Control without historical baseline')
            show(ax[1,0],Image.open(path),'Refined groups and attachments')
            for i,g in enumerate(data['groups']):
                b=g['box'];a=ax[1,0];body=g['body'];color=plt.cm.tab10(i)
                a.add_patch(Rectangle((b['left'],b['top']),b['right']-b['left']+1,b['bottom']-b['top']+1,fill=False,color=color))
                for cid in g['members']:
                    c=data['components'][cid-1];a.plot([body['cx'],c['cx']],[body['cy'],c['cy']],'.-',color=color)
                crop=gray(Image.open(dest/f'crop-{i}.png'))
                show(ax[2,i],crop,'Crop '+str(i+1))
                if row['segments'][i]['predictionIndex'] is None:continue
                if i+1<ax.shape[1]:show(ax[1,i+1],reference(crop),'Model input '+str(i+1))
            pred='  '.join(p['primary']['label']+' '+format(p['primary']['probability'],'.2f') for p in row['raw'])
            fig.suptitle(name+'   |   '+row['assessment']+'   |   '+format(row['processingTimeMs'],'.0f')+' ms\nWritten: '+' '.join(row['written'])+'   Prompt: '+' '.join(row['prompt'])+'\nRaw: '+pred+'   Candidates: '+(', '.join(row['candidates']) or 'none')+'\nPrevious projection: '+(' '.join(before['tokens'])+' ('+before['status']+')' if before else 'unavailable'),fontsize=12)
            fig.savefig(ROOT/('panel-'+path.stem+'.png'),dpi=125);plt.close(fig)
print(dict(stats))
