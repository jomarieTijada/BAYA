def modifier(ink,paths=None):
    # Target-blind. The primary component supplies a frame, never the expected reading.
    n,parts,boxes,centers=cv2.connectedComponentsWithStats((ink>30).astype('uint8'))
    if n<=1:return dict(tag='unknown',count=0,dx=0.,dy=0.,area=0.,span=0.,cross=0.,vector=False)
    main=1+int(boxes[1:,4].argmax())
    x,y,w,h,area=boxes[main]
    scale=max(w,h,1)
    marks=[]
    for i in range(1,n):
        if i==main:continue
        u,v,a,b,p=boxes[i]
        dx,dy=(centers[i]-centers[main])/scale
        if p<3 or max(a,b)>.61*scale or p>.63*area or abs(dy)<.13:continue
        sk=skeletonize(parts==i)
        branches,tips,forks=_trace_skeleton(sk)
        cross=bool(len(forks) and len(tips)>=4 and min(a,b)>=9)
        tag='above' if dy<0 else 'virama' if cross else 'below'
        marks.append(dict(tag=tag,dx=float(dx),dy=float(dy),area=float(p/area),
                          span=float(max(a,b)/scale),cross=float(cross)))
    vector=False
    if paths:
        pts=_frame(paths,112)
        # Detect intersecting short strokes even when the mark nearly touches the body.
        short=[p for p in pts if np.ptp(p,axis=0).max()<=.52*scale and p[:,1].mean()>centers[main][1]+.14*scale]
        def det(a,b):return a[0]*b[1]-a[1]*b[0]
        for i,p in enumerate(short):
            for q in short[:i]:
                u=p[-1]-p[0];v=q[-1]-q[0];d=det(u,v)
                if abs(d)<max(16.,.48*np.linalg.norm(u)*np.linalg.norm(v)):continue
                if all(.08<s<.92 for s in (det(q[0]-p[0],v)/d,det(q[0]-p[0],u)/d)):vector=True
    best=max(marks,key=lambda m:m['area']) if marks else dict(tag='none',dx=0.,dy=0.,area=0.,span=0.,cross=0.)
    if vector and best['tag'] in ('below','none'):best.update(tag='virama',cross=1.)
    return dict(**best,count=max(len(marks),int(vector)),vector=vector)

def audit_modifiers(records):
    for r in records:
        m=modifier(r['ink'],_physical(r))
        r['mark']=m
        r['modifier_evidence']=m['tag']
        expected=MAP[r['target']][1]
        if expected!='not_applicable' and (m['tag']!=expected or m['count']>1):
            r['flags'].append('check_modifier')
        if abs(m['dx'])>.45:r['flags'].append('lateral_mark')
    # Descriptive flag only. No cohort statistic enters a label, fold, profile or decision.

def extra_features(shape):
    def position(nodes):
        a=np.asarray(nodes).reshape(-1,2)
        return ((a.mean(0)-shape['center'])/shape['scale']).tolist() if len(a) else [0.,0.]
    ends=position(shape['ends'])
    forks=position(shape['forks'])
    chains,_,_=_trace_skeleton(shape['skeleton'])
    lengths=[np.linalg.norm(np.diff(c,axis=0),axis=1).sum()/shape['scale'] for c in chains]
    shape['original_features']=dict(shape['features'])
    shape['features'].update(branches=sum(v>.08 for v in lengths),
        short_branches=sum(.04<v<=.12 for v in lengths),open_chains=sum(not np.array_equal(c[0],c[-1]) for c in chains),
        end_x=ends[0],end_y=ends[1],fork_x=forks[0],fork_y=forks[1])
    # Absolute turning and sign-reversal frequency over both short and broad windows.
    values=defaultdict(list)
    for c in chains:
        if len(c)<8:continue
        p=_edit_resample(c,shape['scale']/80)
        if len(p)<8:continue
        for sigma in (1.6,4.):
            smooth=gaussian_filter1d(p,sigma,axis=0,mode='nearest')
            delta=np.diff(smooth,axis=0)
            turns=np.diff(np.unwrap(np.arctan2(delta[:,1],delta[:,0])))
            strong=turns[np.abs(turns)>.055]
            values['reversal'].append(np.count_nonzero(np.diff(np.sign(strong)))/max(1,len(turns)))
            values['hook'].append(max(abs(turns[:6].sum()),abs(turns[-6:].sum())))
            values['local_turn'].append(float(np.max(np.convolve(np.abs(turns),np.ones(7)/7,mode='valid'))))
    for k in ['hook','local_turn','reversal']:shape['features'][k]=max(values[k],default=0.)
    return shape

def v8_shape(ink):return extra_features(prepare_shape(ink))

def region_scores(a,b):
    aligned,metrics=_align_pair(a,b,False)
    x,y=a['ink'],aligned
    mask=((x>30)|(y>30)).astype('uint8')
    t=time.perf_counter()
    f=_foreground_ssim(x,y)[0]
    tick=time.perf_counter()
    # Only foreground-containing tiles participate in the lower tail.
    X,Y=(v.astype(float)/255 for v in (x,y))
    avg=lambda u:cv2.GaussianBlur(u,(11,11),1.5)
    u,v=avg(X),avg(Y)
    local=((2*u*v+.0001)*(2*(avg(X*Y)-u*v)+.0009)/
           ((u*u+v*v+.0001)*(np.maximum(0,avg(X*X)-u*u)+np.maximum(0,avg(Y*Y)-v*v)+.0009)))
    def region(roi):
        support=cv2.dilate(roi.astype('uint8'),np.ones((11,11),'uint8')).astype(bool)
        support[:5]=support[-5:]=False
        support[:,:5]=support[:,-5:]=False
        return float((1+local[support].mean())/2) if support.any() else (1+f)/2
    tiles=[np.s_[i:i+32,j:j+32] for i in range(0,160,32) for j in range(0,160,32)]
    tail=np.quantile([local[k][mask[k]>0].mean() for k in tiles if mask[k].sum()>=10] or [f],.1)
    t2=time.perf_counter()
    mark=np.zeros_like(mask)
    for image in (x,y):
        n,parts,boxes,_=cv2.connectedComponentsWithStats((image>30).astype('uint8'))
        main=1+boxes[1:,4].argmax()
        mark|=((parts!=main)&(parts!=0)).astype('uint8')
    body=region(mask&(1-mark));mi=region(mark)
    t3=time.perf_counter()
    halves=[cv2.resize(im,(80,80),interpolation=cv2.INTER_AREA) for im in (x,y)]
    multi=(2+f+_foreground_ssim(*halves)[0])/4
    t4=time.perf_counter()
    sk=a['skeleton'].astype('uint8')
    ref=_geom_shift(b['skeleton'].astype('uint8'),metrics['dx'],metrics['dy'])
    def distances(src,dst):
        d=cv2.distanceTransform(1-dst,cv2.DIST_L2,5)[src>0]
        return d if d.size else np.array([160.])
    p,q=distances(sk,ref),distances(ref,sk)
    chamfer=np.exp(-(p.mean()+q.mean())/16)
    worst=np.exp(-max(np.quantile(p,.95),np.quantile(q,.95))/15)
    t5=time.perf_counter()
    near=np.mean([np.exp(-distances((s>30).astype('uint8'),(d>30).astype('uint8'))/7).mean() for s,d in ((x,y),(y,x))])
    metrics.update(ssim=(1+f)/2,local=(1+tail)/2,body=body,mark=mi,multiscale=multi,chamfer=chamfer,
                   centerline=worst,distance=near)
    return metrics,1e3*np.diff([t,tick,t2,t3,t4,t5,time.perf_counter()])

_GEOM_FLOORS.update(branches=1.,short_branches=1.,open_chains=1.,end_x=.12,end_y=.12,fork_x=.12,fork_y=.12)
