# External geometry, separate from neural inference.
import csv
import io
import json
from pathlib import Path
import cv2
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d
from skimage.morphology import skeletonize

_GEOM_FLOORS = dict(components=.6, holes=.6, endpoints=1., junctions=.8,
                    mark_dx=.12, mark_dy=.12, mark_area=.06, mark_span=.1,
                    spacing=.12, aspect=.2)


def _trace_skeleton(skeleton):
    # Drop corner shortcuts that would turn a 90-degree bend into a triangle.
    pixels = set(np.flatnonzero(skeleton).tolist())
    graph = {}
    for i in sorted(pixels):
        y, x = divmod(i, 160)
        graph[i] = [i + 160*v + u for u,v in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,-1),(1,-1),(-1,1))
                    if 0 <= x+u < 160 and i+160*v+u in pixels and
                    (not u*v or (i+u not in pixels and i+160*v not in pixels))]
    seen, paths = set(), []
    for start in sorted(graph, key=lambda i: len(graph[i]) == 2):
        for j in graph[start]:
            if (start,j) in seen:
                continue
            chain = [start]
            while (chain[-1],j) not in seen:
                i = chain[-1]
                seen.update(((i,j),(j,i)))
                chain.append(j)
                if len(graph[j]) != 2 or j == start:
                    break
                a,b = graph[j]
                j = b if i == a else a
            paths.append(np.column_stack((np.mod(chain,160),np.floor_divide(chain,160))))
    ends = [(i%160,i//160) for i in graph if len(graph[i]) == 1]
    branch = np.zeros_like(skeleton,np.uint8)
    branch.ravel()[[i for i in graph if len(graph[i]) >= 3]] = 1
    forks = cv2.connectedComponentsWithStats(branch)[3][1:]
    return paths, np.asarray(ends).reshape(-1,2), forks


def _curve_features(paths, scale):
    hist = np.zeros(8)
    angles, coarse, segments = [], [], []
    arc = chord = longest = 0.
    bends = inflections = 0
    for path in paths:
        s = np.r_[0,np.cumsum(np.linalg.norm(np.diff(path,axis=0),axis=1))]
        if s[-1] < max(4,.04*scale):
            continue
        t = np.linspace(0,s[-1],max(5,1+round(80*s[-1]/scale)))
        points = np.column_stack([np.interp(t,s,c) for c in path.T])
        closed = np.array_equal(path[0],path[-1])
        if closed:
            points = points[:-1]
        # Fixed graph traversal gives a canonical direction independent of pen order.
        def turns(sigma):
            xy = gaussian_filter1d(points,sigma,axis=0,mode='wrap' if closed else 'nearest')
            d = np.roll(xy,-1,axis=0)-xy if closed else np.diff(xy,axis=0)
            theta = np.arctan2(d[:,1],d[:,0])
            delta = np.roll(theta,-1)-theta if closed else np.diff(theta)
            return xy,theta,(delta+np.pi)%(2*np.pi)-np.pi
        xy,theta,delta = turns(3.)
        slow = turns(5.)[2]
        hist += np.bincount(np.floor((theta/np.pi*8+.5)%8).astype(int),minlength=8)
        angles.extend(delta)
        coarse.extend(np.abs(slow))
        signs = np.sign(slow[np.abs(slow)>.022])
        inflections += int(np.count_nonzero(np.diff(signs)))
        strong = np.abs(delta)>.09
        bends += int(np.count_nonzero(np.diff(np.r_[False,strong].astype(int))==1))
        curved = np.abs(delta)>.021
        nodes = xy[1:-1] if not closed else np.roll(xy,-1,axis=0)
        segments.append((nodes,curved))
        arc += s[-1]
        longest = max(longest,s[-1])
        chord += np.linalg.norm(path[-1]-path[0])
    a = np.asarray(angles or [0.])
    mag = np.abs(a)
    features = dict(relative_arc=arc/scale, longest_arc=longest/scale,
                    chord_arc=chord/max(1,arc), straight_fraction=np.mean(mag<=.021),
                    curve_fraction=np.mean(mag>.021), mean_turn=np.mean(mag),
                    p90_turn=np.quantile(mag,.9), coarse_turn=np.mean(coarse or [0.]),
                    canonical_positive=np.mean(a>.021), canonical_negative=np.mean(a<-.021),
                    major_bends=bends, inflections=inflections)
    features.update({f'orientation_{i}':p for i,p in enumerate(hist/max(1,hist.sum()))})
    return features,segments


def prepare_shape(ink):
    ink = np.asarray(ink)
    if ink.dtype != np.uint8 or ink.shape != (160,160):
        raise ValueError('Expected 160 by 160 uint8, white ink on black.')
    mask = (ink>30).astype(np.uint8)
    if not mask.any():
        return None
    n,parts,stats,centers = cv2.connectedComponentsWithStats(mask)
    x,y,w,h = cv2.boundingRect(mask)
    scale = float(max(w,h))
    main = 1+int(stats[1:,4].argmax())
    marks = [i for i in range(1,n) if i != main]
    mark = max(marks,key=lambda i:stats[i,4],default=main)
    offset = (centers[mark]-centers[main])/scale
    holes = cv2.connectedComponents(np.pad(1-mask,1,constant_values=1),connectivity=4)[0]-2
    skeleton = skeletonize(mask)
    paths,ends,forks = _trace_skeleton(skeleton)
    curves,segments = _curve_features(paths,scale)
    features = dict(components=n-1, holes=holes, endpoints=len(ends), junctions=len(forks),
                    mark_dx=offset[0], mark_dy=offset[1], mark_area=stats[mark,4]/stats[main,4] if marks else 0.,
                    mark_span=max(stats[mark,2:4])/scale if marks else 0.,
                    spacing=np.linalg.norm(offset), aspect=(w-h)/scale, **curves)
    # A radius-seven Euclidean disk suffices for exact binary residuals.
    rr,cc = np.ogrid[-7:8,-7:8]
    near = cv2.dilate(mask, (rr**2+cc**2<=49).astype(np.uint8))
    shape = dict(ink=ink, mask=mask, near=near, center=centers[1:].T@stats[1:,4]/mask.sum(),
                 skeleton=skeleton, scale=scale, features=features, ends=ends, forks=forks,
                 marks=centers[marks], segments=segments)
    if VARIANT == 'B':
        _prepare_enhanced(shape,parts)
    return shape


def _geom_shift(a, dx, dy):
    if not (dx or dy):
        return a
    return cv2.warpAffine(a,np.float32([[1,0,dx],[0,1,dy]]),(160,160),flags=cv2.INTER_NEAREST)


def _residual_span(a):
    if not a.any():
        return 0.
    boxes = cv2.connectedComponentsWithStats(a)[2][1:,2:4]
    return float(np.linalg.norm(boxes,axis=1).max()/160)


def _align_pair(a,b,legacy):
    dx,dy = np.clip(np.rint(a['center']-b['center']),-6,6).astype(int).tolist()
    best = None
    for u,v in dict.fromkeys([(0,0),(dx,dy)]):
        image = _geom_shift(b['ink'],u,v)
        mask = (image>30).astype(np.uint8)
        if mask.sum()!=b['mask'].sum() or (not legacy and image.sum()!=b['ink'].sum()):
            continue
        near = _geom_shift(b['near'],u,v)
        if (u or v) and (mask[:7].any() or mask[-7:].any() or mask[:,:7].any() or mask[:,-7:].any()):
            rr,cc = np.ogrid[-7:8,-7:8]
            near = cv2.dilate(mask,(rr**2+cc**2<=49).astype(np.uint8))
        extra = a['mask'] & (1-near)
        missing = mask & (1-a['near'])
        ef,mf = extra.sum()/a['mask'].sum(),missing.sum()/mask.sum()
        key = (max(ef,mf),ef+mf,0 if legacy else -(a['mask'] & mask).sum(dtype=np.int64),abs(u)+abs(v))
        if best is None or key<best[0]:
            best = key,image,extra,missing,ef,mf,u,v
    _,image,extra,missing,ef,mf,u,v = best
    es,ms = _residual_span(extra),_residual_span(missing)
    return image,dict(dx=u,dy=v,extra_fraction=ef,missing_fraction=mf,extra_span=es,missing_span=ms,
                      spatial=max(0.,1-(ef+mf+min(1.,es)+min(1.,ms))/4))


def _foreground_ssim(a,b,region=None):
    # Wang et al. 2004, population moments. Retain V6's union ROI.
    x,y = a.astype(float)/255.,b.astype(float)/255.
    def avg(z):
        return cv2.GaussianBlur(z,(11,11),1.5,borderType=cv2.BORDER_REFLECT)
    mx,my = avg(x),avg(y)
    vx,vy = np.maximum(avg(x*x)-mx*mx,0),np.maximum(avg(y*y)-my*my,0)
    cs = (2*(avg(x*y)-mx*my)+.0009)/(vx+vy+.0009)
    full = cs*((2*mx*my+.0001)/(mx*mx+my*my+.0001))
    if region is None:
        region = ((a>30)|(b>30)).astype(np.uint8)
    roi = cv2.dilate(region,np.ones((11,11),np.uint8))[5:-5,5:-5].astype(bool)
    if not roi.any():
        return -1.,0.
    return tuple(float(np.clip(z[5:-5,5:-5][roi],-1.,1.).mean()) for z in (full,cs))


def _descriptor_scores(a,b,profile):
    scores = {}
    for kind in ('topology','curvature'):
        losses = []
        for k,value in a['features'].items():
            if (k in _GEOM_FLOORS)!=(kind=='topology'):
                continue
            stat = profile.get(k)
            scale = stat['scale'] if stat else _feature_floor(k)
            distance = abs(value-b['features'][k])/scale
            if stat:
                excess = max(0.,abs(value-stat['median'])/scale-1.)
                distance = .5*(distance+min(distance,excess))
            losses.append(min(distance,3.))
        scores[kind] = np.exp(-np.mean(losses))
    return scores


def _feature_floor(k):
    if k in _GEOM_FLOORS:
        return _GEOM_FLOORS[k]
    if k in ('major_bends','inflections'):
        return 1.
    return .02 if k.endswith('_turn') else .1


def compare_shape(learner,ref,y,profiles,legacy=False):
    if learner is None or ref is None:
        return dict.fromkeys(_geom_score_keys(legacy),0.)
    image,result = _align_pair(learner,ref,legacy)
    raw,cs = _foreground_ssim(learner['ink'],image)
    result.update(ssim_raw=raw,ssim=(1+raw)/2,ssim_unaligned=(1+raw)/2)
    if not legacy:
        cs0 = cs
        if result['dx'] or result['dy']:
            unaligned,cs0 = _foreground_ssim(learner['ink'],ref['ink'])
            result['ssim_unaligned'] = (1+unaligned)/2
        result.update(_descriptor_scores(learner,ref,(profiles or {}).get(int(y),{})))
        if VARIANT=='B':
            result.update(_enhanced_scores(learner,ref,image,result['dx'],result['dy'],cs,cs0))
    return {k:float(v) for k,v in result.items()}


def _geom_score_keys(legacy):
    keys = 'dx dy extra_fraction missing_fraction extra_span missing_span spatial ssim_raw ssim ssim_unaligned'
    if not legacy:
        keys += ' topology curvature'
        if VARIANT=='B':
            keys += ' '+_ENHANCED_KEYS
    return keys.split()


def _profile_plot(folder,y,row,features,groups):
    """Private representative with descriptive distributions over training examples."""
    shape = prepare_shape(row['ink'])
    with Image.open(io.BytesIO(row['png'])) as im:
        original = Image.alpha_composite(Image.new('RGBA',im.size,'white'),im.convert('RGBA'))
    fig,axs = plt.subplots(1,5,figsize=(14,3.6),gridspec_kw={'width_ratios':[1,1,1,1,1.35]})
    fig.subplots_adjust(left=.025,right=.975,bottom=.22,top=.74,wspace=.16)
    fig.suptitle(f'{DISPLAY[y]}    /    Training examples    n = {len(features)}    '
                 f'({groups} groups)',fontsize=14,fontweight='bold',y=.96)
    views = (original,255-row['ink'],~shape['skeleton'],255-.26*row['ink'])
    for ax,img,title in zip(axs,views,('Capture','Normalized','Centerline','Segments and nodes')):
        ax.imshow(img,cmap='gray',vmin=0,vmax=1 if title=='Centerline' else 255,interpolation='nearest')
        ax.set_title(title,fontsize=11)
        ax.set_axis_off()
    ax = axs[3]
    for nodes,curved in shape['segments']:
        for selected,c,marker in [(~curved,'#0072B2','s'),(curved,'#D55E00','o')]:
            ax.scatter(*nodes[selected].T,s=7,c=c,marker=marker,lw=0)
    for key,m,c in [('ends','o','#111111'),('forks','x','#111111'),('marks','s','#007458')]:
        pts = shape[key]
        if len(pts):
            ax.plot(*pts.T,m,color=c,ms=9,mfc='none',mew=1.5)
    ax.set_xlim(-4,163)
    ax.set_ylim(163,-4)
    ax = axs[4]
    for i,(key,name) in enumerate([('curve_fraction','Curved'),('chord_arc','Chord / arc')]):
        values = np.array([f[key] for f in features])
        ax.scatter(values,np.linspace(i-.14,i+.14,len(values)),c='#0072B2',s=14,alpha=.7)
        ax.plot(np.median(values),i,'D',ms=6,c='#161616')
        ax.text(.02,i+.21,name,fontsize=10)
    ax.set(xlim=(-.04,1.04),ylim=(-.3,1.52),yticks=[],xticks=[0,.25,.5,.75,1])
    ax.set_title('Fractions by example',fontsize=11)
    ax.spines[['right','top','left']].set_visible(False)
    ax.grid(axis='x',alpha=.2)
    fig.text(.5,.045,'Blue squares = straight    /    Orange dots = curved    /    Open circles = endpoints'
             '    /    Crosses = junctions    /    Open squares = possible modifiers    /    Diamonds = medians',
             ha='center',fontsize=9)
    fig.savefig(folder/f'{y:02d}_{LABELS[y]}.png',dpi=150 if globals().get('SMOKE') else 300,facecolor='white')
    plt.close(fig)


def profile_bank(rows, model_dir, report_dir, private_dir,plots=True):
    by_class = {y:[] for y in range(len(LABELS)-1)}
    for row in rows:
        if (row.get('split','train')!='train' or row['y'] not in by_class or
                row.get('kind','provisional') not in ('provisional','reviewed_valid') or
                row.get('valid',1)!=1):
            raise ValueError('Profiles require positive, known-class training examples only.')
        by_class[row['y']].append(row)
    if not all(by_class.values()):
        raise ValueError('Missing positive training examples for at least one known class.')
    folder = Path(private_dir)/'geometry'
    for path in [Path(model_dir),Path(report_dir),folder]:
        path.mkdir(exist_ok=True,parents=True)
    profiles,structural,curvature,summary = {},{},{},[]
    for y,items in by_class.items():
        features = [prepare_shape(r['ink'])['features'] for r in items]
        groups = len({r['group'] for r in items})
        meta = dict(label=LABELS[y],display=DISPLAY[y],base=MAP[LABELS[y]][0],
                    modifier=MAP[LABELS[y]][1],n=len(items),groups=groups,
                    provisional=sum(r.get('kind','provisional')=='provisional' for r in items))
        stats = {}
        centrality = np.zeros(len(items))
        for k in features[0]:
            values = np.array([f[k] for f in features],dtype=float)
            lo,med,hi = np.quantile(values,[.1,.5,.9])
            mad = np.median(abs(values-med))
            scale = max(1.4826*mad,_feature_floor(k)*(1+1/np.sqrt(groups)))
            centrality += np.minimum(3,abs(values-med)/scale)
            stats[k] = dict(p10=lo,median=med,p90=hi,mad=mad,scale=scale)
            summary.append(dict(**meta,feature=k,**stats[k]))
        profiles[y] = stats
        for target,is_structure in [(structural,True),(curvature,False)]:
            target[LABELS[y]] = dict(**meta,features={k:v for k,v in stats.items()
                                                      if (k in _GEOM_FLOORS)==is_structure})
        if plots:_profile_plot(folder,y,items[np.argmin(centrality)],features,groups)
    config = dict(
        variant=VARIANT,source='Unaugmented training positives only. Provisional labels may be noisy.',
        mask='160x160 ink>30. 8-connected components and 4-connected holes. Scale = largest bbox side.',
        graph='Zhang skeleton. Suppress diagonal edges sharing a cardinal neighbor. '
              'Endpoints degree 1. Junctions are connected clusters of degree >=3, including crossings.',
        marks='Components except largest are candidates. Largest secondary centroid minus primary / scale '
              'in x right, y down. Spacing is offset norm. Span is max side / scale. Area relative to '
              'primary. Zero if absent. Aspect = (width-height)/scale.',
        curves='Trace edges once from non-degree-2 nodes then cycles in raster order. Direction independent '
               'of stroke input. Retain arc >= max(4 px,0.04 scale). Interpolate about 80 samples/scale, '
               'minimum 5 points including both ends. Gaussian sigma 3 and 5 samples, cyclic on rings, '
               'nearest on open paths. Turn is wrapped heading change in radians, positive clockwise. '
               'Curved if abs(turn)>0.021. Count runs above 0.09 and coarse sign changes after dropping '
               'abs(turn)<=0.022. Undirected tangent bins nearest k*pi/8 modulo pi. Arc and longest arc '
               'relative to scale. Chord / arc pools chain sums. Empty angle list defaults to zero.',
        floors={k:_feature_floor(k) for k in stats},
        profiles='Per-feature scale s = max(1.4826 MAD, floor * (1 + 1/sqrt(groups))). '
                 'd = abs(input-reference)/s. e = max(0,abs(input-median)/s - 1). '
                 'Score = exp(-mean(min(3,(d + min(d,e))/2))) within each family. '
                 'Limited support increases tolerance. No individual feature veto.',
        alignment='Try zero and rounded binary centroid delta clipped to +/-6 px/axis. No ink cropping. '
                  'Minimize worst residual fraction then sum then maximize overlap then minimize shift.',
        spatial='Beyond Euclidean radius 7. Fraction per originating mask and maximum residual '
                'component bbox diagonal / 160 per direction. Score = 1 - mean of four clipped values.',
        ssim='https://ece.uwaterloo.ca/~z70wang/publications/ssim.pdf . Unit input. Population moments. '
             'Gaussian 11x11 sigma 1.5. C1=0.0001 C2=0.0009. Average valid windows intersecting '
             'union foreground. Score = (1+raw)/2.')
    if VARIANT=='B':
        config.update(_ENHANCED_CONFIG)
    for name,value in [('structural_profiles',structural),('curvature_profiles',curvature),
                       ('structural_feature_config',config)]:
        (Path(model_dir)/(name+'.json')).write_text(json.dumps(value,allow_nan=False,indent=2),encoding='utf8')
    with (Path(report_dir)/'curvature_analysis.csv').open('w',newline='',encoding='utf8') as f:
        writer = csv.DictWriter(f,fieldnames=summary[0])
        writer.writeheader()
        writer.writerows(summary)
    return profiles
