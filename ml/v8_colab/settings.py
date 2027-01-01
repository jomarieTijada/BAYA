#@title Full GPU training · upload your ZIPs · download results
SMOKE = False
DEVICE_REQUEST = "cuda"
RUN_NAME = "BAYA_V8_Full_01"
AUTO_RESUME = True
RESUME = False
INPUT = "."
OUTPUT = "BAYA_runs"
PRIMARY = "New_datasets.zip"
INCORRECT = "BAYA_INCORRECT_DATASETS.zip"
COMPANION = "BAYA_V8_inputs.zip"  # Put "" here for a fresh, unaudited pair of archives
LINKS = ""  # optional JSON mapping nested ZIP SHA-256 to verified pseudonymous writer keys
SEED = 42
FOLDS = 3
EPOCHS = 50
PATIENCE = 8
PRETRAINED = True
COMPARE_FOCAL = True
AUX_MODIFIER = True
AUTO_DOWNLOAD = True
LR, WEIGHT_DECAY, DROPOUT = .0002, .0001, .2
NUM_CLASSES, EMBED_DIM, VARIANT = 60, 64, 'A'
ARCH = dict(name='BAYA V8',encoder='ResNet18',pool='Global average',embedding=64)
if SMOKE:EPOCHS,FOLDS,PRETRAINED,COMPARE_FOCAL,AUX_MODIFIER=1,0,False,False,False
DEVICE=torch.device(('cuda' if torch.cuda.is_available() else 'cpu') if DEVICE_REQUEST=='auto' else DEVICE_REQUEST)
AMP=DEVICE.type=='cuda'
if AMP and not torch.cuda.is_available():
    raise RuntimeError('No GPU connected. In Colab select Runtime → Change runtime type → GPU, save, then Run all again.')
if AMP:print('GPU connected',torch.cuda.get_device_name())
print('Diagnostic smoke test' if SMOKE else 'FULL TRAINING',f'· {FOLDS} grouped folds · up to {EPOCHS} epochs per model',flush=True)
seed_all(SEED)
torch.set_num_threads(min(os.cpu_count() or 1,4))
cv2.setNumThreads(1)
INPUT=Path(os.getenv("BAYA_V8_INPUT",INPUT))
try:
    from google.colab import files as colab_files
except ImportError:
    colab_files=None
required=[name for name in (PRIMARY,INCORRECT,COMPANION,LINKS) if name]
def missing_inputs():
    return [name for name in required if not (INPUT/name).is_file()]
while missing_inputs():
    if colab_files is None or INPUT!=Path('.'):
        raise FileNotFoundError(INPUT/missing_inputs()[0])
    print('Choose these files from your computer. You can select all three together.',flush=True)
    print(*missing_inputs(),sep='\n',flush=True)
    uploaded=colab_files.upload()
    if not uploaded:raise RuntimeError('Upload canceled. Run this cell again to select the missing files.')
    # Colab normally writes the files in the working directory. Accept browser copy suffixes too.
    import re
    for name in missing_inputs():
        matches=[k for k in uploaded if re.sub(r'\s*\(\d+\)(?=\.zip$)','',Path(k).name,flags=re.I).casefold()==name.casefold()]
        if len(matches)==1:(INPUT/name).write_bytes(uploaded[matches[0]])
    del uploaded
print('All input files are available in this runtime.',flush=True)
OUTPUT=Path(os.getenv("BAYA_V8_OUTPUT",OUTPUT))
RUN_NAME=os.getenv("BAYA_V8_NAME",RUN_NAME)
assert RUN_NAME and Path(RUN_NAME).name==RUN_NAME and RUN_NAME not in ('.','..')
RUN=OUTPUT/RUN_NAME
if colab_files is not None and AUTO_RESUME and not RESUME:
    # Retain completed runs. An interrupted run must still pass the full manifest check.
    base_name=RUN_NAME.removesuffix('_01')
    number=1
    while RUN.exists():
        if (RUN/'identity.json').is_file() and not any(RUN.glob('BAYA_V8_*.zip')):
            saved=json.loads((RUN/'identity.json').read_bytes())
            if saved.get('build')==BUILD and saved.get('smoke')==SMOKE:
                RESUME=True
                break
        number+=1
        RUN_NAME=f'{base_name}_{number:02d}'
        RUN=OUTPUT/RUN_NAME
if RESUME and not (RUN/'identity.json').exists():raise ValueError("No matching run to resume")
RUN.mkdir(parents=True,exist_ok=RESUME)
PRIVATE=RUN/'private'
REPORT=RUN/'reports'
MODEL=RUN/'model'
for d in (PRIVATE,REPORT,MODEL):d.mkdir(exist_ok=True)
print('Checking saved run' if RESUME else 'New run',RUN,flush=True)
assert len(set(LABELS))==60 and LABELS[-1]=='no_class'
assert Counter(MAP[k][1] for k in LABELS[:-1])==dict(none=14,above=14,below=14,virama=14,not_applicable=3)
ALIASES={'r':'d','ra':'da_ra','re_ri':'de_di','ro_ru':'do_du'}
KNOWN=LABELS[:-1]
sha=lambda b:hashlib.sha256(b).hexdigest()
def read_member(z,name,limit=8<<20):
    info=z.getinfo(name)
    if info.file_size>limit:raise ValueError('Oversize member')
    return z.read(info)
def checked(z):
    if len(set(z.namelist()))!=len(z.namelist()):raise ValueError("Duplicate ZIP member")
    return z
prior_files={}
if COMPANION:
    with zipfile.ZipFile(INPUT/COMPANION) as z:
        checks=json.loads(read_member(checked(z),'checks.json'))
        for k,h in checks.items():
            data=read_member(z,k,64<<20)
            if sha(data)!=h:raise ValueError(k)
            prior_files[k]=data
prior=lambda k:json.loads(prior_files[k+'.json'])
snapshot=prior('reviews') if COMPANION else {}
writers=dict(snapshot.get('writer_links',{}))
if LINKS:
    for key,value in json.loads((INPUT/LINKS).read_bytes()).items():
        if not value or writers.setdefault(key,value)!=value:raise ValueError('Conflicting writer links')
if COMPANION:
    assert prior('labels')['classes']==LABELS
    for k in ('span','width','guard_width','size'):assert prior('preprocessing')[k]==cfg[k]
