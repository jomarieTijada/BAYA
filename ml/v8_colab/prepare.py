"""Make the optional private Colab inputs from verified workspace materials."""
import json, hashlib, zipfile
from pathlib import Path
from ml.review import review
from ml.review.latest import validate_queue
from ml.review.incorrect import load
from collections import Counter

dest=Path('tmp/baya-v8')
dest.mkdir(exist_ok=True)
digest=lambda data:hashlib.sha256(data).hexdigest()
evidence={}
links={}
sources={}
for kind,folder,name in [('primary','baya-review-new','New_datasets.zip'),('incorrect','baya-review-incorrect','BAYA_INCORRECT_DATASETS.zip')]:
    root=Path('tmp')/folder
    path=Path.home()/'Downloads'/name
    stats=json.loads((root/'dataset.json').read_bytes())
    assert digest(path.read_bytes())==stats['sha256']
    if kind=='primary':
        q=json.loads((root/'queue.json').read_bytes())
        validate_queue(q)
        rows={r['sample_id']:r for r in q}
    else:
        rows=load(root,False)
    review.WORK=root
    votes=review.collect(rows)
    gallery=review.Gallery(rows,'curator','curator')
    authors=json.loads((root/'writers.json').read_bytes()) if (root/'writers.json').exists() else {}
    review.check_writers(rows.values(),authors)
    with zipfile.ZipFile(path) as z:
        sessions=[digest(z.read(k)) for k in sorted(z.namelist()) if k.lower().endswith('.zip')]
    sources[kind]=sessions
    for sid,r in rows.items():
        reviewed=review.consensus(votes.get(sid,[]))
        curator=gallery.status(sid)
        if curator or reviewed:
            evidence[sid]=dict(binding=review.sample_digest(r),prior_split=r['split'],curator=curator,consensus=reviewed)
        if r['session_id'] in authors:
            links[sessions[int(r['session_id'].split('_')[-1])]]=digest(authors[r['session_id']].casefold().encode())
    print(kind,len(gallery.current),'curator decisions',len(votes),'expert records')
    gallery.db.close()
prior=json.loads(Path('ml/review/new_datasets.json').read_bytes())
assert sources['primary']==prior['session_sha256']
old=dict(zip(prior['session_sha256'],prior['splits']))
files={'reviews.json':json.dumps(dict(records=evidence,writer_links=links,sessions=sources,baseline_split=old),sort_keys=True).encode()}
bundle=Path('apps/mobile/model-bundles/v7a-standard')
research=Path('ml/research/v7a-standard')
manifest=json.loads((research/'manifests/SHA256SUMS.json').read_bytes())
for key in ['best_model.pt','labels.json','structural_profiles.json','curvature_profiles.json','similarity_policy.json','reference_embeddings.json','preprocessing.json','confidence_calibration.json']+sorted(k[6:] for k in manifest if k.startswith('model/reference_templates/')):
    data=((research/'checkpoints' if key.endswith('.pt') else bundle)/key).read_bytes()
    assert digest(data)==manifest['model/'+key]
    files[key]=data
with zipfile.ZipFile(dest/'BAYA_V8_inputs.zip','w',zipfile.ZIP_DEFLATED) as z:
    for key,data in files.items():z.writestr(key,data)
    z.writestr('checks.json',json.dumps({k:digest(v) for k,v in files.items()}))
print('Private inputs ready')
