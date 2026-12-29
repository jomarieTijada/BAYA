"""Run the real input, preprocessing and optimization cells without a notebook kernel."""
from pathlib import Path
import json,sys,os
from ml.review.screen import display_name
home=Path(__file__).parent
raw=json.loads(Path('apps/mobile/public/assets/models/baybayin/v6-final/labels.json').read_bytes())
env=dict(LABELS=raw['classes'],MAP=raw['base_modifier_mapping'],
         DISPLAY=list(map(display_name,raw['classes'][:-1]))+['No Class'],
         SUPERVISION=json.loads(Path('tmp/v7-colab/supervision.json').read_bytes()),SHARED_CODE='fixture')
os.environ.update(BAYA_PRIMARY=str(Path.home()/'Downloads/BAYA_NEW_DATASETS.zip'),BAYA_OUTPUT='tmp/v7-colab/precheck',BAYA_SMOKE='1')
def module(name):
    exec(compile((home/(name+'.py')).read_text(encoding='utf-8'),name,'exec'),env)
for variant in sys.argv[1:]:
    env.update(VARIANT=variant,PACKAGE=variant,ARCH=variant)
    for name in ['config','initialize','data','render','edits','batch','attention','network','objective','fit']:module(name)
    exec("""rows,split_hash=load_sources(PRIMARY,None,SUPERVISION,MODE,REPORT,PRIVATE)
rows=subset_rows(rows)
cfg=choose_render(rows,REPORT)
rows=materialize(rows,cfg)
print('preprocessing',cfg['width'],len(rows))""",env)
    module('run_fit')
