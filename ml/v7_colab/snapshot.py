"""Run locally with python -m ml.v7_colab.snapshot [--reserved frozen_roster.json].
The optional argument runs the original reviewed preflight and requires a
disjoint reserved writer list. Keep the generated JSON in the private workspace.
"""
import argparse
from collections import Counter, defaultdict
from contextlib import closing
import json
from pathlib import Path
import sqlite3

from ml.review.review import (WORK, CURRENT, ROOT, active_events, check_writers, consensus,
                              legacy_votes, sample_digest, sha, verify_binding)
from ml.review.screen import screen
from ml.v7.review import preflight, validate, verify_export


def make_snapshot(reserved=None, *, latest=False):
    directory=CURRENT if latest else WORK
    read = lambda p: json.loads(p.read_bytes())
    rows = read(directory/'queue.json')
    if latest:
        from ml.review.latest import MANIFEST, validate_queue
        validate_queue(rows)
    queue = {r['sample_id']:r for r in rows}
    if len(queue)!=len(rows):
        raise ValueError('Duplicate queue key')
    writers = read(directory/'writers.json') if (directory/'writers.json').exists() else {}
    check_writers(rows, writers)
    export = read(directory/'adjudicated.json')
    votes = legacy_votes(queue,directory)
    quick = defaultdict(list)
    path = directory/'gallery.sqlite3'
    if path.exists():
        with closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)) as db:
            db.execute('BEGIN')  # One consistent read across both gallery roles.
            for mode in ('expert','curator'):
                recent = {}
                for _, items in active_events(db,mode):
                    for v in items:
                        verify_binding(queue.get(v['sample_id']), v)
                        recent[v['sample_id'],v['reviewer'].casefold()] = v
                for (sid,_),v in recent.items():
                    if mode=='expert' and 'observed' in v:
                        votes[sid].append(v)
                    else:
                        quick[sid].append((mode,v['decision']))
    validate(export,directory)
    # An empty export can also be stale if new evidence now supports consensus.
    verify_export(export,rows,votes,writers)
    if reserved:
        preflight(directory/'adjudicated.json')
        roster = read(Path(reserved))
        if not (isinstance(roster,list) and roster and all(isinstance(w,str) and w.strip()==w and w for w in roster)
                and len(set(map(str.casefold,roster)))==len(roster)
                and set(map(str.casefold,roster)).isdisjoint(map(str.casefold,writers.values()))):
            raise ValueError('Reserve disjoint, unique verified writer codes before reviewed training')
    if latest:
        proofs = dict(primary=MANIFEST['sha256'])
    else:
        config = read(ROOT/'ml/models/v6-final/reports/run_config.json')
        ledger = read(ROOT/'docs/verification/handwriting-optimization/dataset-sources.json')
        proofs = dict(primary=config['source_zip_sha256'],external=ledger['BAYA_DATASETS_new_real.zip']['sha256'])
    result = dict(reviewed_ready=bool(reserved), sources={})
    for cohort in proofs:
        part = [r for r in rows if r['cohort']==cohort]
        audit = dict(sha256=proofs[cohort], splits=[], writers={}, flags={}, evidence={}, quarantined_sessions=[])
        if latest:
            audit['session_sha256']=MANIFEST['session_sha256']
        digests = []
        for j,session in enumerate(sorted({r['session_id'] for r in part})):
            if session!=f'{cohort}_{j:02d}':
                raise ValueError('Resolve missing session')
            subset = [r for r in part if r['session_id']==session]
            if latest:
                frozen=MANIFEST['splits'][j]
            else:
                frozen = config['participant_assignments'][f'P{j+1:02d}'] if cohort=='primary' else 'diagnostic'
            split = 'diagnostic' if frozen=='test' else frozen
            if any(r['split']!=split for r in subset):
                raise ValueError('Queue split differs from frozen assignment')
            audit['splits'].append(split)
            if session in writers:
                audit['writers'][str(j)] = sha(writers[session].casefold().encode())
            if all('contaminated_session' in r['flags'] for r in subset):
                audit['quarantined_sessions'].append(j)
            for r in subset:
                sid = r['sample_id']
                key = sample_digest(r)
                digests.append(key)
                flags = sorted(set(r['flags'])-{'contaminated_session'} if j in audit['quarantined_sessions'] else set(r['flags']))
                if flags:
                    audit['flags'][key] = flags
                opinions = votes[sid]
                decision = consensus(opinions)
                marks = quick[sid]
                if not (marks or opinions):
                    continue
                outcomes = {d for _,d in marks} | {v['decision'] for v in opinions}
                if decision and not decision['ambiguous'] and session in writers and not r['flags'] and export:
                    evidence = dict(status='adjudicated', observed=decision['observed'],valid=decision['valid'],
                                    defect=decision['defect'])
                elif len(outcomes)>1 or 'uncertain' in outcomes or len(opinions)>1 and not decision:
                    evidence = dict(status='ambiguous')
                elif 'reject' in outcomes:
                    evidence = dict(status='reject')
                elif any(v['observed']!=r['target'] for v in opinions):
                    evidence = dict(status='ambiguous')
                else:
                    evidence = dict(status='expert_accept' if opinions or any(m=='expert' for m,_ in marks)
                                    else 'curator_accept')
                audit['evidence'][key] = evidence
        audit['queue_sha256'] = sha(''.join(sorted(digests)).encode())
        audit['screen_counts'] = {}
        for split in sorted(set(audit['splits'])):
            sub = [r for r in part if r['split']==split]
            audit['screen_counts'][split] = dict(Counter(reason for _,reasons in screen(sub).values() for reason in reasons))
        result['sources'][cohort] = audit
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reserved',type=Path)
    parser.add_argument('--check',action='store_true',help='Fail on changed supervision without rewriting files')
    args = parser.parse_args()
    output = ROOT/'tmp/v7-colab/supervision.json'
    snapshot = make_snapshot(args.reserved)
    if args.check:
        if not output.is_file() or json.loads(output.read_bytes())!=snapshot:
            raise SystemExit('Stale or missing supervision snapshot. Refresh it and rebuild both notebooks.')
    else:
        output.parent.mkdir(exist_ok=True,parents=True)
        output.write_text(json.dumps(snapshot,sort_keys=True,separators=(',',':')),encoding='utf8')
    print(output, output.stat().st_size, 'bytes')
