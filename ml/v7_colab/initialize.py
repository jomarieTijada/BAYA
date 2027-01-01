SEED=42
IMG_SIZE=160
NUM_KNOWN_CLASSES=59
NUM_CLASSES=60
EMBED_DIM=64
EPOCHS=150
LR=.0002
WEIGHT_DECAY=.0001
DROPOUT=.2
LABEL_SMOOTHING=0.0             # Try .05 in a fresh controlled run.
EARLY_STOPPING=True
MIN_EPOCHS=30
PATIENCE=15
MIN_DELTA=.0001
SCHEDULER='cosine'              # Alternative 'plateau' uses validation loss.
PLATEAU_PATIENCE=5
TRANSFER='full'                 # 'frozen' or 'gradual' for separate experiments.
FREEZE_EPOCHS=5
UNFREEZE_EVERY=5
RUN_CV=False                    # Additional nested development runs, up to five.
CV_MAX_FOLDS=5
ALLOW_SESSION_CV=True           # Proxy only when writer identities are unverified.
PRETRAINED=True
OCR_CONFIDENCE_FLOOR=.80
MICRO=16                        # images, not pairs. Reduce to 8 or 4 on smaller GPUs.
MIXED_PRECISION=True
LOSS_WEIGHTS=(1.,.75,.35)       # classification, validity, contrastive
MODE="experimental"
SMOKE=False                     # Set True for two short epochs and a real resume test.
RESUME=False                    # Set True only for your own interrupted run.
RUN_NAME=""                     # Use the original run folder name when resuming.
USE_DRIVE=False
AUTO_DOWNLOAD=False             # True downloads the verified research package in Colab.
PRIMARY="BAYA_NEW_DATASETS.zip"
EXTERNAL=""                     # Optional BAYA_DATASETS_new_real.zip
BASELINE=""                     # Optional BAYA_V6_baseline.zip (exported spatial profile)
OTHER=""                        # Optional verified comparison ZIP or comparison_input.json
SNAPSHOT=""                     # Optional refreshed, locally verified supervision.json
OUTPUT=""                       # Defaults to current directory or persistent Drive
# Environment overrides are for unattended execution, including the local verification run.
SMOKE=os.getenv('BAYA_SMOKE','1' if SMOKE else '0')=='1'
PRIMARY=os.getenv('BAYA_PRIMARY',PRIMARY)
EXTERNAL=os.getenv('BAYA_EXTERNAL',EXTERNAL)
BASELINE=os.getenv('BAYA_BASELINE',BASELINE)
OUTPUT=os.getenv('BAYA_OUTPUT',OUTPUT)
OTHER=os.getenv('BAYA_OTHER',OTHER)
if SMOKE:EPOCHS=2
if not (0<=DROPOUT<1 and 0<=LABEL_SMOOTHING<1 and 0<=WEIGHT_DECAY and 0<LR and
        1<=EPOCHS<=150 and MIN_EPOCHS>=1 and PATIENCE>=1 and MIN_DELTA>=0 and
        2<=CV_MAX_FOLDS<=5 and PLATEAU_PATIENCE>=0 and FREEZE_EPOCHS>=0 and UNFREEZE_EVERY>=1 and
        TRANSFER in ('full','frozen','gradual') and SCHEDULER in ('cosine','plateau')):
    raise ValueError("Check regularization, epoch, scheduler, transfer and fold settings")
ACCUM=32//MICRO
DEVICE=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
if USE_DRIVE:
    from google.colab import drive
    drive.mount('/content/drive')
if RESUME and not RUN_NAME:raise ValueError('Specify the prior RUN_NAME to resume')
RUN_NAME=RUN_NAME or datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S_%fZ')
if Path(RUN_NAME).name!=RUN_NAME or RUN_NAME in ('.','..'):raise ValueError("Use a folder name")
PARENT=Path(OUTPUT or ('/content/drive/MyDrive/BAYA_runs' if USE_DRIVE else 'BAYA_runs'))
RUN=PARENT/RUN_NAME
if not RESUME:RUN.mkdir(parents=True,exist_ok=False)
ROOT=RUN/PACKAGE
MODEL,REPORT,PRIVATE=ROOT/'model',ROOT/'reports',RUN/'private'
FIG=PRIVATE/'figures'
if RESUME and not (PRIVATE/'latest.pt').is_file():raise FileNotFoundError("Missing resumable checkpoint")
if SNAPSHOT:SUPERVISION=json.loads(Path(SNAPSHOT).read_bytes())
setup()
