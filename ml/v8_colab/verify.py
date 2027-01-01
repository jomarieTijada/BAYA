"""Test the GPU notebook locally with in-memory CPU smoke settings."""
import os,time
from pathlib import Path
import nbformat
os.environ.setdefault('MPLBACKEND','Agg')
path=Path(__file__).resolve().parent.parent/'notebooks/BAYA_V8_ResNet18_SNN_SSIM_RealNegatives.ipynb'
book=nbformat.read(path,as_version=4)
nbformat.validate(book)
assert book.metadata.accelerator=='GPU'
scope={'__name__':'__main__'}
start=time.monotonic()
for i,c in enumerate(book.cells):
    if c.cell_type=='markdown':
        print(round(time.monotonic()-start,1),c.source.splitlines()[0],flush=True)
    else:
        source=c.source
        if source.startswith('#@title Full GPU training'):
            assert all(x in source for x in ['SMOKE = False','DEVICE_REQUEST = "cuda"','AUTO_DOWNLOAD = True'])
            source=source.replace('SMOKE = False','SMOKE = True').replace('DEVICE_REQUEST = "cuda"','DEVICE_REQUEST = "cpu"')
        exec(compile(source,f'cell_{i}','exec'),scope)
        assert scope.get('SMOKE',True)
assert scope['archive_path'].is_file()
print('Verified',round(time.monotonic()-start,1),'s')
