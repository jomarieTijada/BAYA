"""Create standalone New_datasets variants from the two original V7 notebook templates."""
from pathlib import Path
from collections import Counter
from tempfile import TemporaryDirectory
import ast
import hashlib
import io
import json
import random
import zipfile
import nbformat
from ml.v7_colab import data, snapshot

HERE=Path(__file__).parent
LIB=HERE.parent/'notebooks'
OUT=LIB/'New_datasets'
DL=Path.home()/'Downloads'
PRIMARY=DL/'New_datasets.zip'
OLD=DL/'BAYA_NEW_DATASETS.zip'
EXTERNAL=DL/'BAYA_DATASETS_new_real.zip'
EXCLUDE={'r','ra','re_ri','ro_ru'}
sha=data._data_hash

def sessions(path):
    with zipfile.ZipFile(path) as outer:
        for name in sorted(n for n in outer.namelist() if n.lower().endswith('.zip')):
            raw=outer.read(name)
            yield sha(raw),raw

def prepare():
    old=snapshot.make_snapshot()
    known=old['sources']['primary']
    assert sha(OLD.read_bytes())==known['sha256']
    assert sha(PRIMARY.read_bytes())=='105c6cf3c0c5f567a30dd2ca1a7d936d396106838927f3cb76318c1c35f9c5b4'
    old_ids={h:i for i,(h,_) in enumerate(sessions(OLD))}
    assignments=['train']*15
    # Sorted inner files 0..4 are reused. Each newer capture size contributes
    # a validation session. Choose one further diagnostic group before modeling.
    rng=random.Random(42)
    fresh=[list(range(5,10)),list(range(10,15))]
    for batch in fresh:
        rng.shuffle(batch)
        assignments[batch.pop()]='validation'
    assignments[rng.choice(fresh[0]+fresh[1])]='diagnostic'
    audit=dict(sha256=sha(PRIMARY.read_bytes()),splits=assignments,session_sha256=[],
        quarantined_sessions=[],evidence={},flags={},writers={},screen_counts={})
    bindings=[];seen=set();images=set();vectors=set()
    for j,(digest,raw) in enumerate(sessions(PRIMARY)):
        audit['session_sha256'].append(digest)
        k=old_ids.get(digest)
        assert (k is not None)==(j<5)
        if k is not None:
            assignments[j]=known['splits'][k]
            if k in known['quarantined_sessions']:audit['quarantined_sessions'].append(j)
            if str(k) in known['writers']:audit['writers'][str(j)]=known['writers'][str(k)]
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            attempts=json.loads(z.read('attempts.json'))
            assert Counter(a['targetClass'] for a in attempts)==Counter({v:5 for v in set(data.LABELS[:-1])|EXCLUDE})
            for i,a in enumerate(attempts):
                assert a['attemptId'] not in seen
                seen.add(a['attemptId'])
                if a['targetClass'] in EXCLUDE:continue
                key,paths,png=data._capture_record('primary',j,i,a,z,assignments[j])
                bindings.append(key)
                assert sha(png) not in images and sha(data._data_json(paths)) not in vectors
                images.add(sha(png)); vectors.add(sha(data._data_json(paths)))
                if k is not None:
                    old_key,_,_=data._capture_record('primary',k,i,a,z,assignments[j])
                    for field in ['evidence','flags']:
                        if old_key in known[field]:audit[field][key]=known[field][old_key]
    assert len(set(audit['session_sha256']))==15 and len(set(bindings))==4425
    assert Counter(assignments)=={'train':11,'validation':2,'diagnostic':2}
    audit['queue_sha256']=sha(''.join(sorted(bindings)).encode())
    info=dict(reviewed_ready=False,sources=dict(primary=audit,external=old['sources']['external']))
    with TemporaryDirectory() as folder:
        work=Path(folder)
        partitions={}
        for path in (None,EXTERNAL):
            rows,key=data.load_sources(PRIMARY,path,info,'experimental',work/'report',work/'private')
            partitions[bool(path)]=key
            print(Counter(r['split'] for r in rows),key)
    return info,partitions

def make(doc,info,partitions,variant):
    cells=doc.cells
    def heading(i,text):
        cells[i].source=cells[i].source.splitlines()[0]+'\n\n'+text
    heading(0,"""**Retrain from New_datasets.zip** · Use a fresh Colab GPU runtime. Click **Runtime → Run all** and select the one outer ZIP when prompted. Leave its 15 inner ZIPs intact. The default run trains for at most 150 epochs from ImageNet initialization with fresh task heads. No earlier BAYA model or repository is required.

Keep the run folder, example galleries and templates private. For persistent checkpoints, set USE_DRIVE=True in section 04 before starting. Colab downloads the research ZIP after export checks pass.""")
    heading(1,"""Measure identity recognition and structural rejection separately. Both candidates use identical source sessions, rendering choices and evaluation inputs. The manifest contains collection sessions without verified writer IDs. Use results as development evidence only.""")
    heading(4,"""The defaults are ready for full training. Use the same seed and settings in both notebooks. Leave RESUME=False for a fresh model. To resume an interrupted run, restore the same storage, RUN_NAME and settings and set RESUME=True.

OTHER optionally loads the other candidate’s comparison_input.json or ZIP. EXTERNAL and BASELINE are optional diagnostics. Leave all three empty to use just New_datasets.zip. The next cell embeds the class list, session fingerprints and matching review evidence."""+
            (" Change ATTENTION_STAGES or USE_PYRAMID only for separate ablation runs." if variant=='B' else ""))
    cells[4].source+="""

Set EARLY_STOPPING=False to force the full schedule. For a controlled experiment, change one setting in a fresh run, such as WEIGHT_DECAY from 0.0001 to 0.0005, LABEL_SMOOTHING from 0 to 0.05, SCHEDULER from 'cosine' to 'plateau', or TRANSFER from 'full' to 'frozen' or 'gradual'. Compare development results with fixed seeds and identical folds. Match the chosen settings across A and B when using OTHER.

RUN_CV=True adds up to five fresh fits after the primary model. Allow additional Drive space for private checkpoints. Set ALLOW_SESSION_CV=False to require verified writer IDs. Never use the diagnostic sessions to choose settings."""
    cells[14].source+="""

Optional grouped CV pools only the 13 development sessions. GroupKFold uses verified writers where available and otherwise groups sessions. Each outer fold has its own inner validation groups for stopping and calibration. All three partitions must cover every known class, including at least four training groups per class. The planner tries fewer folds if needed and stops if none are feasible. The outer groups never supply references, preprocessing statistics or thresholds. An unverified session split cannot prove writer independence."""
    for cell in cells:
        if cell.source.startswith('## 35.'):
            cell.source+="""

Grouped runs export fold_metrics.csv, fold_summary.csv, fold_per_character.csv, fold_character_summary.csv and fold histories. Read mean and sample SD by evidence type. Check variation acceptance, structural rejection and measured latency together. Select on development evidence only. Record the chosen frozen_candidate.json and SHA256SUMS.json before any separate final test. Reserved writers stay outside this notebook."""
    cells[5].source=cells[5].source.replace('BAYA_NEW_DATASETS.zip',PRIMARY.name).replace('AUTO_DOWNLOAD=False','AUTO_DOWNLOAD=True')
    loader=(HERE/'data.py').read_text(encoding='utf8')
    shared=sha((cells[6].source.split("SHARED_CODE=")[1].splitlines()[0]+loader+info['sources']['primary']['queue_sha256']).encode())
    source=[]
    for line in cells[6].source.splitlines():
        if line.startswith('SUPERVISION='):line=f"SUPERVISION=json.loads({json.dumps(info,separators=(',',':'))!r})"
        if line.startswith('SHARED_CODE='):line=f"SHARED_CODE='{shared}'"
        source.append(line)
    cells[6].source='#@title Canonical labels and verified collection manifest\n'+'\n'.join(source)
    cells[6].metadata['cellView']='form'
    cells[7].source=cells[7].source.replace('if SNAPSHOT:SUPERVISION=json.loads(Path(SNAPSHOT).read_bytes())',"""if SNAPSHOT:
    refreshed=json.loads(Path(SNAPSHOT).read_bytes())
    if refreshed['sources']['primary'].get('session_sha256')!=SUPERVISION['sources']['primary']['session_sha256']:
        raise ValueError('The supplied review snapshot belongs to another collection.')
    SUPERVISION=refreshed
AUTO_DOWNLOAD=AUTO_DOWNLOAD and 'google.colab' in sys.modules""")
    heading(8,"""Read each inner attempts.json with its original PNGs and strokes. Match sessions by content so outer directory names and ZIP ordering cannot change the split. Exclude the separate r, ra, re_ri and ro_ru prompts before preprocessing, augmentation, references and evaluation. Never relabel those drawings as D.""")
    cells[9].source=loader.strip()+"\n\nrecords,split_hash=load_sources(PRIMARY,EXTERNAL or None,SUPERVISION,MODE,REPORT,PRIVATE)"
    heading(10,"""The supplied primary export contains 4,725 attempts. Dropping 300 legacy R prompts leaves 75 drawings per known class. Only decisions bound to matching originals transfer. Curator marks remain provisional. Reviewed mode requires verified writer identities and adjudication, which this export lacks.""")
    cells[11].source+="""\nif not SNAPSHOT:
    primary_rows=[r for r in records if r['split']!='external']
    assert Counter(r['target'] for r in primary_rows)==Counter({t:75 for t in LABELS[:-1]})
    print('New_datasets.zip · 15 sessions · 300 separate R prompts excluded · 4,425 retained')"""
    cells[13].source+="""\nassert len(set(LABELS))==60 and not set(LABELS).intersection({'r','ra','re_ri','ro_ru'})"""
    heading(14,"""Keep each nested ZIP together. Five sessions match earlier exports exactly and retain their original assignments, including one diagnostic session. For the ten newer sessions, seed 42 reserves one validation session from each canvas group and one further diagnostic session. The resulting 11/2/2 split is frozen across both models and training seeds.""")
    cells[15].source=f"""if not SNAPSHOT:
    expected={partitions!r}[bool(EXTERNAL)]
    assert split_hash==expected, 'Unexpected collection split'
print('Partition SHA-256',split_hash)"""
    for c in cells:
        if c.cell_type=='code':
            c.source=c.source.replace("protocol='baya-paired-v7.1'","protocol='baya-paired-v7.2-new-datasets'")
            c.outputs=[]
            c.execution_count=None
            ast.parse(c.source)
    nbformat.validate(doc)
    return doc

def main():
    from ml.v7_colab.build import build
    templates={}
    for v in 'AB':
        path=next(LIB.glob('BAYA_V7'+v+'_ResNet18*.ipynb'))
        assert path.read_bytes()==(DL/path.name).read_bytes()
        templates[v]=path
    manifest=json.loads(Path('apps/mobile/public/assets/models/baybayin/v6-final/labels.json').read_bytes())
    from ml.review.screen import display_name
    data.LABELS=manifest['classes']
    data.DISPLAY=[display_name(t) for t in data.LABELS[:-1]]+['No Class']
    info,partitions=prepare()
    OUT.mkdir(parents=True,exist_ok=True)
    for v,path in templates.items():
        doc=make(build(v=='B',write=False),info,partitions,v)
        nbformat.write(doc,OUT/path.name)
        print(OUT/path.name)

if __name__=='__main__':main()
