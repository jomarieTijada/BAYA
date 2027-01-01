"""Build-time extraction. The generated Colab notebook needs no source tree."""
import json,ast
from pathlib import Path
here=Path(__file__).resolve().parent
docs=here.parent/'notebooks'
source=Path.home()/'Downloads/BAYA_V7A_ResNet18_SNN_SSIM_Structural.ipynb'
nb=json.loads(source.read_bytes())
def cell(i):return ''.join(nb['cells'][i]['source'])
def part(name):return (here/(name+'.py')).read_text('utf8')
def defs(idx,*names):
    tree=ast.parse(cell(idx))
    result=[ast.get_source_segment(cell(idx),n) for n in tree.body if getattr(n,'name',None) in names]
    assert len(result)==len(names)
    return '\n\n'.join(result)
env=cell(3).split('def setup')[0].replace("import sklearn,cv2,onnxruntime","import sklearn,cv2,onnxruntime\nfrom scipy.special import log_softmax,expit,softmax\nfrom scipy.optimize import minimize_scalar")
env=env.replace("'ai-edge-litert'","'ai-edge-litert==2.5.0'")
prep=json.loads(Path('apps/mobile/model-bundles/v7a-standard/preprocessing.json').read_bytes())
params={k:prep[k] for k in ['size','width','guard_width','span','augmentation','capture','raster','draw','guard','input_transform']}
config='\n'.join(cell(6).splitlines()[4:7])+'\ncfg='+repr(params)+'\n'+part('settings')
host_config=config.replace('SMOKE = False','SMOKE = True').replace('DEVICE_REQUEST = "cuda"','DEVICE_REQUEST = "cpu"')
render=cell(19).split('def _capture_stats')[0]+defs(19,'_centroid_fit')+'\n'+defs(23,'ready')
geometry=cell(48)[cell(48).index('# External geometry'):cell(48).index('def _profile_plot')]
geometry=geometry.replace("    if VARIANT == 'B':\n        _prepare_enhanced(shape,parts)\n","").replace("        if VARIANT=='B':\n            result.update(_enhanced_scores(learner,ref,image,result['dx'],result['dy'],cs,cs0))\n","").replace("        if VARIANT=='B':\n            keys += ' '+_ENHANCED_KEYS\n","")
augment=cell(27)+'\n'+cell(29)
arch=cell(33)
forward=cell(48).split("def make_bank")[0]
lower=cell(39).split('def check_operators')[0]+'\n'+defs(64,'convert','benchmark')+'\n'+defs(50,'lite_heads')
if __name__=='__main__':
    import pickle
    exec(env)
    exec(host_config)
    exec(render)
    exec(part('audit'))
    rows,sources,sessions=read_sources()
    print('Near',nearby(rows))
    bind_reviews(rows)
    print(Counter(f for r in rows for f in r['flags']))
    print(Counter(r['session'] for r in rows if r['usable']))
    with open('tmp/baya-v8/cache.pickle','wb') as stream:pickle.dump((rows,sources,sessions),stream)
    sheets(rows)
