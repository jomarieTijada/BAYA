def save_torch(obj,path):
    temp=path.with_suffix('.partial')
    torch.save(obj,temp)
    temp.replace(path)

def state_digest(model):
    h=hashlib.sha256()
    for k,t in model.state_dict().items():
        h.update(k.encode())
        h.update(t.cpu().numpy().tobytes())
    return h.hexdigest()

def fit_candidate(model,rows,cfg,settings,limit=None,resume=False):
    train=[r for r in rows if r['split']=='train']
    validation=[r for r in rows if r['split']=='validation']
    optimizer=torch.optim.AdamW(model.parameters(),lr=LR,weight_decay=WEIGHT_DECAY)
    scheduler=torch.optim.lr_scheduler.CosineAnnealingLR(optimizer,EPOCHS)
    amp=DEVICE.type=='cuda' and MIXED_PRECISION
    scaler=torch.amp.GradScaler('cuda',enabled=amp)
    last=PRIVATE/'latest.pt'
    key=fingerprint(settings)
    history=[]
    best=float('inf')
    if resume:
        ckpt=torch.load(last,map_location='cpu',weights_only=True)
        if ckpt['run']!=key:raise ValueError("Incompatible resume configuration or inputs")
        model.load_state_dict(ckpt['weights'])
        optimizer.load_state_dict(ckpt['optimizer'])
        scheduler.load_state_dict(ckpt['scheduler'])
        scaler.load_state_dict(ckpt['scaler'])
        history,best=ckpt['history'],ckpt['best']
        del ckpt
    elif last.exists():raise FileExistsError('Choose a new run or set RESUME=True')
    start=time.perf_counter()
    # Reuse deterministic validation views. Training views remain epoch specific.
    validation_batches=list(get_loader(validation,0,False,cfg))
    elapsed=history[-1]['seconds'] if history else 0
    for epoch in range(len(history),limit or EPOCHS):
        seed_all(SEED+epoch)
        log=dict(epoch=epoch+1,lr=optimizer.param_groups[0]['lr'])
        for name,train_mode,source in [('train',True,train),('validation',False,validation)]:
            loader=get_loader(source,epoch,True,cfg) if train_mode else validation_batches
            model.train(train_mode)
            optimizer.zero_grad(set_to_none=True)
            totals=np.zeros(4)
            count=correct=eligible=updates=0
            for j,pack in enumerate(tqdm(loader,desc=f'{epoch+1}/{EPOCHS} {name}',leave=False)):
                x,y,v,w=(t.to(DEVICE) for t in pack)
                with torch.set_grad_enabled(train_mode):
                    with torch.autocast(device_type=DEVICE.type,enabled=amp):
                        heads=model(x)
                    parts=components(heads,y,v,w)
                    loss=sum(a*b for a,b in zip(LOSS_WEIGHTS,parts))
                    if not torch.isfinite(loss):raise FloatingPointError('Nonfinite loss')
                    if train_mode:
                        scaler.scale(loss/ACCUM).backward()
                        if (j+1)%ACCUM==0:
                            scaler.unscale_(optimizer)
                            torch.nn.utils.clip_grad_norm_(model.parameters(),5.,error_if_nonfinite=not amp)
                            scale=scaler.get_scale()
                            scaler.step(optimizer)
                            scaler.update()
                            updates+=int(scaler.get_scale()>=scale)
                            optimizer.zero_grad(set_to_none=True)
                totals+=np.array([float(a.detach()) for a in (loss,*parts)])*len(y)
                correct+=int((heads[0].argmax(1)==y).sum())
                eligible+=int(y.ne(-100).sum())
                count+=len(y)
            if train_mode and not updates:raise RuntimeError('No optimizer step succeeded')
            log.update({name+'_'+k:float(val) for k,val in zip(['loss','ocr','validity','metric'],totals/count)})
            log.update({name+'_accuracy':correct/eligible,name+'_correct':correct,name+'_classified':eligible,
                        name+'_views':count})
            if train_mode:log['updates']=updates
        scheduler.step()
        score=log['validation_loss']
        log['seconds']=elapsed+time.perf_counter()-start
        history.append(log)
        if score<best:
            best=score
            save_torch(model.state_dict(),MODEL/'best_model.pt')
        save_torch(dict(run=key,history=history,best=best,weights=model.state_dict(),optimizer=optimizer.state_dict(),
                        scheduler=scheduler.state_dict(),scaler=scaler.state_dict()),last)
        pd.DataFrame(history).to_csv(REPORT/'training_history.csv',index=False)
        print(f"Epoch {epoch+1} • train {log['train_accuracy']:.3f}, validation {log['validation_accuracy']:.3f}, loss {score:.4f}")
    if len(history)==EPOCHS:save_torch(model.state_dict(),MODEL/'final_model.pt')
    return history

def training_plots(history):
    frame=pd.DataFrame(history).set_index('epoch')
    fig,axes=plt.subplots(2,2,figsize=(12,7),layout='constrained')
    for ax,(title,cols) in zip(axes.flat,[
        ('Classification accuracy',['train_accuracy','validation_accuracy']),
        ('Multitask objective',['train_loss','validation_loss']),
        ('Training losses',['train_ocr','train_validity','train_metric']),
        ('Validation losses',['validation_ocr','validation_validity','validation_metric'])]):
        frame[cols].plot(ax=ax,marker='.' if SMOKE else None)
        ax.set_title(title)
        ax.set_xlabel('Epoch')
    figure(REPORT/'training_curves.png')
