"""Compare the frozen PNG path and two proposed edits without changing the app."""
from pathlib import Path
import csv, sys, io
import numpy as np
from PIL import Image
import cv2
from collections import Counter

sys.path[:0] = ['ml/research/v8/model','tmp/v8-deps']
import reference_runtime as rt
from ai_edge_litert.interpreter import Interpreter
root=Path('apps/mobile/model-bundles/v8')
out=Path('output/phone_debug/recheck')
bundle=rt.load_bundle(root)
net=Interpreter(model_path=str(root/'modelV8.tflite'),num_threads=2)
net.allocate_tensors()


def tighter(image):
    y,x=np.where(image>30)
    k=1.25*max(float(np.ptp(x)+1),float(np.ptp(y)+1),10.)/160
    s=1/k
    affine=(1/s,0,(x.min()+x.max())/2-80/s,0,1/s,(y.min()+y.max())/2-80/s)
    crop=np.asarray(Image.fromarray(image).transform((160,160),Image.Transform.AFFINE,affine,
                       resample=Image.Resampling.BILINEAR,fillcolor=0))
    return rt._raster_pair(crop,bundle[1]['width'])[0]


def grade(c,ink):
    net.set_tensor(0,rt.tensor_for(ink))
    net.invoke()
    h=[net.get_tensor(i)[0] for i in (87,91,94)]
    return rt.assess(bundle,{**c,'ink':ink,'mark':rt.modifier(ink)},h)['outcome']


records=[]
for i,target in enumerate(bundle[0][:59]):
    image=bundle[2][i][0][1]['ink']
    for variant,side in [('small',80),('large',300),('thin',160)]:
        a=cv2.resize(image,(side,side),interpolation=cv2.INTER_AREA)
        if variant=='thin':
            a=rt._raster_pair(a,3.5)[0]
        rgba=np.zeros((360,400,4),np.uint8)
        rgba[20:20+side,40:40+side,3]=a
        buf=io.BytesIO()
        Image.fromarray(rgba).save(buf,format='PNG')
        c=rt.capture(bundle,png=buf.getvalue(),target=target)
        assert c['usable']
        records.append(dict(target=target,variant=variant,frozen=grade(c,c['ink']),
            crop125=grade(c,tighter(rgba[:,:,3])),
            dilation=grade(c,cv2.dilate(c['ink'],cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(3,3))))))
with (out/'raster-probe.csv').open('w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=records[0])
    w.writeheader()
    w.writerows(records)
for col in ['frozen','crop125','dilation']:
    print(col,Counter(r['variant'] for r in records if r[col]=='accepted'),
          'lost',sum(r[col]!='accepted' and r['frozen']=='accepted' for r in records))
