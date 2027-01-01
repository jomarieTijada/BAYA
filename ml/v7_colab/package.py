def resource_peak():
    if DEVICE.type=='cuda':return torch.cuda.max_memory_allocated()
    if sys.platform=='win32':
        import psutil
        return psutil.Process().memory_info().peak_wset
    import resource
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss*(1 if sys.platform=='darwin' else 1024)

def comparison_source():
    protocol={k:v for k,v in settings.items() if k not in ('candidate','architecture')}
    if cv_summary:
        protocol['folds']=fingerprint(cv_summary['evidence'])
        protocol['grouping']=cv_summary['grouping']
    experiments=[dict(name=ARCH['name'],parameters=sum(x.numel() for x in candidate.parameters()),
                      model_bytes=(MODEL/'model.tflite').stat().st_size,seconds=history[-1]['seconds'],
                      peak_memory_bytes=measured_peak,cohorts=cohorts,**model_times)]
    if cv_summary:experiments[0]['cv']=cv_summary['summary']
    if BASELINE:
        experiments.append(dict(name='V6 spatial',parameters=None,model_bytes=bytes6,seconds=None,
                                peak_memory_bytes=None,cohorts=cohorts6,**times6))
    return dict(protocol=protocol,evaluation_sha256=evaluation_hash,reference_sha256=reference_hash,experiments=experiments)

def package_run():
    if not verification['verified']:raise RuntimeError('Verification required')
    dump(MODEL/'labels.json',dict(classes=LABELS,display=DISPLAY,base_modifier_mapping=MAP))
    dump(MODEL/'preprocessing.json',dict(**cfg,input_transform='Replicate (1 - ink/255) in RGB, subtract [.485,.456,.406] then divide by [.229,.224,.225].',
        capture='Normalized coordinates [0,1]. At least three distinct points (step >=.002), <=4000 total. Travel >=.07 and extent >=10% of short side. Raster requires >=10 ink pixels above 30.'))
    fixture=REPORT/'preprocessing_fixtures'
    shapes=[prepare_shape(np.asarray(Image.open(fixture/(k+'_output.png')))) for k in ('tap','cross','raster')]
    dump(fixture/'geometry.json',dict(profile_index=0,order=['tap','cross','raster'],
         features=[s['features'] for s in shapes],against_first=[compare_shape(s,shapes[0],0,profiles) for s in shapes]))
    dump(MODEL/'RELEASE_STATUS.json',dict(id=ARCH['name']+'-'+RUN_NAME,smoke=SMOKE,
        deployment_allowed=False,approved=False,status='Smoke only' if SMOKE else 'Development research only'))
    dump(MODEL/'frozen_candidate.json',dict(architecture=ARCH,configuration=settings,
         best_epoch=history[-1]['best_epoch'],comparison=comparison['recommendation'],
         candidate_only=True,independent_testing_performed=False,
         instructions='Select one frozen candidate using development evidence. Record its manifest digest before independent testing. Do not tune against final writers.',
         assets={p.relative_to(MODEL).as_posix():filehash(p) for p in sorted(MODEL.rglob('*'))
                 if p.is_file() and p.name not in ('SHA256SUMS.json','frozen_candidate.json','README.md')}))
    text=RUN_TITLE+'\n\n'+"""This is a research candidate. Keep the templates and embeddings private. The model takes a fixed RGB tensor and produces three heads. Read model_contract.json, preprocessing.json, structural_feature_config.json and similarity_policy.json together. Implement external scoring separately and verify the synthetic fixtures before integration.

The recorded source may contain repeated writers across sessions. Prompt matches are provisional. Supervision weights are assumptions. Human adjudication and genuinely new writer evidence are required for release. Synthetic defects may be implausible or identity changing. Ambiguous cases have no binary truth. The diagnostic sessions and previously reused holdout cannot establish independent generalization. Calibration and method selection reuse validation, so validation performance can be optimistic.

V6 spatial, when included, uses frozen V6 weights, references and spatial gates on the shared candidate inputs. This does not emulate every application guard. LiteRT timings cover 50 warmed batch-one CPU invocations using two threads. Reference timings cover the computed feature bundle per comparison and omit query preparation. A mobile benchmark is still required. Peak memory is CUDA training allocation or process high-water memory on CPU. Training time includes validation and prior checkpoint writes. Timing comparisons depend on hardware.

The model folder contains best and final PyTorch state dictionaries. ONNX and LiteRT use the best epoch. Hashes are relative to this package and omit the hash manifest itself. No release or production change is authorized.
"""
    text+='\n## Reviewed objectives\n\n'+objectives(cohorts)+'\n'
    text+='\nTraining uses one AdamW decay term. The best validation weights were restored before calibration. The temperature file governs displayed confidence. Raw confidence controls the OCR floor. No independent final test was run.\n'
    if cv_summary:text+='\nGrouped development evaluation used '+cv_summary['grouping']+'. '+cv_summary['interpretation']+'\n'
    print(objectives(cohorts))
    (MODEL/'README.md').write_text('# '+text,encoding='utf8')
    (REPORT/'limitations.md').write_text('# '+text,encoding='utf8')
    dump(REPORT/'environment.json',dict(python=sys.version,platform=platform.platform(),device=str(DEVICE),
         hardware=torch.cuda.get_device_name(0) if DEVICE.type=='cuda' else platform.processor(),
         numpy=np.__version__,opencv=cv2.__version__,onnxruntime=onnxruntime.__version__,sklearn=sklearn.__version__))
    manifest=MODEL/'SHA256SUMS.json'
    dump(manifest,{p.relative_to(ROOT).as_posix():filehash(p) for p in sorted(ROOT.rglob('*')) if p.is_file() and p!=manifest})
    archive=RUN/(PACKAGE+'_'+RUN_NAME+'.zip')
    with zipfile.ZipFile(archive,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=1) as z:
        for p in sorted(ROOT.rglob('*')):
            if p.is_file():z.write(p,p.relative_to(RUN).as_posix())
    with zipfile.ZipFile(archive) as z:
        if z.testzip() is not None:raise IOError('Archive integrity failed')
    print(archive,filehash(archive))
    if AUTO_DOWNLOAD:
        from google.colab import files
        files.download(str(archive))
    return archive
