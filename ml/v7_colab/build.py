"""Rebuild the two standalone notebooks from the audited local snapshot."""
import json,hashlib,ast,zipfile,sys
from pathlib import Path
import nbformat as nb
from ml.review.screen import display_name
src=Path(__file__).parent
out=src.parent/'notebooks'
temp=Path('tmp/v7-colab')
assets=Path('apps/mobile/public/assets/models/baybayin/v6-final')
hashes=json.loads(Path('apps/mobile/ml/bayaActiveModel.json').read_bytes())['sha256']
raw=json.loads((assets/'labels.json').read_bytes())
labels=raw['classes']
data=dict(LABELS=labels,DISPLAY=list(map(display_name,labels[:-1]))+['No Class'],MAP=raw['base_modifier_mapping'],
          SUPERVISION=json.loads((temp/'supervision.json').read_bytes()),V6_HASHES=hashes)
baseline=temp/'BAYA_V6_baseline.zip'
if not baseline.exists():
    with zipfile.ZipFile(baseline,'x',zipfile.ZIP_DEFLATED) as z:
        for name,digest in hashes.items():
            blob=(assets/name).read_bytes()
            assert hashlib.sha256(blob).hexdigest()==digest
            z.writestr(name,blob)

def source(name):
    return (src/(name+'.py')).read_text(encoding='utf8').strip()
shared='config data render edits batch network objective fit run_fit references geometry scoring metrics export compare flatgraph package charts initialize validation cross_validation'
digest=hashlib.sha256('\n'.join(map(source,shared.split())).encode()).hexdigest()

def build(b,write=True):
    v='B' if b else 'A'
    package='BAYA_V7B_Enhanced' if b else 'BAYA_V7A_Standard'
    name='BAYA_V7B_ResNet18_CBAM_SPP_SNN_MSSSIM_Chamfer' if b else 'BAYA_V7A_ResNet18_SNN_SSIM_Structural'
    scaffold=temp/'scaffold.ipynb'
    doc=nb.from_dict(json.loads(scaffold.read_bytes())) if scaffold.exists() else nb.v4.new_notebook()
    doc.nbformat_minor=5
    doc.cells=[]
    doc.metadata={'kernelspec':dict(name='python3',language='python',display_name='Python 3'),
                  'language_info':dict(name='python'),'colab':dict(name=name+'.ipynb'),'accelerator':'GPU'}
    def cell(text,code=False):
        text=text.strip()
        if code:ast.parse(text)
        c=(nb.v4.new_code_cell if code else nb.v4.new_markdown_cell)(text)
        c.id=f'v7{v.lower()}-{len(doc.cells):03d}'
        doc.cells.append(c)
    def section(title,desc):
        i=1+sum(c.cell_type=='markdown' for c in doc.cells)
        cell(('#' if i==1 else '##')+f' {i:02}. {title}\n\n'+desc)
    def code(*parts):cell('\n\n'.join(parts),True)

    section('Project introduction · '+package.replace('_',' '),"""Train and measure a Baybayin handwriting recognizer in a fresh Colab GPU runtime. Read section 04 before **Runtime → Run all**. Use the original BAYA_NEW_DATASETS.zip. No repository, earlier notebook, or trained V7 weights are needed. The default run completes 150 epochs. Set SMOKE=True for two short epochs with checkpoint recovery.

Use only private storage and data authorized for that environment. Keep the notebook outputs, run folder and model templates private. No application files are updated.""")
    section('Research objectives',"""Can a shared encoder recognize identity across pen widths and still reject structural damage? Compare validation admission on unchanged prompts against admission of controlled defects. Track unrelated drawings separately. A prompt is weak evidence. Only adjudicated examples establish reviewed validity.

The paired protocol freezes source partitions before rendering, calibrates on validation, and treats reused sessions as diagnostics. No independent unseen-writer accuracy is available from the supplied snapshot.""")
    section('Environment verification','Use a clean Python 3.10+ kernel with matching PyTorch and torchvision. Install only absent dependencies. The runtime checks compiled vision operations before loading data.')
    code("""import sys,os,subprocess,importlib.util
os.environ['CUBLAS_WORKSPACE_CONFIG']=':4096:8'
assert sys.version_info>=(3,10)
deps={'skimage':'scikit-image','sklearn':'scikit-learn','cv2':'opencv-python-headless','PIL':'Pillow',
      'numpy':'numpy','scipy':'scipy','pandas':'pandas','matplotlib':'matplotlib','tqdm':'tqdm','psutil':'psutil',
      'onnx':'onnx','onnxruntime':'onnxruntime','ai_edge_litert':'ai-edge-litert','flatbuffers':'flatbuffers','tflite':'tflite==2.18.0'}
missing=[p for m,p in deps.items() if importlib.util.find_spec(m) is None]
if missing:subprocess.check_call([sys.executable,'-m','pip','install','-q',*missing])
print(sys.version)""",source('config'))
    section('Imports and configuration',"""Edit the first cell below. Use the same SEED, MICRO, source files, mode and training options in both notebooks. Repeat both with a new seed to assess variability. For persistent checkpoints set USE_DRIVE=True. To recover, use the original parent, RUN_NAME and settings with RESUME=True. Supply paths to existing files or select missing files together at the Colab prompt.

EXTERNAL accepts BAYA_DATASETS_new_real.zip. BASELINE accepts the optional frozen BAYA_V6_baseline.zip. OTHER accepts a prior aggregate comparison_input.json or package. Leave all three empty for a standalone run. The next cell embeds the canonical manifest, anonymous review bindings and V6 checksums."""+(' Change ATTENTION_STAGES or USE_PYRAMID only for separate retraining runs.' if b else ''))
    init=source('initialize').split('# Environment overrides')
    code(init[0]+('\nATTENTION_STAGES=(2,3)\nUSE_PYRAMID=True' if b else ''))
    code(f"VARIANT='{v}'\nPACKAGE='{package}'\nSHARED_CODE='{digest}'\n"+
         '\n'.join(f"{k}=json.loads({json.dumps(value,separators=(',',':'))!r})" for k,value in data.items()))
    arch="""ARCH=dict(name='V7B' if tuple(ATTENTION_STAGES)==(2,3) and USE_PYRAMID else
          'V7B-stages'+(''.join(map(str,ATTENTION_STAGES)) or 'none')+('-pyramid' if USE_PYRAMID else '-avg'),
          encoder='ResNet18',attention=ATTENTION_STAGES,pyramid=USE_PYRAMID)""" if b else "ARCH=dict(name='V7A',encoder='ResNet18',pool='Global average')"
    bootstrap='# Environment overrides'+init[1]
    code(arch,bootstrap.replace('if SNAPSHOT:',"""missing_paths=[p for p in (PRIMARY,EXTERNAL,BASELINE,OTHER,SNAPSHOT) if p and not Path(p).is_file()]
if missing_paths and 'google.colab' in sys.modules:
    from google.colab import files
    print('Select these files together',missing_paths)
    files.upload()
if SNAPSHOT:"""),"RUN_TITLE=('SMOKE · ' if SMOKE else 'Research · ')+ARCH['name']")
    section('Dataset loading','Read nested ZIPs in memory, verify checksums and bind every PNG and vector manifest to the frozen review queue. Review changes require a refreshed local snapshot.')
    code(source('data'),"records,split_hash=load_sources(PRIMARY,EXTERNAL or None,SUPERVISION,MODE,REPORT,PRIVATE)")
    section('Dataset integrity audit','Quarantine takes precedence. Explicit rejection and unresolved ambiguity stay excluded. Curator approval and a single expert vote can raise the proxy weight. Reviewed mode requires genuine adjudication, verified groups and sufficient support. It intentionally stops on the embedded snapshot.')
    code("""inventory=json.loads((REPORT/'dataset_summary.json').read_bytes())
print({k:inventory[k] for k in ('original','retained','exclusions','kinds','verified_writers','per_split')})""")
    section('Canonical class mapping','Preserve the V6 class index. The four equivalent D/R readings share existing outputs. No Class is the final independent output.')
    code("""assert len(LABELS)==60 and LABELS[-1]=='no_class'
assert [DISPLAY[LABELS.index(k)] for k in ('da_ra','de_di','do_du','d')]==['DA/RA','DE/DI/RE/RI','DO/DU/RO/RU','D/R']
print(*DISPLAY)""")
    section('Writer-grouped splitting','Verified writer IDs take precedence over collection sessions. The exported split hashes cover original records before any derivatives. Keep the private manifest outside the candidate.')
    code("""if not SNAPSHOT:
    expected='6ce296ce95e50df221cd1b8d29e23578dee37758abed7ef3eea1906008047c49' if EXTERNAL else 'f57ab117e36d4d43a5a9c1bd256f9ae24e412b6205f2eb239e6c50d4d36a4c0d'
    assert split_hash==expected,split_hash
print(split_hash)""")
    section('Exploratory data analysis','Count source support by class and partition. Full inventory precedes the optional smoke subset. Section 16 draws galleries and training distributions after rendering.')
    code(source('validation'),"""if RUN_CV:
    planned=fold_plan(records,CV_MAX_FOLDS,ALLOW_SESSION_CV)
    print('Grouped development folds',len(planned),'· verified writers only' if all(
        r['writer'] for r in records if r['split'] in ('train','validation')) else '· session proxies, writer independence unknown')
records=[r for r in records if r['split'] in ('train','validation','diagnostic','external')]
print(pd.DataFrame(inventory['per_class_by_split']).to_string())""")
    section('Stroke thickness analysis','Estimate effective pen width and scale on training captures. Fit augmentation ranges from their distribution. A thin witness protects disconnected marks and holes.')
    code(source('render'))
    section('Handwriting geometry analysis','Restore physical aspect using the canvas dimensions before measuring extent. Preserve taps and every path. Structure estimates are noise sensitive, especially on small marks.')
    code("print('Training canvases, median width and height',np.median([(r['w'],r['h']) for r in records if r['split']=='train'],axis=0))")
    section('Image preprocessing','Fit widths and centroids on training captures only. Choose the width with the fewest changes in component and hole counts on training images, breaking ties toward the larger width. Record validation centroid accuracy for context only.')
    code(source('batch').split('class Pairs')[0],"rows=subset_rows(records)\ncfg=choose_render(rows,REPORT)\nprint(pd.DataFrame(cfg['paired']))")
    section('Stroke normalization','Use a 112 pixel longest span within a 160 square canvas. Convert ink to ImageNet-normalized RGB. Generate synthetic vector and raster fixtures for implementation checks.')
    code("rows=materialize(rows,cfg)\nprint(cfg['width'],cfg['augmentation'],Counter(r['usable'] for r in rows))")
    section('Data augmentation','Plan correlated views by original ID. Draw from measured ranges and check components and holes. Exclude unsafe views from positive supervision. Keep the unchanged anchor.')
    edits=source('edits').split('def _edit_modifier')
    code(edits[0])
    section('Negative sample generation','Mask uncertain structural edits. Clear synthetic defects train validity with reduced weight and masked identity. Independent noise trains the No Class output. Report paired evaluation alterations separately.')
    code('def _edit_modifier'+edits[1])
    section('Dataset and DataLoader creation','Each pair includes a real anchor. Other views include session alternatives, similar bases, alterations and unrelated controls. Use inverse counts only for appreciable imbalance. Keep validation deterministic.')
    code('class Pairs'+source('batch').split('class Pairs')[1],source('charts').split('def enhanced_charts')[0],
         "eda_charts(rows,cfg,REPORT,PRIVATE)\nfrom IPython.display import display,Image as Show\nfor path in sorted(FIG.glob('training_views_*.png')):display(Show(filename=str(path),width=720))")
    section('Model architecture',('[ResNet18](https://docs.pytorch.org/vision/stable/models/generated/torchvision.models.resnet18.html) starts with ImageNet weights. '+
        ('[CBAM](https://arxiv.org/abs/1807.06521) gates channels then locations after stages 2 and 3. [Spatial pyramid pooling](https://arxiv.org/abs/1406.4729) pools the projected 5×5 map into 1, 2 and 4 bins per axis before a 512-unit projection.' if b else 'Global average pooling turns the last feature map into 512 values. Three heads share the encoder.')))
    net=source('network')
    code((source('attention')+'\n\n'+net) if b else net.replace("        if VARIANT=='B':\n            add_enhancements(self)",''))
    section('Siamese learning','The same encoder maps each drawing to a unit vector of length 64. Pull the most distant eligible same-label view closer and penalize the nearest negative inside a unit margin. No Class never anchors a cluster.')
    section('Structural validity learning','A separate logit estimates structural correctness. A zero weight masks uncertain labels. Defects can retain genuine observed identity. Classification confidence alone cannot establish validity.')
    section('Loss functions','Minimize weighted cross-entropy, binary log loss and batch-hard contrastive loss. The squared distance of unit vectors equals two minus twice their dot product.')
    code(source('objective'))
    graph=source('flatgraph')
    if not b:
        graph=graph[:graph.index('    def join(')]+graph[graph.index('    src=tensor'):]
        graph=graph.replace("        if str(i) in model.after:\n            x=attend(x,model.after[str(i)])\n","")
        graph=graph[:graph.index('    if isinstance(model.pool')]+'    x=flatten(pool(x,5,5))\n'+graph[graph.index('    logits=fc'):]
    section('Training configuration','Check the fixed LiteRT graph on disposable weights. Apply weight decay once via AdamW. Dropout precedes the classifier and embedding projection during training only. Optional label smoothing affects training cross-entropy only. The validity head and inference graph stay unchanged. Choose cosine decay or a validation-loss plateau schedule. Gradual transfer opens layer 4 through layer 1, then the stem, keeping frozen batch statistics fixed.')
    code(graph,"""def check_operators():
    from tempfile import TemporaryDirectory
    with TemporaryDirectory() as folder,torch.inference_mode():
        path=Path(folder)/'probe.tflite'
        probe=Candidate(False).eval()
        ops=lower_fp32(probe,path)
        it=Interpreter(model_path=str(path),num_threads=2)
        it.allocate_tensors()
        x=batch_tensor([next(r['ink'] for r in rows if r['split']=='train')])
        it.set_tensor(it.get_input_details()[0]['index'],x.numpy())
        it.invoke()
        measured={t['name']:it.get_tensor(t['index']) for t in it.get_output_details()}
        for name,t in zip(('class_logits','embedding','validity_logit'),probe(x)):
            np.testing.assert_allclose(measured[name],t.numpy(),atol=.0002,rtol=.00001,equal_nan=False)
        del it
        print('Builtin operator check passed',ops)
check_operators()""")
    code(source('fit'))
    section('Model training','Use the first minimum unsmoothed validation multitask loss on fixed paired views. Patience counts from epoch one and resets on a drop greater than MIN_DELTA. Stopping is blocked through the first 29 epochs by default. The actual lowest loss selects the checkpoint even for smaller improvements. Stopping never uses training scores or held-out groups. Save the last epoch separately and restore the best weights automatically.')
    code(source('run_fit'))
    section('Training history','Dashed lines mark the best epoch. Accuracy gap is training minus validation on original pair anchors. Loss gap is validation minus training. Different training noise, smoothing and sampling affect both. Validity specificity measures recognizable defects and excludes unrelated controls. See training_diagnostics.json for measured warning signs, the stopping epoch and reason.')
    code("display(Show(filename=str(REPORT/'training_curves.png'),width=850))")
    section('Best checkpoint retrieval','Load only this run’s best validation weights for all remaining measurements.')
    code("candidate.load_state_dict(torch.load(MODEL/'best_model.pt',map_location='cpu',weights_only=True))\ncandidate.eval()\nprint('Parameters',sum(t.numel() for t in candidate.parameters()))")
    section('Reference template generation','Select a central training image then prefer distinct groups and diverse shapes. Use the same source images in both models. Only four per class ship in the candidate. Test six and eight where supported.')
    code(source('references'),(source('enhanced')+'\n\n' if b else '')+source('geometry'),
         "bank,sizes,reference_hash=make_bank(candidate,rows)\nprint(sizes,reference_hash)")
    section('SNN and SSIM evaluation','Map unit-vector distance d to 1 − d/2. Compute Gaussian SSIM only in windows touching foreground. Align entire references by bounded translation. Each fused score uses one reference throughout.'+(' Compare single scale and multiscale scores, distance agreement and two directions of centerline error.' if b else ''))
    code(source('scoring'),"cases,evaluation_hash=evaluation_cases(rows,cfg)\nprint(len(cases),evaluation_hash)")
    section('Line and curvature analysis','Trace skeleton chains in image coordinates. Smooth at two scales and wrap successive tangent differences. A robust scale based on median absolute deviation and a floor limits the influence of noisy features.')
    code("profiles=profile_bank([r for r in originals(rows,'train') if r['usable']],MODEL,REPORT,PRIVATE)\nassert len(profiles)==59")
    if b:code('def enhanced_charts'+source('charts').split('def enhanced_charts')[1],"enhanced_charts(candidate,rows,cfg,REPORT,PRIVATE)")
    section('Structural validation','Compute extra and missing ink, component, topology and curve scores. The optional V6 spatial comparator uses its frozen embeddings and original spatial limits on identical inputs. It does not reproduce all app-side guards.')
    code("""results=predict_cases(cases,candidate,bank,profiles)
if BASELINE:
    it6,indices6,bank6,p6=baseline_bundle(BASELINE)
    with zipfile.ZipFile(BASELINE) as z:
        bytes6=z.getinfo(next(k for k in V6_HASHES if k.endswith('.tflite'))).file_size
    rule6=dict(weights={'snn':.5,'ssim':.5},validity=p6['validity_threshold'],threshold=p6['threshold'],limits=p6['spatial_limits'])
    legacy_results=predict_cases(cases,None,bank6,{},lite=(it6,indices6))""")
    section('Threshold calibration','Fit one positive temperature by minimizing validation log loss on original inputs. Display softmax(logits / T) and compare calibration before and after. Fitting and measuring on validation can overstate calibration quality. The 0.80 raw gate remains unchanged. Choose reference fusion on validation only, penalizing structural admission twice as heavily as lost prompt admission.')
    code("confidence_fit=calibrate_confidence(results)\nrule,policies=calibrate(results)\nprint(rule)")
    section('Ablation study','Reuse fixed predictions and change only postprocessing. Compare reference counts under the four-reference policy.'+(' To isolate learned changes, rerun from scratch with ATTENTION_STAGES=() or USE_PYRAMID=False, one at a time. Use (2,) and (3,) for placement studies.' if b else ''))
    code(source('metrics'),"method_report(results,policies,sizes)")
    section('Per-class evaluation','Keep provisional, reviewed, synthetic and diagnostic strata distinct. Report class support and leave unavailable evidence empty. Writer intervals resample whole verified writers when at least five are present.')
    code("""frame=scored_frame(results,rule)
cohorts=summarize_metrics(frame,'')
performance_plots(frame)
if BASELINE:cohorts6=summarize_metrics(scored_frame(legacy_results,rule6),'V6_')
display(pd.DataFrame(cohorts)[['split','kind','n','top1','macro_f1','acceptance']])""")
    section('Robustness evaluation','Compare each alteration to its own original. Count acceptance gains and losses and measure embedding drift. Ambiguous edits remain descriptive. Smoke runs shorten the variation suite.')
    code("robustness(results,frame)")
    section('TFLite conversion','Export FP32 ONNX and a fixed [LiteRT builtin graph](https://ai.google.dev/edge/litert/models/ops_compatibility). Fold inference batch normalization into convolution. Convert NCHW to NHWC internally. The graph ends at the three neural heads.')
    code(source('export'),source('package'),"measured_peak=resource_peak()\nort,lite,indices=convert(candidate)")
    section('Numerical parity verification','Read actual [interpreter tensors](https://ai.google.dev/edge/litert/api_docs/python/tf/lite/Interpreter). Require per-head agreement within 0.0002 absolute plus 0.00001 relative tolerance, identical top labels and identical decisions on all probes. Check the acceptance counts for one-sided coverage.')
    code("""verification=parity(candidate,ort,lite,indices,cases,bank,profiles,rule)
model_times=benchmark(lite,indices,cases[0]['ink'])
if BASELINE:times6=benchmark(it6,indices6,cases[0]['ink'])""")
    section('Model and report export','Set OTHER in section 04 to include a matching earlier package or comparison_input.json. This step verifies the shared protocol, evaluation tensors, references and denominators before creating a ZIP. If a peer differs, correct OTHER or leave it empty and rerun this section before packaging.')
    code(source('cross_validation'),"cv_summary=run_folds(records,settings)")
    code(source('compare'),"comparison=compare_runs(comparison_source(),OTHER,REPORT)\narchive=package_run()")
    section('Final research findings','Inspect the validation trade-off alongside cohort sizes. Check limitations.md and the private error galleries before interpreting any improvement. For a manual Colab download use the Files pane and the printed ZIP path. The private folder stays separate.\n\nMethods credit includes [Scientific Agent Skills](https://doi.org/10.48550/arXiv.2609.00065) and [SSIM](https://ece.uwaterloo.ca/~z70wang/publications/ssim.pdf).'+(' The foreground [multiscale variant](https://www.cns.nyu.edu/pub/eero/wang03b.pdf) uses a reduced scale set.' if b else ''))
    code("print((REPORT/'architecture_comparison.md').read_text(encoding='utf8'))\nprint('Candidate archive',archive,'\\nPrivate diagnostics',PRIVATE)".replace("'\nPrivate","'\\nPrivate"))
    assert sum(c.cell_type=='markdown' for c in doc.cells)==36
    nb.validate(doc)
    if write:
        nb.write(doc,out/(name+'.ipynb'))
        print(name,len(doc.cells))
    return doc

if __name__=='__main__':
    for b in [False,True]:build(b)
