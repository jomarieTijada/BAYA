"""Assemble a standalone, unexecuted Colab notebook. Run from the repository root."""
from .base import *
import nbformat as nf
import hashlib

filename=docs/'BAYA_V8_ResNet18_SNN_SSIM_RealNegatives.ipynb'
cells=[]
def add(kind,body):
    body=body.strip()
    if kind=='code':compile(body,'cell','exec')
    c=getattr(nf.v4,'new_'+kind+'_cell')(body)
    c.id=hashlib.sha256(body.encode()).hexdigest()[:12]
    cells.append(c)
def md(text):add('markdown',text)
def code(text):add('code',text)
def section(n,title,text):md(f'## {n:02d}. {title}\n\n'+text)
def split(source,start):
    at=source.index('def '+start+'(')
    return source[:at],source[at:]

audit,labels=split(part('audit'),'bind_reviews')
sampling,objective=split(part('learn'),'objective')
objective,fit=split(objective,'fit_check')
folds,plan=split(part('pipeline'),'train_plan')
plan,matching=split(plan,'modifier_gate')
experiments,holdout=split(part('experiments'),'holdout')
verify,package=split(part('export'),'package_run')
runtime='\n\n'.join(['import hashlib, math, time\nfrom collections import defaultdict\nfrom scipy.special import softmax, expit\nsha=lambda b:hashlib.sha256(b).hexdigest()',
        render,geometry.replace('import matplotlib.pyplot as plt',''),defs(27,'_edit_resample'),
        split(part('features'),'audit_modifiers')[0],part('features')[part('features').index('def extra_features'):],
        split(matching,'measure')[0],split(matching,'decision')[1],part('runtime')])
compile(runtime,'reference_runtime.py','exec')
build=hashlib.sha256((''.join(p.read_text('utf8') for p in sorted(here.glob('*.py')) if p.stem not in ('prepare','verify','diagnostic','audit_v7'))+(here/'guide.md').read_text('utf8')+source.read_text('utf8')+config).encode()).hexdigest()
md("""# BAYA V8
### Real-negative handwriting recognition and structural validity
**59 Baybayin classes · ResNet-18 · Siamese embeddings · foreground SSIM · on-device FP32**

**Click Runtime → Run all.** Select **New_datasets.zip**, **BAYA_INCORRECT_DATASETS.zip** and **BAYA_V8_inputs.zip** from your computer when prompted. Full GPU training is enabled. The results ZIP downloads automatically after verification.

If Colab assigns a CPU, choose **Runtime → Change runtime type → GPU**, save and run all again. Watch training in sections 15 and 16. Keep the runtime active until the download finishes. Uploads and checkpoints are temporary. A runtime reset can erase them. To download the results again, rerun only the **Download results ZIP** cell in section 22.""")
section(1,'Project objectives',"""Identify the observed character without the prompt. Check its structure and target independently. Only acceptance earns credit. All D/R forms use the shared outputs. Treat the 98% recognition, 95% acceptance and 95% rejection targets as research questions.

**V7A evidence.** Its OCR softmax has a separate 0.80 gate. The validity cutoff is 0.70. Four references compete on an equal-weight mean of SNN, foreground SSIM, spatial agreement, topology and curvature with a 0.64 floor. Original training had no supplied real-negative cohort. In a local exploratory replay of the first four incorrect sessions, 1,034 of 1,180 met vector capture requirements. Of those, 755 predicted the prompt, 646 also cleared confidence, 406 also cleared validity and 373 passed fusion. Among passes, 316 had raw confidence ≥0.99 and 34 fell below the similarity floor without the embedding contribution. These counts measure behavior on intended errors. The correctness of those drawings is unconfirmed. These sessions stay out of the final test.

**Hypotheses.** Test realistic validity supervision, same-family mining, separate mark checks, local structure and coherent reference scoring. Retain the existing capture contract and control the cost of changing the mobile graph. No separate Gemini analysis was available for attribution. Observed failures alone cannot establish the effect of any proposed remedy.""")
section(2,'Environment setup','Keep the installed PyTorch and torchvision pair. Install missing analysis and export dependencies only. PyTorch 2.4+ is required for the mixed precision interface. No TensorFlow install is needed.')
code(env+"\nassert hasattr(torch.amp,'GradScaler'), 'Use a current Colab PyTorch runtime'\nprint(torch.__version__,torchvision.__version__)")
section(3,'Configuration',"""No settings to change. Look for **GPU connected** and **FULL TRAINING** below. Training uses up to 50 epochs per model, three grouped development folds and the full comparison. Choose all three ZIP files in the upload dialog.""")
code(config.split('#@title')[0]+"\nBUILD="+repr(build))
code(part('settings'))
section(4,'Dataset extraction','Read both archives in memory. Check the original 63-label inventory per session, then exclude the four redundant R aliases. Bind content hashes before using review evidence. Renderer helpers are defined here because extraction also verifies raster consistency.')
code(render)
code(audit)
code('rows,sources,sessions=read_sources()')
section(5,'Dataset auditing','Screen every retained attempt. Keep unreadable or ineligible rows in the manifest. Quarantine exact copies and high-overlap near copies. Review lower-overlap candidates, clipping and unusual geometry visually. Section 10 adds mark flags and writes 59 private session-by-class sheets.')
code("near_count=nearby(rows)\nprint('Near pairs',near_count,'retained',Counter(r['cohort'] for r in rows))")
section(6,'Label preparation',"""Target, observed identity, global validity, prompt correctness, defect, review and confidence are separate. Adjudicated cases supply actual observations, including valid alternative readings. Conflicting or ambiguous cases are masked. OCR uses −100 and validity uses −1 for missing labels. A curator vote records a decision about the prompt. It does not certify global invalidity or an OCR identity.

In provisional training, positive intent is a discounted proxy. Incorrect intent supplies a weak prompt miss. Only supported structural outliers receive a weak negative validity target, after partitioning. Real No Class supervision requires a verified unrelated drawing. Generated noise is tracked separately.""")
code(labels+'\nbind_reviews(rows)')
section(7,'Group-aware splitting','Group each nested ZIP and all verified writer links. Derive the test eligibility of previous V7A sessions from the checked companion. Reserve separate validation and final groups from both archives. Prefer the historical V7A validation sessions. Check the resulting manifest for overlap if writer links force a different grouping. Its previous diagnostic split is historical data, so a fresh external cohort is still needed.')
code(part('split')+'\nsplit_plan=partition(rows)\n'+part('identity'))
section(8,'Stroke preprocessing','Use the original canvas aspect and center the bounding box without stretching. Preserve small strokes. Compare thin and canonical renders for lost components and holes. Raster fallback uses a skeleton distance transform with a graph guard. Check invariance to path reversal, order, canvas scale and offset without silently repairing a broken character.')
code("""probe=next(r for r in rows if r['usable'])
physical=_physical(probe)
repeat=_canonical([p[::-1]*2+17 for p in physical[::-1]],cfg)
assert np.array_equal(probe['ink'],repeat)
assert batch_tensor([repeat]).shape==(1,3,160,160)
print('Input contract',cfg['input_transform'])""")
section(9,'Augmentation','Training jitter, slant, scale, thickness and pen-lift variations must survive topology checks. Structural edits are subordinate to real negatives. Use a training-only centroid veto and conservative edit checks. Keep ambiguous edits as stress cases and keep every derivative with its source.')
code(augment)
section(10,'Structural feature extraction','Use skeleton paths, branch positions, endpoints, junctions, loops and two smoothing scales. Compare local turning and reversal evidence in addition to global profiles. Raster mark evidence and vector intersections are independent of the requested character. All automated flags are review cues. Report the cost of extra SSIM regions, Chamfer, distance maps and centerline tails per pair on this host.')
code(geometry)
code(part('features'))
code("""audit_modifiers(rows)
audit_summary=audit_reports(rows)
dev=[r for r in rows if r['split']!='test']
train=[dict(r) for r in dev if r['split']=='train']
val=[r for r in dev if r['split']=='validation']
print('Review materials',PRIVATE)""")
section(11,'Model architecture','Preserve the production input and ResNet-18 graph. The 60-way classifier, normalized 64-vector and validity logit all consume the same image features. A prompt compatibility loss and optional modifier classifier shape the embedding during training only.')
code(arch)
code(forward)
section(12,'Siamese learning','Draw positive pairs from distinct groups. Contrast different readings and supported malformed examples. Prioritize V7A passes, confidence, template proximity, same-base alternatives and target-matched structural negatives only in training. Missing global labels cannot create negative metric pairs.')
code(sampling)
section(13,'Real-negative validity learning','Combine masked cross-entropy, class-balanced validity loss, batch-hard contrastive loss and auxiliary prompt supervision. Explicitly train counterfactual prompts without flipping the global label. Compare focal loss and auxiliary modifier learning separately in full mode.')
code(objective)
section(14,'Model training','Fit AdamW with cosine decay, dropout, gradient clipping, optional CUDA AMP, epoch checkpoints and early stopping on a composite validation score. The learning log tracks the composite training objective and a separate validation NLL plus proxy BCE. Early FAR and FRR use the neural gates. The complete policy is measured later.')
code(fit)
code(part('profiles'))
section(15,'Cross-validation','In full mode, try three stratified group folds inside development. Use fresh profiles, initial weights and proxies per fold. Avoid the original teacher in these folds. This estimates the neural stage with early stopping and does not supply the final test estimate. The smoke path skips CV.')
code(folds+'\ncv_results=cv_run(dev)')
section(16,'Reference selection','Build robust per-class training profiles and four training references using a medoid and diversity criterion. Require complete configuration across all 59 classes. Run B, C and the configured training controls. Restore the best state for reference embeddings. Construct all sibling-prompt substitutions in validation.')
code(plan)
code("""baseline,profiles,marks,refs,trials=train_plan(train,val)
v_cases=controls(val,True)
print('Validation probes',Counter(c['category'] for c in v_cases))""")
section(17,'Calibration','Keep the raw 0.80 gate. Report temperature-scaled probabilities separately. Validate global cutoffs, local limits and two weight sets on eligible real draws. Optimize a balance of the worse rate and the mean of acceptance and rejection. No class-specific tuning. Structural or modifier vetoes cannot be canceled by strong OCR or SNN.')
code(matching)
code(defs(17,'temperature_fit')+'\n'+part('metrics'))
section(18,'Ablation experiments',"""| Arm | Change |
|---|---|
| A | Original V7A checkpoint, references, profiles and thresholds |
| B | V7A graph with real supervision and V8 training objectives |
| C | B plus improved mining |
| D | C plus the independent mark gate |
| E | D plus topology and line gates |
| F | E plus validation-selected local and similarity policy |

Use matched cases. D and E share C weights. F_B, F_C and optional F variants compare training under the complete final policy. Penalize additional training complexity slightly when choosing between close results. All variants share the inference graph. Freeze selection before opening the test. A smoke ranking has no scientific meaning.""")
code(experiments+'\nfrozen,ablation=experiments(v_cases,baseline,profiles,marks,refs,trials)')
section(19,'Independent evaluation','In full mode only, compare the frozen candidate and A on the same reserved cases. Report eligible and end-to-end denominators separately, including provisional, independent, ambiguous and generated slices. Group bootstrap intervals are unavailable with only one group. Inspect all class failures. In smoke mode the reported probes come from validation.')
code(holdout+'\nmodel,bank,cases,values,reports=holdout(rows,frozen,baseline,profiles,marks,refs,v_cases)')
section(20,'TFLite conversion','Lower the fixed graph to FP32 TFLite built-in operators. Export ONNX opset 17 and inspect tensor metadata in both runtimes. Serialize the actual reference implementation used for parity checks.')
code(lower)
code('ort,lite,indices=convert(model)')
code('#@title Portable reference implementation for the offline bundle\nRUNTIME_SOURCE='+repr(runtime))
section(21,'Export verification','For each class check one eligible drawing from each real stream. Reload serialized profiles and templates. Require numerical agreement, top-1 and decision agreement, normalized vectors and identical structural evidence. Exercise decision branches separately with controlled logic fixtures. Timings are host measurements only.')
code(verify)
code("""write_contract(frozen,profiles,marks)
verified=verify_export(model,ort,lite,indices,cases,bank,profiles,marks,frozen)""")
section(22,'Final artifact generation','Write the versioned package and verify its members. Exclude local resume states and raw contact sheets. Reference handwriting and sample-level manifests are sensitive. Keep the bundle private.')
code('PACKAGE_GUIDE='+repr((here/'guide.md').read_text('utf8'))+'\n'+package+'\narchive_path=package_run(verified,reports)')
code("""#@title Download results ZIP · rerun this cell to download again
print('Verified results ZIP',archive_path.resolve(),flush=True)
if AUTO_DOWNLOAD and colab_files is not None:
    try:
        colab_files.download(str(archive_path.resolve()))
    except Exception as error:
        print('Could not start the download.',error)
        print('Rerun this cell or select the ZIP in the Colab Files panel and choose Download.')""")
section(23,'Limitations and release recommendation',"""**Research only.** Smoke verifies execution, not learning quality. Full training can still overfit a sparse validation cohort. Review uncertain cases, visually adjudicate missed and extra marks, include valid alternative readings and acquire unseen writers across devices. Report real global validity separately from prompt-failure proxies. One incorrect test session cannot establish a population-level false acceptance rate.

Preserve V7A in the app. Port the external verifier as well as the neural graph, then compare stage-level fixtures and time the full path on the intended phones. Never award uncertain work automatic credit. Read RELEASE_STATUS.json and the package README before considering a release.""")
book=nf.v4.new_notebook(cells=cells,metadata={'kernelspec':dict(name='python3',language='python',display_name='Python 3'),
    'accelerator':'GPU','colab':dict(name=filename.name,provenance=[],gpuType='T4')})
nf.validate(book)
nf.write(book,filename)
print(filename,len(book.cells),'cells',len([c for c in cells if c.cell_type=='code']),'compiled')
