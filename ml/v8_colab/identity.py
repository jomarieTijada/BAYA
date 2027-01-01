import importlib.metadata
versions={d:importlib.metadata.version(d) for d in ['torch','torchvision','numpy','scipy','Pillow','scikit-image','scikit-learn','pandas','onnx','onnxruntime','ai-edge-litert','tflite','flatbuffers']}
versions.update(python=platform.python_version(),opencv=cv2.__version__)
identity=dict(build=BUILD,smoke=SMOKE,seed=SEED,folds=FOLDS,epochs=EPOCHS,patience=PATIENCE,
    learning_rate=LR,weight_decay=WEIGHT_DECAY,dropout=DROPOUT,pretrained=PRETRAINED,auxiliary=AUX_MODIFIER,
    focal=COMPARE_FOCAL,labels=LABELS,preprocessing=cfg,archives=sources,assignment=split_plan,
    companion=filehash(INPUT/COMPANION) if COMPANION else None,writer_digest=fingerprint(writers),versions=versions)
if RESUME and json.loads((RUN/'identity.json').read_bytes())!=identity:
    raise ValueError('Changed version, inputs, split or training settings. Use a fresh run name.')
dump(RUN/'identity.json',identity)
dump(REPORT/'environment.json',dict(versions=versions,device=str(DEVICE),amp=AMP,cuda=torch.version.cuda,
    accelerator=torch.cuda.get_device_name() if AMP else platform.machine()))
print('Locked manifest',fingerprint(identity))
