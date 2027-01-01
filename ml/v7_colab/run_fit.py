seed_all(SEED)
candidate=Candidate(PRETRAINED).to(DEVICE)
initial_backbone=state_digest(candidate.encoder)
settings=dict(protocol='baya-paired-v7.3-grouped',candidate=VARIANT,smoke=SMOKE,mode=MODE,seed=SEED,epochs=EPOCHS,
        effective_batch=32,micro=MICRO,pretrained=PRETRAINED,optimizer='AdamW',lr=LR,weight_decay=WEIGHT_DECAY,
        schedule=SCHEDULER,plateau_patience=PLATEAU_PATIENCE,loss_weights=LOSS_WEIGHTS,raw_floor=OCR_CONFIDENCE_FLOOR,
        dropout=DROPOUT,label_smoothing=LABEL_SMOOTHING,transfer=TRANSFER,freeze_epochs=FREEZE_EPOCHS,
        unfreeze_every=UNFREEZE_EVERY,early_stopping=EARLY_STOPPING,min_epochs=MIN_EPOCHS,patience=PATIENCE,
        min_delta=MIN_DELTA,run_cv=RUN_CV,cv_max_folds=CV_MAX_FOLDS,session_proxy=ALLOW_SESSION_CV,
        partition=split_hash,normalization=fingerprint(cfg),shared_code=SHARED_CODE,
        train_selection=fingerprint([r['id'] for r in rows if r['split']=='train']),
        backbone=initial_backbone,amp=MIXED_PRECISION,torch=str(torch.__version__),torchvision=str(torchvision.__version__),
        architecture=ARCH,checkpoint='First minimum validation multitask loss on deterministic paired views')
if RESUME and fingerprint(json.loads((REPORT/'run_config.json').read_bytes()))!=fingerprint(settings):
    raise ValueError("Configuration changed. Choose a new run.")
dump(REPORT/'run_config.json',settings)
if DEVICE.type=='cuda':torch.cuda.reset_peak_memory_stats()
if SMOKE and not RESUME:
    first=fit_candidate(candidate,rows,cfg,settings,limit=1)
    assert first[0]['updates']>0
    del candidate
    candidate=Candidate(False).to(DEVICE)
history=fit_candidate(candidate,rows,cfg,settings,resume=SMOKE or RESUME)
assert (len(history)==EPOCHS or history[-1]['stop']) and all(r['updates']>0 for r in history)
training_plots(history)
print('Best epoch',1+int(np.argmin([r['validation_loss'] for r in history])))
