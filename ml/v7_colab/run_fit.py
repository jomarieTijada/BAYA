seed_all(SEED)
candidate=Candidate(PRETRAINED).to(DEVICE)
initial_backbone=state_digest(candidate.encoder)
settings=dict(protocol='baya-paired-v7.1',candidate=VARIANT,smoke=SMOKE,mode=MODE,seed=SEED,epochs=EPOCHS,
        effective_batch=32,micro=MICRO,pretrained=PRETRAINED,optimizer='AdamW',lr=LR,weight_decay=WEIGHT_DECAY,
        schedule='cosine',loss_weights=LOSS_WEIGHTS,raw_floor=OCR_CONFIDENCE_FLOOR,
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
    assert state_digest(candidate.encoder)!=initial_backbone
    del candidate
    candidate=Candidate(False).to(DEVICE)
history=fit_candidate(candidate,rows,cfg,settings,resume=SMOKE or RESUME)
assert len(history)==EPOCHS and all(r['updates']>0 for r in history)
training_plots(history)
print('Best epoch',1+int(np.argmin([r['validation_loss'] for r in history])))
