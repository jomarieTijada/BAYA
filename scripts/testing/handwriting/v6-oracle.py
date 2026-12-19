"""Run only the pinned notebook's inference definitions. Keep outputs in private scratch."""
import ast
import gzip
import base64
import hashlib
import io
import json
import sys
import statistics
import zipfile
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torchvision.models import resnet18
from PIL import Image, ImageDraw
from scipy.ndimage import (gaussian_filter, maximum_filter, distance_transform_edt,
                           label as connected_components, find_objects)
from ai_edge_litert.interpreter import Interpreter

archive = Path('ml/models/v6-final')
assets = Path('apps/mobile/public/assets/models/baybayin/v6-final')
output = Path(sys.argv[2])
output.mkdir(parents=True, exist_ok=True)
torch.set_num_threads(3)

def sha(data):
    return hashlib.sha256(data).hexdigest()

for name,digest in json.loads((archive/'sha256.json').read_bytes()).items():
    assert sha((archive/name).read_bytes()) == digest
notebook = next(Path('ml/notebooks').glob('BAYA_V6*.ipynb'))
assert sha(notebook.read_bytes()) == '5f98e05baba129144ef3110463aaaf54049dd41fcd87ff3da2592a7206125a3c'
definitions = set('read_ink normalize_ink prepare_image as_tensor BayaSiameseResNet18 encode_batch ssim_scores snn_similarity shifted residual_span spatial_match predict_ink compare_target candidate_passes select_comparison assess_from_prediction'.split())
for cell in json.loads(notebook.read_bytes())['cells']:
    if cell['cell_type'] != 'code':
        continue
    code = ''.join(cell['source'])
    if not any('def '+k+'(' in code or 'class '+k+'(' in code for k in definitions):
        continue
    for node in ast.parse(code).body:
        if isinstance(node,(ast.ClassDef,ast.FunctionDef)) and node.name in definitions:
            exec(compile(ast.Module([node],type_ignores=[]),str(notebook),'exec'))
            definitions.remove(node.name)
assert not definitions, definitions

def metadata(name):
    return json.loads((assets/(name+'.json')).read_bytes())

labels = metadata('labels')
CLASSES, UNKNOWN = labels['classes'], labels['no_class_label']
KNOWN_CLASSES, R_ALIASES, mapping = CLASSES[:-1], labels['label_aliases'], labels['base_modifier_mapping']
IMG_SIZE, EMBED_DIM, DEVICE = 160,64,'cpu'
INK_THRESHOLD, MIN_INK_PIXELS = 30/255,10
RGB_MEAN, RGB_STD = [np.array(labels[k],np.float32)[:,None,None] for k in ('rgb_mean','rgb_std')]
SSIM_SIGMA, SSIM_RADIUS, SSIM_REGION_SIZE = 1.5,5,11
C1,C2 = .01**2,.03**2
ALIGN_LIMIT_PX, SPATIAL_TOLERANCE_PX = 6,7
SPATIAL_KEYS = ('extra_fraction','missing_fraction','extra_span','missing_span')
OCR_FLOOR, PROPOSED_METHOD = .8,'ocr_validity_snn_ssim_spatial'
METHODS, SPATIAL_METHODS = {PROPOSED_METHOD:'fusion_similarity'},{PROPOSED_METHOD}
selected_policy = metadata('similarity_policy')['selected_policy']
model = BayaSiameseResNet18(pretrained=False)
model.load_state_dict(torch.load(next(archive.glob('*.pt')),map_location='cpu',weights_only=True))
model.eval()
runtime = Interpreter(model_path=str(next(assets.glob('*.tflite'))),num_threads=2)
runtime.allocate_tensors()
report = metadata('tflite_conversion_check')
assert runtime.get_signature_list()['serving_default']==dict(inputs=['args_0'],outputs=['output_0','output_1','output_2'])
details = runtime.get_input_details()[0]
assert list(details['shape'])==[1,3,160,160] and details['dtype']==np.float32
assert len(runtime.get_output_details())==3
for i,t in enumerate(runtime.get_output_details()):
    name = labels['pytorch_output_order'][i]
    assert t['index']==report['tensor_indices'][name] and t['name']==report['tensor_names'][name]
    assert i==report['output_positions'][name] and list(t['shape'])==labels['output_shapes'][i] and t['dtype']==np.float32
    print(name,i,t['index'],t['name'],t['shape'],t['dtype'])
reference_bank = {}
for label,refs in metadata('reference_embeddings').items():
    reference_bank[label]=[dict(ink=read_ink(assets/r['image']),embedding=np.asarray(r['embedding'],np.float32)) for r in refs]
refs = sum(reference_bank.values(),[])
assert len(refs)==236
_,z,_=encode_batch([r['ink'] for r in refs],8)
max_error = max(float(np.linalg.norm(x-r['embedding'])) for x,r in zip(z,refs))
assert max_error<.0001
print('Reference L2 max',max_error)

config = json.loads((archive/'reports/run_config.json').read_bytes())
source = Path(sys.argv[1])
assert sha(source.read_bytes())==config['source_zip_sha256']
# Capture constants use only the training assignments. Exclude all R variants.
extents, pens = [], []
with zipfile.ZipFile(source) as outer:
    for i,name in enumerate(sorted(n for n in outer.namelist() if n.lower().endswith('.zip'))):
        if config['participant_assignments'][f'P{i+1:02}']!='train':
            continue
        with zipfile.ZipFile(io.BytesIO(outer.read(name))) as inner:
            for a in json.loads(inner.read('attempts.json')):
                if a['targetClass'] not in KNOWN_CLASSES:
                    continue
                points=[p for s in a['strokes'] for p in s['points']]
                extents.append(max(max(p[k] for p in points)-min(p[k] for p in points) for k in ('x','y')))
                pens.append(a['strokeWidth'])
print('Training captures, median extent, median width',len(extents),statistics.median(extents),statistics.median(pens))

images = {}
with zipfile.ZipFile(source) as outer:
    for i,name in enumerate(sorted(n for n in outer.namelist() if n.lower().endswith('.zip'))):
        if config['participant_assignments'][f'P{i+1:02}']!='test':
            continue
        with zipfile.ZipFile(io.BytesIO(outer.read(name))) as inner:
            for a in json.loads(inner.read('attempts.json')):
                label = a['targetClass']
                if label in KNOWN_CLASSES and label not in images:
                    images[label]=Image.open(io.BytesIO(inner.read(a['imageUri']))).convert('RGBA')
        break
assert len(images)==59
fixtures=[]
for label,image in images.items():
    for variant in ['original','extra']:
        canvas=image.copy()
        if variant=='extra':
            w,h=canvas.size
            ImageDraw.Draw(canvas).line((w*.06,h*.04,w*.48,h*.15),fill=(20,45,130,174),width=max(3,w//50))
        file=io.BytesIO()
        canvas.save(file,format='PNG')
        file.seek(0)
        ink=prepare_image(file)
        tensor=as_tensor(ink)
        pred=predict_ink(ink)
        result=assess_from_prediction(ink,pred,label)
        with torch.inference_mode():
            logits,z,v=model(tensor[None])
        runtime.set_tensor(details['index'],tensor[None].numpy())
        runtime.invoke()
        for key,values in zip(labels['pytorch_output_order'],[logits,z,v]):
            assert np.max(np.abs(runtime.get_tensor(report['tensor_indices'][key])-values.numpy()))<.0002
        fixtures.append(dict(target=label,variant=variant,width=canvas.width,height=canvas.height,
            rgba=base64.b64encode(gzip.compress(canvas.tobytes())).decode(),ink=sha(ink.tobytes()),tensor=sha(tensor.numpy().tobytes()),
            label=pred['class'],confidence=pred['confidence'],logits=logits[0].tolist(),embedding=z[0].tolist(),
            validityLogit=v.item(),validity=pred['validity_probability'],decision=result['decision'],
            metrics=result['diagnostics']))
(output/'oracle.json').write_text(json.dumps(fixtures,default=float))
print(len(fixtures),'cases',sum(f['decision']=='correct' for f in fixtures),'accepted')
