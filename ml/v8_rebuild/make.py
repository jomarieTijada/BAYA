"""Build BAYA_V8.ipynb from the supplied V8 source, excluding all prior outputs."""
from pathlib import Path
import ast,hashlib,json,sys
import nbformat as nf

here=Path(__file__).resolve().parent
source=Path(sys.argv[1]) if len(sys.argv)>1 else Path.home()/'Downloads/BAYA_V8_ResNet18_SNN_SSIM_RealNegatives.ipynb'
original=json.loads(source.read_bytes())
assert original['cells'][39]['id']=='3be08a9106b4'
target=here.parent/'notebooks'/'BAYA_V8.ipynb'
def part(name):return (here/(name+'.py')).read_text('utf8').strip()
def src(i):return ''.join(original['cells'][i]['source']).strip()
def sub(text,*pairs):
    for a,b in pairs:
        if a not in text:raise ValueError('Source drift at '+a[:110])
        text=text.replace(a,b)
    return text
def cut(text,start,end,repl):
    lo=text.index(start)
    return text[:lo]+repl+text[text.index(end,lo):]
cells=[]
flag='# TODO(verify against original V8 sections 17-22)'
tail=False
def add(text,md=False):
    if tail:text=(text+'\n\n<!-- '+flag+' -->' if md else flag+'\n'+text)
    if not md:ast.parse(text)
    c=(nf.v4.new_markdown_cell if md else nf.v4.new_code_cell)(text.strip())
    c.id=hashlib.sha256(text.encode()).hexdigest()[:12]
    cells.append(c)
def heading(i,label,body):add(f'## {i:02d}. {label}\n\n'+body,True)
def copy(i):add(src(i),original['cells'][i]['cell_type']=='markdown')

add("""# BAYA V8
### Real-negative handwriting recognition and structural validity
**59 Baybayin readings + No Class · ResNet-18 · 64-D Siamese embeddings · foreground SSIM · FP32**

**Manual start.** Select a GPU in Colab and choose **Runtime → Run all** when ready. Upload **New_datasets.zip**, **BAYA_INCORRECT_DATASETS.zip** and **BAYA_V8_inputs.zip** together in section 03. The first fourteen sections prepare the inputs and define the model. Sections 15–16 perform training. The results ZIP downloads in section 22. Runtime storage is temporary.

This clean build uses the supplied V8 notebook and the written reconstruction specification. The source file contains later cells, but their sequencing and contracts differ from this request. The final call in section 16 and sections 17–22 are explicitly marked for confirmation. All experimental flags default to off. The run identity includes the reconstruction revision to prevent accidental reuse of incompatible checkpoints.""",True)
copy(1)
heading(2,'Environment setup','Use Python 3.10+ and the installed PyTorch 2.4+ / torchvision pair. Only missing packages are installed. The optional FlatBuffer writer and LiteRT interpreter are checked separately. A missing wheel is reported explicitly.')
env=sub(src(3),("'psutil':'psutil',","'psutil':'psutil','threadpoolctl':'threadpoolctl',"),
        ("from ai_edge_litert.interpreter import Interpreter","import psutil, warnings\nassert tuple(map(int,torch.__version__.split('.')[:2])) >= (2,4)"),
        ("import sys,os,subprocess,importlib.util","import sys,os,subprocess,importlib.util,warnings"))
env=cut(env,'missing=[p','print(sys.version)',"""optional={'ai_edge_litert','flatbuffers','tflite'}
missing=[p for m,p in deps.items() if m not in optional and importlib.util.find_spec(m) is None]
if missing:subprocess.check_call([sys.executable,'-m','pip','install','-q',*missing])
for name in sorted(optional):
    if importlib.util.find_spec(name) is not None:continue
    try:subprocess.check_call([sys.executable,'-m','pip','install','-q',deps[name]])
    except subprocess.CalledProcessError:
        warnings.warn(f'{deps[name]} unavailable. If no wheel matches this Python, use a supported runtime or verify an unpinned version before export.')
""")
add(env)
heading(3,'Configuration and manual uploads','Full GPU training uses **up to 150 epochs per model**, patience 8, and three grouped folds. An interrupted run can resume only while its files are available. No cloud storage is mounted. Optional LINKS maps session ZIP hashes to verified writer keys.')
add(src(5)+"""
ALIASES={'r':'d','ra':'da_ra','re_ri':'de_di','ro_ru':'do_du'}
KNOWN=LABELS[:-1]
MODS=['none','above','below','virama','not_applicable']
assert len(DISPLAY)==len(LABELS)==60 and set(MAP)==set(LABELS)
assert MAP['no_class']==[None,'not_applicable'] and MAP['no_nu']==['n','below']
assert {k for k in KNOWN if MAP[k][1]=='not_applicable'}=={'a','e_i','o_u'}
assert {k for k in KNOWN if MAP[k][1]=='virama'}==set('b d g h k l m n ng p s t w y'.split())
""")
settings=sub(src(6),('EPOCHS = 50','EPOCHS = 150')) if 'EPOCHS = 50' in src(6) else src(6)
settings=sub(settings,('SMOKE = False',"""import re
# Experimental flags — leave False for strict V8 parity
USE_EARLY_STOP_EMA = False
UNIFIED_CONTRASTIVE_L2 = False
STRICT_REFLECT_BORDER = False
EXPERIMENTS=dict(ema=USE_EARLY_STOP_EMA,l2=UNIFIED_CONTRASTIVE_L2,reflect=STRICT_REFLECT_BORDER)
RECIPE='BAYA_V8_reconstruction_01'
SMOKE = False"""),
    ("if colab_files is not None and AUTO_RESUME and not RESUME:","if AUTO_RESUME and not RESUME:"),
    ("    base_name=RUN_NAME.removesuffix('_01')\n    number=1",r"""    suffix=re.search(r'_(\d{2})$',RUN_NAME)
    base_name=re.sub(r'_\d{2}$','',RUN_NAME)
    number=int(suffix.group(1)) if suffix else 1"""),
    ("and saved.get('smoke')==SMOKE:","and saved.get('smoke')==SMOKE and saved.get('recipe')==RECIPE and saved.get('options')==EXPERIMENTS:"),
    ("        for k,h in checks.items():","        if set(checks)!=set(z.namelist())-{'checks.json'}:raise ValueError('Incomplete companion manifest')\n        for k,h in checks.items():"),
    ("ALIASES={'r':'d','ra':'da_ra','re_ri':'de_di','ro_ru':'do_du'}\nKNOWN=LABELS[:-1]\n",""))
add(settings)
copy(7);copy(8)
add(sub(src(9),
    ("    rows=[]","    global raw_counts\n    raw_counts=Counter()\n    rows=[]"),
    ('                    if "metadata.json"', '                    raw_counts[cohort]+=len(attempts)\n                    if "metadata.json"'),
    ('                            def spill(u,v):','                            def spill(u,v):\n                                if not u.any() or not v.any():return 1.0'),
    ("    out=PRIVATE/'contact_sheets'","    max_per_class=max(Counter(r['target'] for r in rows).values(),default=0)\n    out=PRIVATE/'contact_sheets'"),
    ('21*112+42','math.ceil(max_per_class/5)*112+42')))
for i in range(10,16):copy(i)
add(sub(src(16),
    ('raw=dict(primary=4725,incorrect=1890)','raw=dict(raw_counts)'),
    ("    for key in ['group','session'", """    assert all(r['split']=='train' for r in rows if r['session'] in {f'incorrect_{i:02d}' for i in range(4)})
    for key in ['group','session'"""),
    ("versions={d:importlib.metadata.version(d) for d in", """def package_version(name):
    try:return importlib.metadata.version(name)
    except importlib.metadata.PackageNotFoundError:return None
versions={d:package_version(d) for d in"""),
    ("'flatbuffers']}","'flatbuffers','threadpoolctl','psutil']}"),
    ('identity=dict(build=BUILD,','identity=dict(build=BUILD,recipe=RECIPE,options=EXPERIMENTS,'),
    ("dump(RUN/'identity.json',identity)","if not RESUME:dump(RUN/'identity.json',identity)")))
for i in (17,18,19):copy(i)
add(sub(src(20),('    direction=p[k+4]-p[k-4]','    direction=p[k+4]-p[k-4]\n    if np.linalg.norm(direction)<=1e-12:return')))
copy(21);copy(22)
blur="cv2.GaussianBlur(u,(11,11),1.5)"
blur_option="(cv2.GaussianBlur(u,(11,11),1.5,borderType=cv2.BORDER_REFLECT) if STRICT_REFLECT_BORDER else "+blur+")"
add(sub(src(23),(blur,blur_option)))
for i in range(24,29):copy(i)
add(sub(src(29),("MODS=['none','above','below','virama','not_applicable']\n",""),("    pull=d.masked_fill","    pull=(d.sqrt() if UNIFIED_CONTRASTIVE_L2 else d).masked_fill")))
copy(30)
add(sub(src(31),("""    selected=cond[sample,prompts[sample]]
    loss+=.3*(F.binary_cross_entropy_with_logits(selected,target[sample],reduction='none')*importance[sample]).mean()""","""    if sample:
        selected=cond[sample,prompts[sample]]
        errors=F.binary_cross_entropy_with_logits(selected,target[sample],reduction='none')
        # Normalize by the sum of importance weights, as specified for weighted_mean.
        loss+=.30*(errors*importance[sample]).sum()/importance[sample].sum().clamp_min(.001)"""),
    ("        loss+=.15*F.cross_entropy(aux(z),target,ignore_index=-100)","        if (target>=0).any():loss+=.15*F.cross_entropy(aux(z),target,ignore_index=-100)")))
copy(32)
fit=src(33)
fit=sub(fit,("    scaler=torch.amp.GradScaler", """    if USE_EARLY_STOP_EMA:
        warm=min(3,EPOCHS-1)
        if warm:
            sched=torch.optim.lr_scheduler.SequentialLR(opt,[
                torch.optim.lr_scheduler.LinearLR(opt,start_factor=1/3,total_iters=warm),
                torch.optim.lr_scheduler.CosineAnnealingLR(opt,T_max=EPOCHS-warm)],milestones=[warm])
    scaler=torch.amp.GradScaler"""),
    ("        history.append(log)\n        if log['quality']>best+1e-5:\n            best=log['quality'];wait=0", """        selection=log['quality']
        if USE_EARLY_STOP_EMA:
            # A span-3 EMA has alpha 2/(3+1). Keep the raw series too.
            for key in ['quality','far']:
                log[key+'_ema']=.5*(log[key]+history[-1][key+'_ema']) if history else log[key]
            selection=log['quality_ema']
        history.append(log)
        if selection>best+1e-5:
            best=selection;wait=0"""),
    ("    plt.tight_layout();plt.savefig(REPORT/(tag+'_learning.png'));plt.close()","    plt.tight_layout();figure(REPORT/(tag+'_learning.png'))"))
restore=fit[fit.index("        s=torch.load(latest"):fit.index("        del s")]
fit=cut(fit,'        s=torch.load(latest','    if history:',"        history,best,wait=load_resume(latest,net,conditional,aux,opt,sched,scaler)\n")
import textwrap
fit="def load_resume(latest,net,conditional,aux,opt,sched,scaler):\n"+textwrap.indent(textwrap.dedent(restore),'    ')+"    return history,best,wait\n\n"+fit
add(fit)
add(sub(src(34),("    positive=[r for r in train", "    positive=[dict(r) for r in train")))
for i in (35,36,37,38):copy(i)
add("""# TODO(verify against original V8 cell 3be08a9106b4)
baseline, stats, marks, refs, trial_results = train_plan(train, val)
val_controls = controls(val, include_variants=True)
print('Validation probes',Counter(c['category'] for c in val_controls))""")
cells[-1].id='3be08a9106b4'
tail=True

# Sections 17–22 of the generator. Every generated cell is marked for reconciliation.
heading(17,'Validation calibration and candidate selection',"""Reconstructed from the supplied scoring functions. Compare B, C and the enabled focal and auxiliary trials on the same development controls. D and E add gates to C. F combines the chosen local and global gates with coherent per-template scores. The temperature changes reported confidence only. The raw OCR floor remains 0.80.

The validation grid, utility and small complexity penalty are provisional choices. Freeze the winner, exact reference bank, preprocessing identity and thresholds before test access. Missing independent labels limit the interpretation of acceptance and rejection rates.""")
add(src(41))
metrics=sub(src(42),("    for avg in ('macro','weighted'):", """    result['slices']={k:rates(eligible[eligible.category==k]) for k in
                      ['real_correct','real_incorrect','wrong_target','unknown','ambiguous']}
    result['slices']['capture_ineligible']=rates(raw[~raw.included])
    result['slices']['capture_eligible']=rates(eligible)
    result['generated_slices']={k:rates(a) for k,a in frame[frame.review=='generated'].groupby('category')}
    result['slices']['wrong_target_with_substitutions']=rates(frame[(frame.category=='wrong_target')&frame.included])
    for avg in ('macro','weighted'):"""),
    ("('category',frame)","('category',frame[frame.included])"))
add(metrics)
trials=src(44).split('frozen,ablation=experiments(')[0].strip()
trials=sub(trials,("    freeze=MODEL/'frozen_candidate.json'", """    champion=restore(winner)
    bank=reference_bank(champion,refs,save=True)
    frozen.update(bank_hash=filehash(MODEL/'reference_embeddings.json'),profiles_hash=fingerprint([stats,marks]))
    freeze=MODEL/'frozen_candidate.json'"""),
    ('    return frozen,reports','    return frozen,reports,champion,bank'))
add(trials)
add('frozen,ablation,model,bank=experiments(val_controls,baseline,stats,marks,refs,trial_results)')
heading(18,'Frozen held-out evaluation','Compare the frozen winner and V7A on identical cases once. The report separates real capture-eligible cases, excluded attempts, generated controls, wrong targets and unknowns. Missing denominators are null. Smoke mode never opens the test. Reruns of the same lock reuse the completed report.')
add(part('frozen_eval'))
heading(19,'Host costs and latency','Measure single-image and 32-image PyTorch latency, synchronized on CUDA. Report process resident memory and paired region timings from the validation population. These timings cannot establish phone performance.')
add(part('cost'))
heading(20,'FP32 ONNX and TFLite export','The ONNX graph uses opset 17 with one fixed NCHW image and three named outputs. The existing fixed-architecture FlatBuffer writer builds the FP32 TFLite graph. LiteRT only runs that graph. Missing tooling yields an explicit ONNX-only status. Incorrect conversions stop packaging.')
lower=src(48)
lower=lower[lower.index('def lower_fp32'):lower.index('def convert(')]+lower[lower.index('def benchmark('):]
lower=sub(lower,('def lower_fp32(model,path):','def lower_fp32(model,path):\n    import flatbuffers,tflite as schema'),
          ('class_logits','logits'),('validity_logit','validity'))
add(lower)
add(part('convert'))
runtime=ast.literal_eval(ast.parse(src(50)).body[-1].value)
runtime=sub(runtime,(blur,blur_option))
add("RUNTIME_SOURCE='STRICT_REFLECT_BORDER='+repr(STRICT_REFLECT_BORDER)+'\\n'+"+repr(runtime))
heading(21,'Validation parity and artifact integrity','Use one eligible validation attempt per class per cohort. Check PyTorch against ONNX Runtime and, if available, LiteRT. Absolute tolerance is 0.0002 with a relative term of 0.00001. Reload all serialized profiles and templates, check the policy independently and hash each model file.')
export=sub(src(52),('class_logits','logits'),('validity_logit','validity'),
    ('geometry_floors=_GEOM_FLOORS,','geometry_floors=_GEOM_FLOORS,strict_reflect_border=STRICT_REFLECT_BORDER,'),
    ("    assert list(indices)==names and lite.get_input_details()[0]['name']==ort.get_inputs()[0].name=='image'", """    assert all(c['split']=='validation' for c in cases)
    assert ort.get_inputs()[0].name=='image'
    if lite is not None:assert list(indices)==names and lite.get_input_details()[0]['name']=='image'"""),
    ("    errors={k:np.zeros(3) for k in ['onnx','tflite']}","    errors={'onnx':np.zeros(3)}\n    if lite is not None:errors['tflite']=np.zeros(3)"),
    ("""        test=lite_heads(lite,indices,c['ink'])
        for engine,heads in [('onnx',[v[0] for v in ort.run(None,{'image':x.numpy()})]),('tflite',test)]:""",
     """        engines={'onnx':[v[0] for v in ort.run(None,{'image':x.numpy()})]}
        if lite is not None:engines['tflite']=lite_heads(lite,indices,c['ink'])
        test=engines.get('tflite',engines['onnx'])
        for engine,heads in engines.items():"""),
    ("        model_bytes=(MODEL/'model.tflite').stat().st_size,external_median_ms=np.median(cost),**benchmark(lite,indices,probes[0]['ink']))",
     """        model_bytes=(MODEL/'model.tflite').stat().st_size if lite is not None else None,
        external_median_ms=np.median(cost),tflite_checked=lite is not None,partition='validation',
        **(benchmark(lite,indices,probes[0]['ink']) if lite is not None else {}))"""))
add(export)
add(part('manifest'))
heading(22,'Results archive and download','Verify the archive against its SHA-256 list. Only model artifacts, reports, run metadata and the guide are included. Private resume checkpoints, contact sheets and the review queue stay out of the ZIP. The package still contains handwriting references and pseudonymous manifests. Keep it private. Rerun the separate download cell to retry.')
package=sub(src(55),("status=dict(run=RUN_NAME,", "status=dict(run=RUN_NAME,tflite_verified=verified['tflite_checked'],"),
    ("    (RUN/'README.md').write_text", """    if not verified['tflite_checked']:
        status['recommendation']='ONNX ONLY. No TFLite verification or mobile release.'
        dump(RUN/'RELEASE_STATUS.json',status)
    (RUN/'README.md').write_text"""),
    ("required='model.tflite model.onnx","required='model.onnx"),
    ("    assert all((MODEL/k).is_file() for k in required.split())","    if verified['tflite_checked']:required+=' model.tflite'\n    assert all((MODEL/k).is_file() for k in required.split())"),
    ("filename=RUN/('BAYA_V8_'+RUN_NAME+('_SMOKE' if SMOKE else '_RESEARCH')+'.zip')","filename=RUN/f'BAYA_V8_{RUN_NAME}.zip'"),
    )
add(package)
add("""#@title Download results ZIP
print('Verified ZIP',archive_path.resolve())
if AUTO_DOWNLOAD and colab_files is not None:
    from google.colab import files
    try:
        files.download(str(archive_path.resolve()))
    except Exception as error:
        print('Download did not start.',error)
        print('Retry this cell or download the ZIP from the Colab Files panel.')""")
book=nf.v4.new_notebook(cells=cells,metadata=dict(accelerator='GPU',colab=dict(name='BAYA_V8.ipynb',gpuType='T4',provenance=[]),
    kernelspec=dict(name='python3',display_name='Python 3',language='python'),language_info=dict(name='python',version='3.10')))
book.nbformat_minor=5
nf.validate(book)
assert len(set(c.id for c in book.cells))==len(book.cells)
nf.write(book,target)
print(target,len(cells),'cells',sum(c.cell_type=='code' for c in cells),'code cells')
