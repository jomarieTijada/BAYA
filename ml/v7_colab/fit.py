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

def stop_state(losses,minimum,patience,delta,enabled):
    # Absolute minimum selects weights. Only meaningful improvements reset patience.
    best=float('inf')
    anchor=float('inf')
    best_epoch=last=0
    for epoch,loss in enumerate(losses,1):
        if loss<best:best,best_epoch=loss,epoch
        if loss<anchor-delta:anchor,last=loss,epoch
    stale=len(losses)-last
    return dict(best_epoch=best_epoch,stale_epochs=stale,
                stop=bool(enabled and len(losses)>=minimum and stale>=patience))

def set_transfer(model,epoch,mode,initial,interval):
    enc=model.encoder
    blocks=[(enc.layer4,),(enc.layer3,),(enc.layer2,),(enc.layer1,),(enc.conv1,enc.bn1)]
    count={'full':5,'frozen':0,'gradual':min(5,max(0,1+(epoch-initial-1)//interval))}[mode]
    for i,group in enumerate(blocks):
        for module in group:
            module.requires_grad_(i<count)
            module.train(i<count)  # also freeze running batch statistics
    return count

def schedule_for(optimizer):
    if SCHEDULER=='cosine':
        return torch.optim.lr_scheduler.CosineAnnealingLR(optimizer,EPOCHS)
    if SCHEDULER=='plateau':
        return torch.optim.lr_scheduler.ReduceLROnPlateau(optimizer,mode='min',factor=.5,
            patience=PLATEAU_PATIENCE,threshold=MIN_DELTA,threshold_mode='abs',min_lr=1e-7)
    raise ValueError('Unknown scheduler')

def fit_candidate(model,rows,cfg,settings,limit=None,resume=False):
    train=[r for r in rows if r['split']=='train']
    validation=[r for r in rows if r['split']=='validation']
    optimizer=torch.optim.AdamW(model.parameters(),lr=LR,weight_decay=WEIGHT_DECAY)
    scheduler=schedule_for(optimizer)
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
        if history and history[-1]['stop']:break
        seed_all(SEED+epoch)
        log=dict(epoch=epoch+1,lr=optimizer.param_groups[0]['lr'])
        for name,train_mode,source in [('train',True,train),('validation',False,validation)]:
            loader=get_loader(source,epoch,True,cfg) if train_mode else validation_batches
            model.train(train_mode)
            if train_mode:log['unfrozen_blocks']=set_transfer(model,epoch+1,TRANSFER,FREEZE_EPOCHS,UNFREEZE_EVERY)
            optimizer.zero_grad(set_to_none=True)
            totals=np.zeros(4)
            count=correct=eligible=updates=0
            pos=neg=tp=tn=anchor_ok=0
            for j,pack in enumerate(tqdm(loader,desc=f'{epoch+1}/{EPOCHS} {name}',leave=False)):
                x,y,v,w=(t.to(DEVICE) for t in pack)
                with torch.set_grad_enabled(train_mode):
                    with torch.autocast(device_type=DEVICE.type,enabled=amp):
                        heads=model(x)
                    parts=components(heads,y,v,w,smoothing=LABEL_SMOOTHING if train_mode else 0.)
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
                anchor_ok+=int((heads[0][::2].detach().argmax(1)==y[::2]).sum())
                good=(w>0)&(v==1)
                bad=(w>0)&(v==0)&(y!=59)
                pred=heads[2].detach().flatten()>=0
                pos+=int(good.sum())
                neg+=int(bad.sum())
                tp+=int((pred&good).sum())
                tn+=int((~pred&bad).sum())
            if train_mode and not updates:raise RuntimeError('No optimizer step succeeded')
            log.update({name+'_'+k:float(val) for k,val in zip(['loss','ocr','validity','metric'],totals/count)})
            log.update({name+'_accuracy':correct/eligible,name+'_correct':correct,name+'_classified':eligible,
                        name+'_views':count})
            if train_mode:log['updates']=updates
            log[name+'_anchor_accuracy']=anchor_ok/(count//2)
            log[name+'_anchors']=count//2
            log[name+'_positive_n']=pos
            log[name+'_defect_n']=neg
            log[name+'_validity_sensitivity']=tp/pos if pos else None
            log[name+'_validity_specificity']=tn/neg if neg else None
        score=log['validation_loss']
        if SCHEDULER=='plateau':scheduler.step(score)
        else:scheduler.step()
        log['accuracy_gap']=log['train_anchor_accuracy']-log['validation_anchor_accuracy']
        log['loss_gap']=score-log['train_loss']
        log.update(stop_state([r['validation_loss'] for r in history]+[score],
                              MIN_EPOCHS,PATIENCE,MIN_DELTA,EARLY_STOPPING))
        log['seconds']=elapsed+time.perf_counter()-start
        history.append(log)
        if score<best:
            best=score
            save_torch(model.state_dict(),MODEL/'best_model.pt')
        save_torch(dict(run=key,history=history,best=best,weights=model.state_dict(),optimizer=optimizer.state_dict(),
                        scheduler=scheduler.state_dict(),scaler=scaler.state_dict()),last)
        pd.DataFrame(history).to_csv(REPORT/'training_history.csv',index=False)
        print(f"Epoch {epoch+1} • train {log['train_accuracy']:.3f}, validation {log['validation_accuracy']:.3f}, loss {score:.4f}")
    if len(history)==EPOCHS or history[-1]['stop']:
        save_torch(model.state_dict(),MODEL/'final_model.pt')
        model.load_state_dict(torch.load(MODEL/'best_model.pt',map_location='cpu',weights_only=True))
        model.eval()
        training_diagnostics(history)
    return history

def training_plots(history):
    frame=pd.DataFrame(history).set_index('epoch')
    fig,axes=plt.subplots(4,2,figsize=(13,14),layout='constrained')
    for ax,(title,cols) in zip(axes.flat,[
        ('Classification accuracy',['train_accuracy','validation_accuracy']),
        ('Multitask objective',['train_loss','validation_loss']),
        ('Training losses',['train_ocr','train_validity','train_metric']),
        ('Validation losses',['validation_ocr','validation_validity','validation_metric']),
        ('Generalization gaps',['accuracy_gap','loss_gap']),
        ('Learning rate',['lr']),
        ('Unaltered anchor accuracy',['train_anchor_accuracy','validation_anchor_accuracy']),
        ('Validation validity head at 0.5',['validation_validity_sensitivity','validation_validity_specificity'])]):
        frame[cols].astype(float).plot(ax=ax,marker='.' if SMOKE else None)
        ax.axvline(history[-1]['best_epoch'],ls='--',color='grey',lw=1)
        ax.set_title(title)
        ax.set_xlabel('Epoch')
    figure(REPORT/'training_curves.png')

def training_diagnostics(history):
    last=history[-1]
    frame=pd.DataFrame(history)
    best=history[last['best_epoch']-1]
    flags=[]
    tail=frame.tail(5)
    if len(history)>=10 and last['epoch']-best['epoch']>=5 and last['validation_loss']>best['validation_loss']+MIN_DELTA and last['train_loss']<best['train_loss']:
        flags.append('Possible overfitting. Training loss fell after the best epoch while validation loss rose.')
    if len(history)>=max(5,MIN_EPOCHS) and tail.train_anchor_accuracy.mean()<.70 and tail.validation_anchor_accuracy.mean()<.70:
        flags.append('Possible underfitting. Both five-epoch mean anchor accuracies are below 70%. Check supervision and capacity.')
    swing=float(frame.validation_loss.tail(10).diff().abs().max()) if len(history)>1 else None
    if len(history)>=10 and swing>.25*frame.validation_loss.tail(10).median():
        flags.append('Possible instability. A recent validation loss change exceeded 25% of the ten-epoch median.')
    status=dict(best_epoch=best['epoch'],last_epoch=last['epoch'],early_stopping_epoch=last['epoch'] if last['stop'] else None,
        reason='Validation loss improvement did not exceed min_delta within patience' if last['stop'] else 'Epoch cap reached',
        best_validation_loss=best['validation_loss'],last_validation_loss=last['validation_loss'],
        train_loss_at_best=best['train_loss'],last_train_loss=last['train_loss'],last_accuracy_gap=last['accuracy_gap'],
        tail_train_anchor=float(tail.train_anchor_accuracy.mean()),tail_validation_anchor=float(tail.validation_anchor_accuracy.mean()),
        max_recent_loss_step=swing,signals=flags or ['Insufficient evidence for a warning under the stated heuristics.'],
        note='Anchor gap uses training-mode online estimates vs evaluation-mode validation. Paired loss gap also reflects augmentations and smoothing.')
    dump(REPORT/'training_diagnostics.json',status)
    print(status)
