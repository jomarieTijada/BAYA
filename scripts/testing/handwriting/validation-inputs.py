"""Use development TRAIN sessions only. Exclude participant identifiers."""
import hashlib
import io
import json
import os
from pathlib import Path
import zipfile

temp = Path(os.environ['TEMP'])
manifest = json.loads((temp / 'baya-word-paired-596/manifest.json').read_text())
evaluation = os.environ.get('BAYA_EVAL_SESSION')
sessions = [evaluation] if evaluation else os.environ.get('BAYA_TRAIN_SESSIONS', 'session_02,session_10').split(',')
assert len(set(sessions)) == len(sessions) == (1 if evaluation else 2)
wanted = {u['sha256']: u['session'] for row in manifest if row['split'] == 'train'
          for u in row['units'] if u['session'] in sessions}
samples = []
with zipfile.ZipFile(Path.home() / 'Downloads/BAYA_DATASET.zip') as archive:
    for name in archive.namelist():
        if not name.endswith('.zip'):
            continue
        with zipfile.ZipFile(io.BytesIO(archive.read(name))) as session:
            rows = json.loads(session.read('attempts.json'))
            matches = {wanted.get(hashlib.sha256(session.read('images/attempt_' + row['attemptId'] + '.png')).hexdigest())
                       for row in rows} - {None}
            if not matches:
                continue
            assert len(matches) == 1
            split = 'eval' if evaluation else 'explore' if matches.pop() == sessions[0] else 'check'
            seen = set()
            for row in rows:
                target = row['targetClass']
                if target in seen and not os.environ.get('BAYA_ALL_ATTEMPTS'):
                    continue
                seen.add(target)
                w, h = row['canvasWidth'], row['canvasHeight']
                strokes = [[dict(x=p['x']/w, y=p['y']/h) for p in line['points']]
                           for line in row['strokes'] if line['points']]
                samples.append(dict(sample=split, target=target, strokes=strokes, geometry=dict(width=w, height=h)))
            assert len(seen) == 63
assert len(samples) == len(sessions) * (315 if os.environ.get("BAYA_ALL_ATTEMPTS") else 63)
print(json.dumps(samples))
