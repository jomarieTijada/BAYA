"""Shared perturbations in normalized centerline pixels. All randomness is caller-owned."""
import numpy as np
import cv2


def _edit_resample(p, step):
    arc = np.r_[0,np.linalg.norm(np.diff(p,axis=0),axis=1).cumsum()]
    if arc[-1]<step:
        return p.copy()
    grid = np.linspace(0,arc[-1],1+int(np.ceil(arc[-1]/step)))
    return np.column_stack([np.interp(grid,arc,v) for v in p.T])


def _lift(paths):
    # Split at an existing point. Two round end caps meet at the same location.
    i = max(range(len(paths)),key=lambda j:len(paths[j]))
    p = paths[i]
    if len(p)<3:
        return paths
    k = len(p)//2
    return paths[:i]+[p[:k+1],p[k:]]+paths[i+1:]


def _warp_lines(paths,rng,a,aspect=0.,angle=0.,shear=0.,bend=False,jitter=False):
    t=np.deg2rad(angle)
    c,s=np.cos(t),np.sin(t)
    mat=np.array([[c,-s],[s,c]])@np.array([[1+aspect,shear],[0,1/(1+aspect)]])
    # One smooth displacement field shared by all strokes keeps crossings aligned.
    phase=rng.uniform(-np.pi,np.pi,2)
    result=[]
    for p in paths:
        q=(p-79.5)@mat.T
        if bend:
            q += a["curvature_px"]*np.sin(q[:,::-1]/32+phase)
        if jitter:
            q += a["tremor_px"]*np.sin(q[:,::-1]/4+phase)
        result.append(q+79.5)
    return result


def _edit_safe(ink,counts):
    return (not ink[[0,-1]].any() and not ink[:,[0,-1]].any()
            and _ink_counts(ink)==counts)


def augment(row,cfg,rng):
    """Use conservative views for training. Keep the source on a failed geometry check."""
    a=cfg["augmentation"]
    original=render(row,cfg)
    paths=_physical(row)
    if (row["split"]!="train" or not paths or rng.random()<a["original_p"]
            or row["kind"] not in ("provisional","reviewed_valid")):
        return original
    pts=_frame(paths,cfg["span"])
    counts=_ink_counts(original)
    for _ in range(3):
        varied=pts
        if rng.random()<.45:
            step=rng.uniform(.5,1.2)*a["density_step"]
            varied=[_edit_resample(p,step) for p in pts]
        varied=_warp_lines(varied,rng,a,*(rng.uniform(-1,1)*a[k] for k in
                          ("aspect","rotation_deg","shear")),bend=rng.random()<.6,jitter=rng.random()<.6)
        if rng.random()<a["lift_p"]:
            varied=_lift(varied)
        if rng.random()<a["retrace_p"]:
            p=max(varied,key=len)
            if len(p)>5:
                varied.append(p[:max(3,len(p)//5)][::-1]+rng.uniform(-.5,.5,2))
        scale=rng.choice(a["sizes"])
        offset=rng.uniform(-1,1,2)*a["translation_px"]
        paths_out=_frame(varied,cfg["span"]*scale,offset)
        im=_draw(paths_out,rng.choice(a["widths"]),int(rng.choice(a["supersampling"])))
        if _edit_safe(im,counts):
            return im
    return original


def _edit_valid_views(row,pts,cfg,rng):
    a=cfg["augmentation"]
    width=cfg["width"]
    span=cfg["span"]
    yield "thin",_draw(pts,min(a["widths"][0],.7*width))
    yield "thick",_draw(pts,max(a["widths"][2],1.2*width))
    for key,ratio in [("small",0),("large",2)]:
        yield key,_draw(_frame(pts,span*a["sizes"][ratio]),width)
    yield "off_center",_draw(_frame(pts,span,[a["translation_px"],-a["translation_px"]]),width)
    for key,w,h in [("portrait",256,512),("landscape",512,256)]:
        new=[((p-79.5+[w/2,h/2])/[w,h]).tolist() for p in pts]
        yield key,render(dict(row,w=w,h=h,paths=new),cfg)
    for key,aa in [("low_density",1),("high_density",5)]:
        yield key,_draw(pts,width,aa)
    for key,kwargs in [("proportions",dict(aspect=a["aspect"])),
                       ("rotation",dict(angle=a["rotation_deg"])),
                       ("irregular_curves",dict(bend=True,jitter=True))]:
        yield key,_draw(_frame(_warp_lines(pts,rng,a,**kwargs),span),width)
    for key,lines in [("pen_lift",_lift(pts)),("stroke_order",pts[::-1]),
                      ("reversed_direction",[p[::-1] for p in pts])]:
        yield key,_canonical(lines,cfg)


def _edit_modifier(paths,mod):
    """Select compact, vertically isolated peripheral stroke(s) only."""
    if mod not in ("above","below","virama") or len(paths)<2:
        return []
    sign=-1 if mod=="above" else 1
    order=sorted(range(len(paths)),key=lambda i:-sign*paths[i][:,1].mean())
    for n in ([2,1] if mod=="virama" else [1]):
        if n>=len(paths):
            continue
        mark=np.concatenate([paths[i] for i in order[:n]])
        rest=np.concatenate([paths[i] for i in order[n:]])
        if (np.ptp(mark,axis=0).max()<40 and (sign*mark[:,1]).min()>(sign*rest[:,1]).max()+1
                and np.ptp(rest,axis=0).max()>42):
            return order[:n]
    return []


def _edit_proposals(row,pts,cfg,rng):
    """Keep direction, cap style, width and renderer shared with natural examples."""
    label=LABELS[row["y"]] if "LABELS" in globals() else row["target"]
    mod=MAP[label][1]
    marks=_edit_modifier(pts,mod)
    base=[p for i,p in enumerate(pts) if i not in marks]
    xy=np.concatenate(base)
    scale=cfg["span"]
    if marks:
        mark=[pts[i] for i in marks]
        if mod=="virama":
            yield "missing_pangkaltas",base
            yield "malformed_pangkaltas",base+([mark[0]] if len(mark)>1 else [mark[0][:max(1,len(mark[0])//2)]])
        else:
            yield "missing_kudlit",base
            yield "misplaced_kudlit",base+[mark[0]+[rng.choice([-1,1])*.46*scale,0]]
            yield "duplicate_kudlit",pts+[mark[0]+[rng.choice([-1,1])*.22*scale,0]]
    if mod in ("none","not_applicable"):
        yield "additional_modifier",pts+[np.array([[xy[:,0].mean(),xy[:,1].min()-scale*.18]])]
    lengths=[np.linalg.norm(np.diff(p,axis=0),axis=1).sum() for p in base]
    i=int(np.argmax(lengths))
    if lengths[i]<scale*.3:
        return
    p=_edit_resample(base[i],1.)
    rest=base[:i]+base[i+1:]+[pts[j] for j in marks]
    if len(base)>1 and any(v>scale*.19 for j,v in enumerate(lengths) if j!=i):
        yield "missing_essential_stroke",rest
    n=len(p)
    k=int(rng.uniform(.32,.68)*n)
    gap=int(scale*rng.uniform(.065,.13))
    lo,hi=max(2,k-gap),min(n-2,k+gap)
    yield "major_stroke_break",rest+[p[:lo],p[hi:]]
    yield "incomplete_handwriting",rest+[p[:k]]
    if len(base)==1:
        yield "missing_essential_stroke",rest+[p[n//3:]]
    direction=p[k+4]-p[k-4]
    normal=np.array([-direction[1],direction[0]])/max(np.linalg.norm(direction),1.)
    r=scale*rng.uniform(.12,.24)
    yield "extra_crossing",pts+[p[k]+np.outer([-r,r],normal)]
    yield "extra_straight_line",pts+[np.array([p[k],p[k]+normal*2*r])]
    t=np.linspace(0,np.pi,36)
    yield "extra_curved_line",pts+[p[k]+r*np.column_stack([np.sin(t),1-np.cos(t)])]
    t=np.linspace(0,2*np.pi,54)
    yield "additional_loop",pts+[p[k]+r*.72*np.column_stack([np.sin(t),1-np.cos(t)])]
    j,m=n//6,5*n//6
    chord=np.linspace(p[j],p[m],m-j+1)
    part=p[j:m+1]
    if np.linalg.norm(part-chord,axis=1).max()>scale*.08:
        yield "excessive_curve_flattening",rest+[np.vstack([p[:j],chord,p[m+1:]])]
        yield "distorted_major_curve",rest+[np.vstack([p[:j],2*chord-part,p[m+1:]])]
    if len(base)>1:
        other=max(base[:i]+base[i+1:],key=lambda v:np.ptp(v,axis=0).max())
        yield "incorrect_connection",pts+[np.array([p[0],other[-1]])]
        yield "unwanted_bridge",pts+[np.array([p[k],other[len(other)//2]])]
    else:
        yield "incorrect_connection",pts+[p[[0,-1]]]
        yield "unwanted_bridge",pts+[p[[j,m]]]
    # Probe actual intersections and loops on the source. Only emit verified removals.
    mask=_draw(pts,cfg["width"])
    center,graph=_ink_graph(mask)
    if graph[-1]:
        deg=cv2.filter2D(center,-1,np.ones((3,3),np.uint8))-center
        forks=np.argwhere((center>0)&(deg>=3))[:,::-1]
        dist=np.linalg.norm(p[:,None]-forks,axis=2).min(1)
        idx=int(np.argmin(dist))
        if dist[idx]<cfg["width"]:
            cut=[line for line in (p[:max(0,idx-gap)],p[idx+gap:]) if len(line)>1]
            if cut:
                yield "missing_intersection",rest+cut
    if graph[1]:
        contours,tree=cv2.findContours((mask>100).astype("uint8"),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
        holes=[c for c,rel in zip(contours,tree[0]) if rel[3]>=0]
        h=max(holes,key=cv2.contourArea)[:,0,:]
        idx=int(np.linalg.norm(p-h[len(h)//2],axis=1).argmin())
        cut=[line for line in (p[:max(0,idx-gap)],p[idx+gap:]) if len(line)>1]
        if cut:
            yield "missing_loop",rest+cut


def _edit_assess(key,lines,original,cfg,y):
    im=_canonical(lines,cfg)
    if cv2.absdiff(im,original).sum()<255*15:
        return None
    before,after=_ink_counts(original),_ink_counts(im)
    if key=="additional_loop" and after[1]<=before[1]:
        return None
    if key=="missing_loop" and after[1]>=before[1]:
        return None
    if key=="unwanted_bridge" and after[0]>=before[0] and after[1]<=before[1]:
        return None
    if key in ("extra_crossing","missing_intersection"):
        diff=_ink_graph(im)[1][-1]-_ink_graph(original)[1][-1]
        if (diff if key=="extra_crossing" else -diff)<=0:
            return None
    # The training centroid screen is a veto only. Adding/removing a modifier
    # can spell a different valid class, even if the centroid misses it.
    ambiguous=key in ("missing_kudlit","missing_pangkaltas","additional_modifier",
                      "malformed_pangkaltas","misplaced_kudlit","missing_essential_stroke")
    if not ambiguous:
        ids,centers=_edit_gallery
        scores=centers@_thumbnail(im)
        ambiguous=(y not in ids or np.any(scores[ids!=y]>=scores[ids==y].max()-.025))
    return key,im,"ambiguous" if ambiguous else "structural"


def negative(row,cfg,rng):
    original=render(row,cfg)
    paths=_physical(row)
    if row["split"]!="train" or not paths or row["kind"] not in ("provisional","reviewed_valid"):
        return original,"ineligible",False
    proposals=list(_edit_proposals(row,_frame(paths,cfg["span"]),cfg,rng))
    rng.shuffle(proposals)
    for key,lines in proposals:
        result=_edit_assess(key,lines,original,cfg,row["y"])
        if result and result[2]=="structural":
            return result[1],key,True
    return original,"abstained",False


_NOISE_TYPES=("random_lines","scribbles","zigzags","unrelated_symbols")


def _edit_noise(cfg,rng,key):
    a=cfg["augmentation"]
    if key=="random_lines":
        paths=list(rng.uniform(0,1,(rng.integers(7,13),2,2)))
    elif key=="scribbles":
        from scipy.ndimage import gaussian_filter1d
        paths=[gaussian_filter1d(rng.normal(size=(128,2)),2,axis=0)]
    elif key=="zigzags":
        t=np.arange(rng.integers(9,17))
        paths=[np.column_stack([t/t.max(),t%2])+rng.normal(0,.055,(len(t),2))]
    else:
        # Hand-drawn hash/grid, with irregular spacing and slant.
        paths=[np.array([[x,0],[x-.14,1.]]) for x in (.40,.68,.92)]
        paths+=[np.array([[0,y],[1.,y+.08]]) for y in (.22,.58,.83)]
        paths=[p+rng.normal(0,.04,(2,2)) for p in paths]
    pts=_frame(paths,cfg["span"]*rng.choice(a["sizes"]),rng.uniform(-1,1,2)*a["translation_px"])
    return _draw(pts,rng.choice(a["widths"]),int(rng.choice(a["supersampling"])))


def unrelated(cfg,rng):
    return _edit_noise(cfg,rng,rng.choice(_NOISE_TYPES))


def variants(row,cfg,rng):
    """Paired diagnostics only. The caller preserves the source ID and partition."""
    paths=_physical(row)
    if paths:
        original=render(row,cfg)
        pts=_frame(paths,cfg["span"])
        counts=_ink_counts(original)
        for key,im in _edit_valid_views(row,pts,cfg,rng):
            yield key,im,"variation" if _edit_safe(im,counts) else "ambiguous"
        for key,lines in _edit_proposals(row,pts,cfg,rng):
            result=_edit_assess(key,lines,original,cfg,row["y"])
            if result:
                yield result
    for key in _NOISE_TYPES:
        yield key,_edit_noise(cfg,rng,key),"unrelated"
