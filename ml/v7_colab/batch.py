def subset_rows(rows):
    if not SMOKE:return rows
    counts=Counter()
    result=[]
    for r in rows:
        key=(r['split'],r['kind'],r['y'])
        if counts[key]<(6 if r['split']=='train' else 1):
            result.append(r)
            counts[key]+=1
    return result

def originals(rows,split):
    return [r for r in rows if r['split']==split and r['valid'] and r['y']<59]

def ready(r):
    if not r['paths']:return np.count_nonzero(r['ink']>30)>=10
    pts=np.array([p for l in r['paths'] for p in l])
    travel=sum(np.linalg.norm(np.diff(l,axis=0),axis=1).sum() for l in r['paths'])
    extent=max(np.ptp(pts,axis=0)*[r['w'],r['h']])
    distinct=sum(1+int((np.linalg.norm(np.diff(l,axis=0),axis=1)>=.002).sum()) for l in r['paths'])
    return bool(3<=distinct and len(pts)<=4000 and travel>=.07 and extent>=.10*min(r['w'],r['h'])
                and np.isfinite(pts).all() and pts.min()>=0 and pts.max()<=1)

def materialize(rows,cfg):
    for r in rows:
        r['ink']=render(r,cfg)
        r['usable']=ready(r)
    return rows

class Pairs(Dataset):
    def __init__(self,rows,epoch,training,cfg):
        self.epoch,self.training,self.cfg=epoch,training,cfg
        self.valid=[r for r in rows if r['valid'] and r['usable'] and r['y']<59]
        self.other=[r for r in rows if not r['valid']]
        self.buckets=defaultdict(list)
        for r in self.valid:self.buckets[r['y']].append(r)
        if len(self.buckets)!=59:raise ValueError("Insufficient coverage for a 59-class run")
        self.order=np.arange(len(self.valid))
        if training:
            gen=rng_for("order",epoch)
            counts=np.bincount([r['y'] for r in self.valid])
            if counts.max()/counts.min()>1.25:
                prob=np.array([1/counts[r['y']] for r in self.valid])
                self.order=gen.choice(self.order,len(self.order),p=prob/prob.sum())
            else:gen.shuffle(self.order)
    def __len__(self):
        return max(32,math.ceil((len(self.order)+len(self.other))/16)*16) if not SMOKE else 32

    def __getitem__(self,i):
        a=self.valid[self.order[i%len(self.order)]]
        rng=rng_for('train' if self.training else 'validation',self.epoch,i)
        def pair(r,ink=None):
            return (r['ink'] if ink is None else ink,r['y'],r['valid'],r['weight'])
        anchor=pair(a)
        if i<len(self.other):
            second=pair(self.other[i])
        elif i%8==0:
            second=(unrelated(self.cfg,rng),59,0.,.5)
        elif i%8 in (1,2):
            if self.training:
                ink,_,certain=negative(a,self.cfg,rng)
            else:
                # Fixed controls for scoring only. The training generator refuses held-out rows.
                ink=next((im for _,im,k in variants(a,self.cfg,rng) if k=='structural'),None)
                certain=ink is not None
                if not certain:ink=a['ink']
            second=(ink,-100,0.,.5 if certain else 0.)
        elif i%8==3:
            pool=[r for r in self.buckets[a['y']] if r['group']!=a['group']]
            second=pair(pool[int(rng.integers(len(pool)))]) if pool else pair(a)
        elif i%8==4:
            # Supply same-base hard distractors without exposing the evaluation partitions.
            other=[j for j in self.buckets if j!=a['y'] and MAP[LABELS[j]][0]==MAP[LABELS[a['y']]][0]]
            k=int(rng.choice(other if other else list(self.buckets)))
            pool=self.buckets[k]
            second=pair(pool[int(rng.integers(len(pool)))])
        else:
            second=pair(a,augment(a,self.cfg,rng)) if self.training else pair(a)
        return anchor,second

def collate_views(batch):
    ink,y,v,w=zip(*(view for pair in batch for view in pair))
    return batch_tensor(ink),torch.tensor(y,dtype=torch.long),torch.tensor(v,dtype=torch.float32),torch.tensor(w,dtype=torch.float32)

def get_loader(rows,epoch,train,cfg):
    ds=Pairs(rows,epoch if train else 0,train,cfg)
    return DataLoader(ds,batch_size=MICRO//2,num_workers=0,collate_fn=collate_views,
                      pin_memory=DEVICE.type=='cuda')
