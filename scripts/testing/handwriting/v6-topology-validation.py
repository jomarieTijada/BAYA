"""Audit the frozen gates on the full validation split only, before testing."""
import hashlib
import json
from pathlib import Path
import sys

root = Path(sys.argv[1])
data = json.loads((root/'v6-final-topology.json').read_bytes())
# Guard against mistakenly running the ablation on the regression/extra sessions.
digest = hashlib.sha256((root/'common.jsonl').read_bytes().replace(b'\r\n', b'\n')).hexdigest()
assert digest == '5ce64b8d3e71f11de1119a7609b26e1bc49b21f78e4d145dd37aa2ffc1fb2714'
assert hashlib.sha256((root/'common.jsonl').read_bytes()).hexdigest() == data['sha256']
limits = json.loads(Path('apps/mobile/ml/v6TopologyLimits.json').read_bytes())
variants = set('pose gentle thin bold reverse retrace small-offset spacing angular'.split())
stages = {
    'baseline': [],
    'regionsAndHoles': ['components','extraHoles'],
    'withLocalDistance': ['components','extraHoles','localExtra','localMissing'],
    'frozen': list(limits),
}
result = {}
for name,keys in stages.items():
    groups = {}
    for r in data['rows']:
        v = r['variant']
        if v == 'touch-gap':
            continue
        group = 'originals' if v=='original' else 'variations' if v in variants else 'invalid'
        counts = groups.setdefault(group,dict(n=0,accepted=0))
        # The experimental path records only pairs which passed the exported gates.
        accepted = (r['target'] in ('no_class',r['predicted']) and
                    any(all(p['scores'][k]<=limits[k] for k in keys) for p in r.get('topology',[])))
        if name == 'frozen':
            assert accepted == r['accepted']
        counts['n'] += 1
        counts['accepted'] += int(accepted)
    result[name] = groups

print(json.dumps(dict(bundle=data['bundle'], sha256=data['sha256'], limits=limits, stages=result),indent=2))
