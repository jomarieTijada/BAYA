"""Execute one or both notebooks in fresh local Jupyter kernels. No notebook outputs published."""
from pathlib import Path
import os,sys,nbformat
from nbclient import NotebookClient
import traceback
folder=Path('tmp/v7-colab').resolve()
dl=Path.home()/'Downloads'
os.environ.update(BAYA_SMOKE='1',BAYA_PRIMARY=str(dl/'BAYA_NEW_DATASETS.zip'),
    BAYA_EXTERNAL=str(dl/'BAYA_DATASETS_new_real.zip'),BAYA_BASELINE=str(folder/'BAYA_V6_baseline.zip'),
    BAYA_OUTPUT=str(folder/'runs'),MPLBACKEND='Agg')
for v in sys.argv[1:]:
    if v=='B':
        previous=max((folder/'runs').glob('*/BAYA_V7A*.zip'),key=lambda p:p.stat().st_mtime)
        os.environ['BAYA_OTHER']=str(previous)
    doc=nbformat.read(next(Path('ml/notebooks').glob('BAYA_V7'+v+'_ResNet18*.ipynb')),4)
    nbformat.validate(doc)
    def progress(cell,cell_index,**kwargs):
        if cell.cell_type=='markdown':print(v,cell_index,cell.source.splitlines()[0],flush=True)
    try:
        NotebookClient(doc,timeout=1200,on_cell_start=progress).execute()
    except Exception as e:
        print(str(e)[-1800:])
        raise SystemExit(1)
    finally:nbformat.write(doc,folder/(v+'-local.ipynb'))
    print('PASS',v,flush=True)
