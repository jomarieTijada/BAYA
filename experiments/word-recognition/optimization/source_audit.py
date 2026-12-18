"""Audit source pixels and construct a private browser input directory. No labels are rewritten."""
import argparse
import hashlib
import io
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageOps
from skimage.morphology import skeletonize

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from generate import rows, capture_sources, vocabulary

MODEL = Path("apps/mobile/public/models/baya/resnet18-v1")
LABELS = json.loads((MODEL/"labels.json").read_text())["classes"]
ROOT = Path("docs/verification/word-optimization")


def gray(image):
    rgba=image.convert("RGBA")
    return np.asarray(Image.alpha_composite(Image.new("RGBA",image.size,"white"),rgba).convert("L"))


def reference(g):
    yy,xx=np.where(g<225)
    side=max(int(np.ptp(xx))+1,int(np.ptp(yy))+1,10)*1.34
    scale=160/side
    matrix=np.float32([[scale,0,80-scale*(xx.max()+int(xx.min()))/2],[0,scale,80-scale*(yy.max()+int(yy.min()))/2]])
    return cv2.warpAffine(g,matrix,(160,160),flags=cv2.INTER_LINEAR,borderValue=255)


def thickness(g):
    mask=(g<180).astype("uint8")
    center=skeletonize(mask)
    radius=cv2.distanceTransform(mask,cv2.DIST_L2,5)
    return float(2*np.median(radius[center])) if center.any() else 0.


def thin(g):
    # Experiment only: redraw center lines at a common relative width, keeping all components.
    img=reference(g)
    mask=img<180
    if not mask.any(): return img
    line=skeletonize(mask)
    # Retain very faint disconnected marks that fall outside the darker center-line mask.
    loose=(img<225).astype("uint8")
    count,components=cv2.connectedComponents(loose)
    for k in range(1,count):
        component=components==k
        if not np.any(component & line): line |= skeletonize(component)
    ink=cv2.dilate(line.astype("uint8"),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(3,3)))
    return 255-ink*255


def save_thumbnail(sheet, image, x, y):
    small=ImageOps.contain(image.convert("L"),(56,55))
    sheet.paste(small,(x+(60-small.width)//2,y+(56-small.height)//2))


def build(args):
    ROOT.mkdir(exist_ok=True,parents=True)
    args.out.mkdir(exist_ok=True,parents=True)
    original_manifest=rows(args.model_manifest)
    assert all(LABELS[int(r["class_id"])]==r["label"] for r in original_manifest)
    assert json.loads((args.model_manifest.parent/"labels.json").read_text())["classes"]==LABELS
    assert all({r["split"] for r in original_manifest if r["session"]==s} in ({"train"},{"validation"},{"test"}) for s in {r["session"] for r in original_manifest})
    captures=capture_sources(args.archive,original_manifest)
    mixed=rows(args.dataset/"split_manifest.csv")
    source_rows=defaultdict(list)
    private=[]; metadata=[]; panels={}; counts=Counter(); checked=set()
    training_hashes={r["image_sha256"] for r in original_manifest if r["split"]=="train"}
    for r in captures+mixed:
        paired="data" in r
        source=r.get("source","capture")
        label=r["label"]
        data=r["data"] if paired else (args.dataset/r["image_path"]).read_bytes()
        digest=hashlib.sha256(data).hexdigest()
        assert label in LABELS and digest==r["image_sha256"]
        if not paired: assert Path(r["image_path"]).parent.name==label
        im=Image.open(io.BytesIO(data))
        g=gray(im)
        yy,xx=np.where(g<225)
        if not len(xx): raise ValueError("Blank source "+digest)
        x,y,X,Y=int(xx.min()),int(yy.min()),int(xx.max())+1,int(yy.max())+1
        border=np.concatenate((g[0],g[-1],g[:,0],g[:,-1]))
        split=r["split"];idx=LABELS.index(label)
        m=dict(source=source,label=label,split=split,sha=digest,rawLabel=r.get("raw_label",label),
               w=im.width,h=im.height,format=im.format,mode=im.mode,alphaMin=im.convert("RGBA").getchannel("A").getextrema()[0],
               border=float(np.median(border)),grayMean=float(g.mean()),inkFraction=float((g<225).mean()),box=[x,y,X,Y],
               aspect=(X-x)/(Y-y),offsetX=(X+x)/2/im.width-.5,offsetY=(Y+y)/2/im.height-.5,
               padding=1-(X-x)*(Y-y)/g.size,modelInkWidth=thickness(reference(g)),seenTrainingHash=digest in training_hashes)
        metadata.append(m)
        source_rows[source].append(m)
        cell=(source,label,split)
        if cell not in checked:
            checked.add(cell)
            sheet=panels.setdefault((source,split),None)
            if sheet is None:
                sheet=Image.new("RGB",(9*120,7*77),"white");panels[source,split]=sheet
            col=idx%9*120;line=idx//9*77
            save_thumbnail(sheet,Image.fromarray(g),col,line)
            save_thumbnail(sheet,Image.fromarray(reference(g)),col+60,line)
            ImageDraw.Draw(sheet).text((col+3,line+56),f"{idx:02d} {label}",fill="black")
        counts[cell]+=1
        if split!="test" and (split!="train" or counts[cell]>2): continue
        fid=source+"-"+digest[:20]
        (args.out/(fid+".png")).write_bytes(data)
        cases=["P0"]
        if split=="train":
            # Same cases for each configuration. P2/P3/P4 already occur in the production preparation.
            Image.fromarray(thin(g)).save(args.out/(fid+"-P5.png"));cases+=["P5"]
        parity=None
        if counts[cell]==1 and idx in [0,3,4,42] and split=="test":
            inp=reference(g).astype(np.float32)
            val=1-(255-inp)/255
            pp=json.loads((MODEL/"preprocessing.json").read_text())
            tensor=np.stack([(val-np.float32(a))/np.float32(b) for a,b in zip(pp["rgb_mean"],pp["rgb_std"])])
            parity=fid+".f32";tensor.astype("<f4").tofile(args.out/parity)
        private.append(dict(id=fid,source=source,label=label,split=split,cases=cases,parity=parity))
    for (s,split),sheet in panels.items():sheet.save(ROOT/f"classes-{s}-{split}.png")
    (ROOT/"source-rows.json").write_text(json.dumps(metadata,separators=(",",":")))
    (args.out/"characters.json").write_text(json.dumps(private))
    print("Audited",len(metadata),"rows. Browser cases",len(private),"Model classes",len(LABELS))


if __name__=="__main__":
    a=argparse.ArgumentParser()
    for name in ["dataset","archive","model_manifest","out"]:a.add_argument(name,type=Path)
    build(a.parse_args())
