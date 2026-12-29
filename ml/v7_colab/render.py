"""V6 PNG reference, centerline rendering and model-independent width selection."""
import csv
import io
import json
from pathlib import Path
import numpy as np
import cv2
from PIL import Image
from skimage.morphology import skeletonize


def v6_png(row):
    """Match read_ink and normalize_ink from the frozen V6 training notebook."""
    with Image.open(io.BytesIO(row["png"])) as im:
        bg = Image.new("RGBA", im.size, "white")
        bg.alpha_composite(im.convert("RGBA"))
        a = 255 - np.asarray(bg.convert("L"))
    y, x = np.where(a > 30)
    if len(x) < 10:
        raise ValueError("V6 insufficient PNG ink")
    k = 1.34 * max(float(np.ptp(x)+1), float(np.ptp(y)+1), 10.) / 160
    s = 1/k
    inv = (1/s, 0, (x.min()+x.max())/2-80/s, 0, 1/s, (y.min()+y.max())/2-80/s)
    out = np.array(Image.fromarray(a).transform((160,160), Image.Transform.AFFINE, inv,
                                                resample=Image.Resampling.BILINEAR, fillcolor=0))
    if np.count_nonzero(out > 30) < 10:
        raise ValueError("Insufficient normalized ink")
    return out


def _physical(row):
    return [np.asarray(p, float)*[row["w"], row["h"]] for p in row.get("paths") or [] if len(p)]


def _frame(paths, span, offset=(0,0)):
    xy = np.concatenate(paths)
    mid = (xy.min(0)+xy.max(0))/2
    scale = span/max(float(np.ptp(xy,axis=0).max()),1e-7)
    return [(p-mid)*scale + 79.5 + np.asarray(offset) for p in paths]


def _draw(paths, width, aa=3):
    canvas = np.zeros((160*aa,160*aa),np.uint8)
    radius = max(1,int(round((width*aa-1)/2)))
    for p in paths:
        # Suppress sub-ULP canvas reprojection noise at half-pixel ties.
        pts = np.rint(np.round((p+.5)*aa-.5,8)).astype(np.int32)
        if len(pts) == 1 or np.all(pts==pts[0]):
            cv2.circle(canvas, tuple(pts[0]), radius, 255, -1)
        else:
            cv2.polylines(canvas, [pts], False, 255, 2*radius)
    return cv2.resize(canvas,(160,160),interpolation=cv2.INTER_AREA)


def _ink_counts(im):
    _, tree = cv2.findContours((im>100).astype(np.uint8),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
    if tree is None:
        return (0,0)
    holes = int((tree[0,:,3]>=0).sum())
    return len(tree[0])-holes, holes


def _ink_graph(im):
    mask = (im>100).astype(np.uint8)
    center = skeletonize(mask).astype(np.uint8)
    deg = cv2.filter2D(center,-1,np.ones((3,3),np.uint8))-center
    forks = cv2.connectedComponents(((deg>=3)&(center>0)).astype(np.uint8))[0]-1
    return center, (*_ink_counts(im), int(((deg==1)&(center>0)).sum()), forks)


def _raster_width(im):
    mask = (im>100).astype(np.uint8)
    dist = cv2.distanceTransform(mask,cv2.DIST_L2,5)
    values = dist[skeletonize(mask)]
    return float(max(1,2*np.median(values)-1)) if values.size else 0.


def _raster_pair(im, width):
    center, before = _ink_graph(im)
    if not center.any():
        return im, False
    dist = cv2.distanceTransform(1-center, cv2.DIST_L2, 5)
    result = np.rint(255*np.clip(.5+width/2-dist,0,1)).astype(np.uint8)
    if _ink_graph(result)[1] != before:
        return im, False
    return result, True


def _canonical(paths, cfg):
    # A narrower witness catches separated components/loops lost to the target pen.
    pts = _frame(paths,cfg["span"])
    ink = _draw(pts,cfg["width"])
    if cfg["width"]>cfg["guard_width"]:
        witness = _draw(pts,min(cfg["width"],cfg["guard_width"]))
        if _ink_counts(witness)!=_ink_counts(ink):
            return witness
    return ink


def render(row,cfg):
    paths = _physical(row)
    if paths:
        return _canonical(paths,cfg)
    return _raster_pair(v6_png(row),cfg["width"])[0]


def _thumbnail(im):
    a = cv2.resize(im,(24,24),interpolation=cv2.INTER_AREA).astype(np.float32).ravel()
    return a/max(float(np.linalg.norm(a)),1.)


def _capture_stats(row, im):
    paths = _physical(row)
    if paths:
        p = np.concatenate(paths)
        dx,dy = np.ptp(p,axis=0)
        size = max(dx,dy,1.)
        mid = (p.max(0)+p.min(0))/2
        shift = np.abs(mid/[row["w"],row["h"]]-.5)
        width = 112*row["pen"]/size if row.get("pen") else _raster_width(im)
        steps = np.linalg.norm(np.concatenate([np.diff(line,axis=0) for line in paths]),axis=1)
        spacing = np.median(steps)*112/size if len(steps) else 0.
        return width, size/max(row["w"],row["h"]), max(shift), (dx+1)/(dy+1), spacing
    return _raster_width(im), np.nan,np.nan,np.nan,np.nan


def _training_ranges(measured):
    keys = ["pen_px_at_span112","size_fraction","offset_fraction","aspect","point_gap_at_span112"]
    fallback = [[4,7,10],[.4,.55,.7],[0,.05,.1],[.7,1,1.3],[1,2,3]]
    stats = {}
    for key, col, prior in zip(keys,np.asarray(measured).T,fallback):
        finite = col[np.isfinite(col)]
        stats[key] = np.percentile(finite,[10,50,90]).tolist() if len(finite) else prior
    pen,size,off,aspect,gaps = stats.values()
    spread = float(np.clip((aspect[2]-aspect[0])/max(aspect[1],.1)*.10,.025,.10))
    a = dict(widths=[float(np.clip(pen[0],3,5.5)), float(np.clip(pen[1],5.75,8)),
                     float(np.clip(pen[2],8.5,11))],
             sizes=[float(np.clip(size[0]/max(.01,size[1]),.80,.94)),1.,
                    float(np.clip(size[2]/max(.01,size[1]),1.06,1.14))],
             translation_px=float(np.clip(off[2]*80,2,7)), rotation_deg=60*spread,
             shear=.65*spread, aspect=spread, tremor_px=float(np.clip(gaps[1]*.12,.15,.55)),
             curvature_px=14*spread, density_step=float(np.clip(gaps[2],1.5,5)),
             retrace_p=.15, lift_p=.20, supersampling=[2,3,4], original_p=.15)
    return stats,a


def _centroid_fit(ims,labels,n):
    f = np.stack([_thumbnail(im) for im in ims])
    unique = np.unique(labels[:n])
    centers = np.stack([f[:n][labels[:n]==y].mean(0) for y in unique])
    centers /= np.maximum(np.linalg.norm(centers,axis=1,keepdims=True),1e-6)
    preds = unique[(f[n:]@centers.T).argmax(1)]
    return (float(np.mean(preds==labels[n:])) if len(preds) else None), unique, centers


def _render_fixtures(folder,cfg):
    # Entirely synthetic vectors and RGBA input, suitable for distribution.
    from PIL import ImageDraw
    folder.mkdir(exist_ok=True)
    fixtures=dict(
        tap=dict(w=360,h=210,paths=[[[.11,.72],[.55,.38],[.9,.63]],[[.45,.09]]]),
        cross=dict(w=260,h=520,paths=[[[.17,.27],[.75,.53],[.83,.34]],
                                     [[.32,.7],[.68,.7]],[[.5,.64],[.5,.76]]]),
        raster=dict(w=200,h=150,paths=[]))
    raw=Image.new("RGBA",(200,150))
    draw=ImageDraw.Draw(raw)
    draw.line([(41,100),(100,50),(160,104)],fill="black",width=9)
    draw.ellipse((96,18,104,26),fill="black")
    raw.save(folder/"raster_input.png")
    for key,row in fixtures.items():
        if not row["paths"]:
            row=dict(row,png=(folder/"raster_input.png").read_bytes())
        Image.fromarray(render(row,cfg)).save(folder/f"{key}_output.png")
    (folder/"inputs.json").write_text(json.dumps(fixtures,indent=2),encoding="utf-8")


def choose_render(rows,report_dir):
    """Fit pen distributions on training captures before an identical paired validation probe."""
    global _edit_gallery
    report_dir = Path(report_dir)
    report_dir.mkdir(exist_ok=True,parents=True)
    active = [r for s in ("train","validation") for r in rows if r["split"]==s
              and 0<=r["y"]<59 and r["kind"] in ("provisional","reviewed_valid")]
    n = sum(r["split"]=="train" for r in active)
    if not n:
        raise ValueError("No eligible handwriting in training")
    old = [v6_png(r) for r in active]
    stats,a = _training_ranges([_capture_stats(r,im) for r,im in zip(active[:n],old[:n])])
    cfg = dict(span=112.,guard_width=a["widths"][0],size=160,
               train_percentiles_10_50_90=stats,augmentation=a,
               vector="Multiply x,y by physical w,h. Subtract all-point bbox midpoint. Scale longest span to 112. Add (79.5,79.5).",
               draw="OpenCV LINE_8 open polylines thickness 2*radius, disks on taps. 3x, round to 8 decimals then nearest-even integer of (p+.5)*3-.5, radius max(1,round((width*3-1)/2)), area downsample.",
               guard="Use thin witness if component or hole counts change at ink>100 (RETR_CCOMP).",
               benchmark="Thin min(widths[0],0.7*width), thick max(widths[2],1.2*width). Mark changes in component or hole counts ambiguous.",
               edit_screen="Withhold identity-sensitive changes and edits lacking a 0.025 original-class cosine lead over all other training centroids. Synthetic evidence is provisional.",
               raster="White alpha composite, Pillow 255-L. bbox ink>30 >=10 pixels. side=1.34*max(w,h,10). PIL affine center at 80, bilinear. Skeleton EDT ramp clip(.5+width/2-distance,0,1), retain V6 if components, holes, endpoints or junctions change.",
               polarity="uint8 ink=255, background=0")
    labels = np.array([r["y"] for r in active])
    paired = []
    choices = []
    old_counts = [_ink_counts(im) for im in old]
    for name,width in [("V6_PNG",None),("thin",a["widths"][0]),("median",a["widths"][1])]:
        ims = old if width is None else [render(r,dict(cfg,width=width)) for r in active]
        acc,ids,centers = _centroid_fit(ims,labels,n)
        changes = np.array([_ink_counts(im)!=c for im,c in zip(ims,old_counts)])
        for s,sl in [("train",slice(0,n)),("validation",slice(n,None))]:
            if not ims[sl]:
                continue
            paired.append(dict(method=name,split=s,n=len(ims[sl]),pen_px=width,
                validation_centroid_accuracy=acc if s=="validation" else None,
                changed_components_or_holes_vs_png=int(changes[sl].sum()),
                mean_absolute_pixel_delta=float(np.mean([cv2.absdiff(i,j).mean() for i,j in zip(ims[sl],old[sl])]))))
        if width:
            choices.append(((acc or 0,-float(changes[:n].mean()),width),name,width,ids,centers))
    _,name,width,ids,centers = max(choices,key=lambda item:item[0])
    _edit_gallery = ids,centers
    cfg.update(width=width,selection=name,
        criterion="Among normalized widths, maximize validation accuracy of cosine nearest train centroid on 24px area thumbnails. Break ties by training topology agreement with V6 then larger width. V6 is a fixed comparator.",
        paired=paired)
    with (report_dir/"paired_preprocessing.csv").open("w",newline="",encoding="utf-8") as out:
        writer = csv.DictWriter(out,fieldnames=list(paired[0]))
        writer.writeheader()
        writer.writerows(paired)
    probe = []
    for s,sl in [("train",slice(0,n)),("validation",slice(n,None))]:
        sample = old[sl][:256]
        if sample:
            accepted = sum(_raster_pair(im,width)[1] for im in sample)
            probe.append(dict(split=s,n=len(sample),retained_original=len(sample)-accepted,
                rerendered=accepted,median_effective_width_px=float(np.median([_raster_width(im) for im in sample]))))
    cfg["raster_probe"] = probe
    _render_fixtures(report_dir/"preprocessing_fixtures",cfg)
    (report_dir/"preprocessing_study.json").write_text(json.dumps(cfg,indent=2),encoding="utf-8")
    return cfg
