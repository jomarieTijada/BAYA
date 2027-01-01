"""Private fixtures for browser replay. Run from repository root, never publish tmp/."""
from collections import Counter
from pathlib import Path
import base64
import csv
import hashlib
import io
import json
import sys
import zipfile
import numpy as np
from PIL import Image
import cv2

root = Path('ml/research/v8')
model = Path('apps/mobile/model-bundles/v8')
development = sys.argv[1:] == ['--development']
if sys.argv[1:] and not development:
    raise SystemExit("Use --development for validation-only controls")
scratch = Path('output/phone_debug/recheck') if development else Path('tmp/v8-check')
scratch.mkdir(parents=True, exist_ok=True)
source = Path('tmp/baya-v8')
sha = lambda data: hashlib.sha256(data).hexdigest()
sys.path[:0] = [str(root/'model'), 'tmp/v8-deps']
assert sha((root/'model/reference_runtime.py').read_bytes()) == '9cf3dce5255844c4fba2fdd1632f54deb0eff763a9c2518e1ebc94c190442b0e'
import reference_runtime as rt
from ai_edge_litert.interpreter import Interpreter

identity = json.loads((root/'identity.json').read_bytes())
bundle = rt.load_bundle(model)
labels, cfg, bank, stats, marks, rule, temp = bundle
net = Interpreter(model_path=str(model/'modelV8.tflite'), num_threads=2)
net.allocate_tensors()
details = net.get_input_details() + net.get_output_details()
assert [(t['index'], t['name'], list(t['shape'])) for t in details] == [
    (0, 'image', [1,3,160,160]), (87, 'logits', [1,60]), (91, 'embedding', [1,64]), (94, 'validity', [1,1])]
assert all(t['dtype'] == np.float32 and not t['quantization_parameters']['scales'].size for t in details)


def originals():
    def table(name):
        with (root/'reports'/name).open() as f:
            return {row['id']: row for row in csv.DictReader(f)}
    split, manifest = table('split_manifest.csv'), table('dataset_manifest.csv')
    sessions = {r['digest']: r['session'] for r in split.values()}
    validation = {r['session'] for r in split.values() if r['split']=='validation'}
    seen = set()
    for cohort, name in [('primary', 'New_datasets.zip'), ('incorrect', 'BAYA_INCORRECT_DATASETS.zip')]:
        path = source/name
        assert sha(path.read_bytes()) == identity['archives'][cohort]
        with zipfile.ZipFile(path) as archive:
            for child in sorted(archive.namelist()):
                if not child.endswith('.zip'):
                    continue
                data = archive.read(child)
                session = sessions[sha(data)]
                if development and session not in validation:
                    continue
                with zipfile.ZipFile(io.BytesIO(data)) as z:
                    for i, a in enumerate(json.loads(z.read('attempts.json'))):
                        label = a['targetClass']
                        if label not in labels[:59]:
                            continue
                        key = sha(str(a['attemptId']).encode())[:20]
                        uid = sha((session+key+str(i)).encode())[:20]
                        row = manifest[uid]
                        assert row['target'] == label and row['cohort'] == cohort
                        part = split[uid]['split']
                        if development and part != 'validation':
                            continue
                        if part == 'train' or (cohort == 'primary' and row['review'] == 'curator_reject'):
                            continue
                        if part == 'validation' and not development:
                            if (cohort,label) in seen or row['usable'] != 'True':
                                continue
                            seen.add((cohort,label))
                        w, h = a['canvasWidth'], a['canvasHeight']
                        paths = [[[p['x']/w, p['y']/h] for p in s['points']] for s in a['strokes']]
                        yield dict(split=part, kind=cohort, target=label, w=w, h=h, paths=paths,
                                   review=row['review'], eligible=row['usable']=='True')


def cases():
    yield from originals()
    for y, label in enumerate(labels[:59]):
        for j, (_, ref) in enumerate(bank[y]):
            yield dict(split='reference', kind='template', target=label, ink=ref['ink'])
        ink = bank[y][0][1]['ink']
        def stress(kind, image, target=label):
            return dict(split='synthetic', kind=kind, target=target, ink=image)
        yield stress('wrong_target', bank[(y+1)%59][0][1]['ink'])
        for width in [5.5, 8.5]:
            yield stress('width_'+str(width), rt._raster_pair(ink,width)[0])
        for size in [0.86,1.14]:
            yield stress('size_'+str(size), cv2.warpAffine(ink,cv2.getRotationMatrix2D((79.5,79.5),0,size),(160,160)))
        yield stress('shift', rt._geom_shift(ink,6,-5))
        yield stress('extra_stroke', cv2.line(ink.copy(),(25,16),(75,32),255,6))
        yy,xx = np.where(ink>100)
        i = np.argmin((yy-80)**2+(xx-80)**2)
        x,z = int(xx[i]),int(yy[i])
        yield stress('branch',cv2.line(ink.copy(),(x,z),(x+32,z-27),255,6))
        yield stress('broken',cv2.circle(ink.copy(),(x,z),9,0,-1))
        yield stress('missing',cv2.rectangle(ink.copy(),(0,48),(159,85),0,-1))
        yield stress('loop',cv2.circle(ink.copy(),(x+14,z),16,255,6))
        yield stress('hook',cv2.ellipse(ink.copy(),(x,z-17),(20,17),0,80,320,255,6))
        wave = np.array([(i, int(74+20*np.sin(i*.25))) for i in range(25,136)],np.int32)
        yield stress('curves',cv2.polylines(ink.copy(),[wave],False,255,6))
        rng = np.random.default_rng(y)
        yield stress('scribble',cv2.polylines(np.zeros_like(ink),[rng.integers(18,142,(15,2),dtype=np.int32)],False,255,6))
        if marks[y]['expected'] not in ('none','not_applicable'):
            _,parts,boxes,_=cv2.connectedComponentsWithStats((ink>30).astype('uint8'))
            main=1+boxes[1:,4].argmax()
            body=np.where(parts==main,ink,0).astype('uint8')
            yield stress('missing_mark',body)
            j=15 if marks[y]['expected']=='above' else 145
            yield stress('duplicate_mark',cv2.circle(ink.copy(),(24,j),5,255,-1))
            yield stress('misplaced_mark',cv2.circle(body.copy(),(120,160-j),5,255,-1))
            mark=body.copy()
            if marks[y]['expected']=='virama':
                cv2.circle(mark,(80,145),5,255,-1)
            else:
                cv2.line(mark,(68,145),(92,145),255,5)
                cv2.line(mark,(80,133),(80,157),255,5)
            yield stress('wrong_mark',mark)
        # Exercise the actual raster-only affine normalization, independently of vector capture.
        rgba=np.zeros((160,160,4),np.uint8)
        rgba[:,:,3]=ink
        yield dict(split='raster',kind='alpha',target=label,rgba=rgba)


def evaluate(case):
    target = case['target']
    if 'paths' in case:
        c = rt.capture(bundle, paths=case['paths'], w=case['w'], h=case['h'], target=target)
    elif 'rgba' in case:
        buf=io.BytesIO()
        Image.fromarray(case['rgba']).save(buf,format='PNG')
        c=rt.capture(bundle,png=buf.getvalue(),target=target)
    else:
        c=dict(ink=case['ink'],mark=rt.modifier(case['ink']),usable=True,y=-100,t=labels.index(target))
    if not c['usable']:
        return dict(outcome='incomplete drawing')
    image=rt.tensor_for(c['ink'])
    net.set_tensor(0,image)
    net.invoke()
    heads=[net.get_tensor(t['index'])[0] for t in details[1:]]
    output=rt.assess(bundle,c,heads)
    pred=labels.index(output['observed'])
    output.update(mask=sha(c['ink'].tobytes()),tensor=sha(image.tobytes()),mark=c['mark'],
                  logits=heads[0],probabilities=rt.softmax(heads[0]),embedding=heads[1],logit=heads[2][0])
    if pred!=59:
        features=rt.v8_shape(c['ink'])['features']
        output['features']=features
        output['first']=next((i for i,p in enumerate(output['evidence']) if min(p['topology'],p['curvature'])>=rule['component']
                              and min(p['local'],p['centerline'])>=rule['local_floor']
                              and sum(p[k]*v for k,v in rule['weights'].items())>=rule['threshold']),None)
    return output


def encode(v):
    return v.tolist() if isinstance(v,np.ndarray) else v.item()


counts=Counter()
with (scratch/'cases.jsonl').open('w') as inputs,(scratch/'golden.jsonl').open('w') as golden:
    for i,case in enumerate(cases()):
        output=evaluate(case)
        for k in ('ink','rgba'):
            if k in case:
                case[k]=base64.b64encode(case[k].tobytes()).decode()
        counts[case['split'],case['kind']]+=1
        print(json.dumps(case,separators=(',',':')),file=inputs)
        print(json.dumps(output,default=encode,allow_nan=False,separators=(',',':')),file=golden)
        if i%100==0:
            print(i,flush=True)
print(counts)
