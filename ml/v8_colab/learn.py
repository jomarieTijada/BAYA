MODS=['none','above','below','virama','not_applicable']
family=[MAP[k][0] for k in KNOWN]
siblings={y:[j for j in range(59) if family[y]==family[j] and y!=j] for y in range(59)}

def synthetic(r,rng):
    # A changed class or a doubtful mark is not a global negative.
    ink,key,ok=negative(r,cfg,rng)
    if not ok:return None
    before,after=_ink_graph(r['ink'])[1],_ink_graph(ink)[1]
    if before==after or key in ('missing_essential_stroke','malformed_pangkaltas','missing_kudlit','missing_pangkaltas'):return None
    return dict(ink=ink,t=r['t'],id=r['id']+'-edit',y=-100,v=0,weight=.22,kind='synthetic',defect=key,group=r['group'])

def batches(train,epoch,mining,progress=None):
    rng=rng_for('batches',epoch)
    known=defaultdict(list)
    for r in train:
        if r['v']==1 and r['usable'] and r['y'] in range(59):known[r['y']].append(r)
    bad=[r for r in train if r['v']==0 and r['weight']>0 and r['usable'] and r['y']!=59]
    unknown=[r for r in train if r['y']==59 and r['weight']>0 and r['usable']]
    if not bad:raise ValueError("No eligible real malformed supervision")
    assert len(known)==59
    target_only=[r for r in train if r['kind']=='real_negative' and r['usable'] and r['v']<0]
    order=rng.permutation(len(bad))
    pending=rng.permutation(len(target_only))
    count=2 if SMOKE else max(math.ceil(sum(map(len,known.values()))/8),math.ceil(len(bad)/3),math.ceil(len(target_only)/2))
    if progress is not None:progress.reset(total=count)
    for i in range(count):
        sampled=[bad[order[(3*i+j)%len(bad)]] for j in range(3)]
        if mining:
            weights=np.array([r.get('hard',1.) for r in bad])
            sampled.append(bad[rng.choice(len(bad),p=weights/weights.sum())])
        else:sampled.append(bad[rng.integers(len(bad))])
        a=sampled[0]['t'] if mining else int(rng.integers(59))
        b=int(rng.choice(siblings[a])) if mining and siblings[a] else int(rng.integers(59))
        labels=[a,b,*rng.choice(59,size=2,replace=False).tolist()]
        clean=[]
        for y in labels:
            pool=known[y];first=pool[rng.integers(len(pool))]
            others=[r for r in pool if r['group']!=first['group']]
            assert others,'Need more independent drawings'
            second=others[rng.integers(len(others))]
            clean.extend([first,dict(second,ink=augment(second,cfg,rng))])
        for j in range(2):
            if len(pending):sampled.append(target_only[pending[(2*i+j)%len(pending)]])
        extra=synthetic(clean[0],rng)
        if extra:sampled.append(extra)
        if unknown and i%2:sampled.append(unknown[rng.integers(len(unknown))])
        else:sampled.append(dict(ink=unrelated(cfg,rng),y=59,v=0,weight=.25,t=-1,id='noise',group='noise',kind='noise'))
        yield clean+sampled

def contrastive(z,y,v,rows,mining):
    z=z.float()
    d=(2-2*z@z.T).clamp_min(1e-7)
    clean=(v==1)&(y>=0)&(y<59)
    independent=torch.tensor([[a['group']!=b['group'] for b in rows] for a in rows],device=z.device)
    reliable=torch.tensor([r['weight']>0 and r['kind']!='uncertain' for r in rows],device=z.device)
    clean=clean&reliable
    pos=clean[:,None]&clean[None,:]&(y[:,None]==y[None,:])&independent
    target=torch.tensor([r['t'] for r in rows],device=z.device)
    invalid=(v==0)&reliable
    neg=clean[:,None]&((clean[None,:]&(y[:,None]!=y[None,:]))|invalid[None,:])
    pull=d.masked_fill(~pos,0).max(1).values
    margin=torch.ones_like(d)
    if mining:
        base=torch.tensor([family.index(k) for k in family],device=z.device)
        same=base[y.clamp(0,58)][:,None]==base[y.clamp(0,58)][None,:]
        margin+=.16*(same&clean[None,:])+.20*((y[:,None]==target[None,:])&invalid[None,:])
    confidence=torch.tensor([r['weight'] if r['v']==0 else 1. for r in rows],device=z.device)
    push=((margin-d.sqrt()).relu().square()*confidence[None,:]).masked_fill(~neg,0).max(1).values
    return (pull+push).sum()/clean.sum().clamp_min(1)

def objective(heads,rows,mining,focal,aux,conditional):
    logits,z,raw=(v.float() for v in heads)
    y=torch.tensor([r['y'] for r in rows],device=DEVICE)
    v=torch.tensor([r['v'] for r in rows],device=DEVICE,dtype=torch.float32)
    w=torch.tensor([r['weight'] for r in rows],device=DEVICE)
    oc=F.cross_entropy(logits,y,ignore_index=-100,reduction='none')
    loss=(oc*w).sum()/(w*(y>=0)).sum().clamp_min(.001)
    bce=F.binary_cross_entropy_with_logits(raw.flatten(),v.clamp_min(0),reduction='none')
    if focal:bce=(1-torch.exp(-bce)).square()*bce
    # Normalize positive and negative evidence separately so synthetic volume cannot set the prior.
    for k in [0,1]:
        weights=w*(v==k)
        loss+=.5*(weights*bce).sum()/weights.sum().clamp_min(.001)
    loss+=.35*contrastive(z,y,v,rows,mining)
    # Auxiliary prompt compatibility consumes only the embedding, never feeds a prompt to OCR.
    # A weak target miss does not imply invalidity or provide a metric pair.
    prompts=torch.tensor([r['t'] for r in rows],device=DEVICE)
    cond=conditional(z)
    sample=[j for j,r in enumerate(rows) if r['t']>=0 and r['kind']!='uncertain']
    target=torch.tensor([float(r['correct'] if r.get('correct') is not None else
        r['kind'] in ('provisional','reviewed_valid')) for r in rows],device=DEVICE)
    importance=torch.tensor([1. if r.get('review')=='independent' else .25 if r['kind']=='real_negative' else .5 for r in rows],device=DEVICE)
    selected=cond[sample,prompts[sample]]
    loss+=.3*(F.binary_cross_entropy_with_logits(selected,target[sample],reduction='none')*importance[sample]).mean()
    # Counterfactual wrong prompts keep global validity intact.
    other=[(j,k) for j,r in enumerate(rows) if r['v']==1 and r['y'] in siblings for k in siblings[r['y']]]
    if other:
        i,k=zip(*other)
        loss+=.05*F.softplus(cond[list(i),list(k)]).mean()
    if aux is not None:
        target=torch.tensor([MODS.index(MAP[KNOWN[r['y']]][1]) if r['v']==1 and 0<=r['y']<59 else -100 for r in rows],device=DEVICE)
        loss+=.15*F.cross_entropy(aux(z),target,ignore_index=-100)
    return loss

def fit_check(model,val):
    subset=[r for r in val if r['usable'] and r['kind']!='uncertain']
    if SMOKE:subset=[r for c in sources for r in [u for u in subset if u['cohort']==c][:16]]
    heads=forward_inks(model,[r['ink'] for r in subset])
    probs=softmax(heads[0],axis=1)
    ids=np.array([r['y'] for r in subset])
    truth=np.array([proxy(r) for r in subset])
    scores=expit(heads[2].ravel())
    pred=probs.argmax(1)
    passed=(pred==[r['t'] for r in subset])&(probs.max(1)>=.8)&(scores>=.5)
    valid=np.array([r['v'] if r['v']>=0 else proxy(r) for r in subset])
    from sklearn.metrics import precision_recall_fscore_support
    pr,rc,_,_=precision_recall_fscore_support(valid,scores>=.5,average='binary',zero_division=0)
    ocr=np.mean(pred[ids>=0]==ids[ids>=0])
    far=passed[truth==0].mean();frr=1-passed[truth==1].mean()
    bce=-np.mean(np.log(np.clip(np.where(valid,scores,1-scores),1e-7,1)))
    nll=-np.log(probs[ids>=0,ids[ids>=0]].clip(1e-7)).mean()
    return dict(validation_nll_bce=nll+bce,ocr=ocr,proxy_precision=pr,proxy_recall=rc,far=far,frr=frr,
                quality=.4*ocr+.3*(1-far)+.3*(1-frr)-.01*(nll+bce))

def proxy(r):
    if r['correct'] is not None:return int(r['correct'])
    return int(r['cohort']=='primary') if r['kind']!='uncertain' else -1

def checkpoint(path,state):
    draft=path.with_suffix('.tmp')
    torch.save(state,draft)
    draft.replace(path)

def fit(tag,train,val,mining=False,focal=False,auxiliary=False):
    assert not {r['group'] for r in train}&{r['group'] for r in val}
    seed_all(SEED)
    folder=PRIVATE/tag
    folder.mkdir(exist_ok=True)
    latest=folder/'resume.pt'
    print('Loading checkpoint for' if latest.exists() else 'Starting training for',tag,flush=True)
    net=Candidate(PRETRAINED and not latest.exists()).to(DEVICE)
    aux=nn.Linear(64,len(MODS)).to(DEVICE) if auxiliary else None
    conditional=nn.Linear(64,59).to(DEVICE)
    params=list(net.parameters())+list(conditional.parameters())+(list(aux.parameters()) if aux else [])
    opt=torch.optim.AdamW(params,lr=LR,weight_decay=WEIGHT_DECAY)
    sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,T_max=EPOCHS)
    scaler=torch.amp.GradScaler('cuda',enabled=AMP)
    history=[];best=-np.inf;wait=0
    if latest.exists():
        if not RESUME:raise FileExistsError(latest)
        s=torch.load(latest,map_location='cpu',weights_only=True)
        net.load_state_dict(s['net'])
        conditional.load_state_dict(s['conditional'])
        if aux:aux.load_state_dict(s['aux'])
        opt.load_state_dict(s['opt']);sched.load_state_dict(s['sched']);scaler.load_state_dict(s['scaler'])
        history,best,wait=s['history'],s['best'],s['wait']
        del s
    if history:print(tag,'restored',len(history),'completed epochs',flush=True)
    for epoch in range(len(history),EPOCHS):
        if wait>=PATIENCE:break
        seed_all(SEED+epoch)
        net.train()
        losses=[];hits=[];monitor=[]
        progress=tqdm(desc=f'{tag} · epoch {epoch+1}/{EPOCHS}',unit='batch',leave=False,mininterval=1.)
        for batch in batches(train,epoch,mining,progress):
            opt.zero_grad(set_to_none=True)
            with torch.autocast(device_type=DEVICE.type,enabled=AMP):
                output=net(batch_tensor([r['ink'] for r in batch]).to(DEVICE))
            loss=objective(output,batch,mining,focal,aux,conditional)
            if not torch.isfinite(loss):raise FloatingPointError(tag)
            scaler.scale(loss).backward()
            scaler.unscale_(opt)
            torch.nn.utils.clip_grad_norm_(params,2.)
            scaler.step(opt);scaler.update()
            losses.append(loss.item())
            progress.set_postfix(loss=f'{losses[-1]:.4f}',refresh=False)
            progress.update()
            with torch.no_grad():
                a,z,v=output
                for j,r in enumerate(batch):
                    if 0<=r['y']<59:
                        hits.append(int(a[j].argmax())==r['y'])
                        monitor.append(float(F.cross_entropy(a[j:j+1].float(),torch.tensor([r['y']],device=DEVICE))))
        progress.close()
        sched.step()
        log=fit_check(net.eval(),val)
        log.update(epoch=epoch+1,train_loss=np.mean(losses),train_ocr=np.mean(hits),train_nll=np.mean(monitor),
                   gap=np.mean(hits)-log['ocr'])
        log={k:float(v) for k,v in log.items()}
        history.append(log)
        if log['quality']>best+1e-5:
            best=log['quality'];wait=0
            checkpoint(folder/'best.pt',net.state_dict())
        else:wait+=1
        checkpoint(latest,dict(net=net.state_dict(),conditional=conditional.state_dict(),aux=aux.state_dict() if aux else None,opt=opt.state_dict(),
            sched=sched.state_dict(),scaler=scaler.state_dict(),history=history,best=best,wait=wait))
        print(f"{tag} · epoch {epoch+1}/{EPOCHS} · loss {log['train_loss']:.4f} · validation OCR {log['ocr']:.1%} · proxy FAR {log['far']:.1%} · proxy FRR {log['frr']:.1%} · checkpoint saved",flush=True)
    checkpoint(folder/'final.pt',net.state_dict())
    frame=pd.DataFrame(history)
    frame.to_csv(REPORT/(tag+'_learning.csv'),index=False)
    frame.plot(x='epoch',y=['train_loss','validation_nll_bce','ocr','far','frr'],title=tag,marker='.')
    plt.tight_layout();plt.savefig(REPORT/(tag+'_learning.png'));plt.close()
    net.load_state_dict(torch.load(folder/'best.pt',map_location='cpu',weights_only=True))
    return net.cpu().eval(),best
