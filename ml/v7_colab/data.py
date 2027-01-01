from collections import Counter, defaultdict
from pathlib import Path
import hashlib
import io
import json
import zipfile
from PIL import Image


def _data_hash(value):
    return hashlib.sha256(value).hexdigest()


def _data_json(value):
    return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode()


def _supervise(target, evidence, mode):
    """A prompt is a proxy for OCR. Only adjudication establishes observed identity."""
    status = evidence.get('status','unreviewed')
    if status in ('reject','ambiguous'):
        return status
    if status=='adjudicated':
        token = evidence['observed']
        valid = evidence['valid']
        if type(valid) is not bool or valid and token=='no_class':
            raise ValueError('Inconsistent adjudicated validity')
        kind = 'reviewed_valid' if valid else 'unrelated' if token=='no_class' else 'reviewed_invalid'
        return kind,token,float(valid),1.
    if mode=='reviewed':
        return 'not_adjudicated'
    # Small positive prior for prompts, modest increments for non-final human support.
    weight = {'unreviewed':.15,'curator_accept':.25,'expert_accept':.5}[status]
    return 'provisional',target,1.,weight


def _data_archive(path, audit, cohort):
    """Verify the collection or its individual session files. Never extract ZIP members."""
    path = Path(path)
    if not path.is_file() or path.stat().st_size > 512*2**20:
        raise ValueError(f'Missing or oversized {cohort} archive')
    raw = path.read_bytes()
    sessions=audit.get('session_sha256')
    if not sessions and _data_hash(raw)!=audit['sha256']:
        raise ValueError(f'Unexpected {cohort} archive. Use the original ZIP for the frozen review snapshot.')
    with zipfile.ZipFile(io.BytesIO(raw)) as outer:
        nested = sorted(n for n in outer.namelist() if n.lower().endswith('.zip'))
        if len(nested)!=len(audit['splits']) or len(set(nested))!=len(nested):
            raise ValueError(f"Expected {len(audit['splits'])} separate session ZIPs in {path.name}.")
        if sessions:
            by_digest={}
            for name in nested:
                if outer.getinfo(name).file_size>64*2**20:
                    raise ValueError('Oversized session archive')
                by_digest[_data_hash(outer.read(name))]=name
            if len(by_digest)!=len(nested) or set(by_digest)!=set(sessions):
                raise ValueError("Missing, duplicated or changed session. Select the original New_datasets.zip.")
            nested=[by_digest[h] for h in sessions]
        for j,name in enumerate(nested):
            with zipfile.ZipFile(io.BytesIO(outer.read(name))) as z:
                attempts = json.loads(z.read('attempts.json'))
                if 'metadata.json' in z.namelist():
                    meta = json.loads(z.read('metadata.json'))
                    if int(meta.get('attemptCount',len(attempts)))!=len(attempts):
                        raise ValueError('Manifest count mismatch')
                for i,a in enumerate(attempts):
                    yield j,i,a,z


def _capture_record(cohort, j, i, a, z, split):
    # Rebuild the local gallery binding from the manifest and original PNG.
    session = f'{cohort}_{j:02d}'
    participant = ('P' if cohort=='primary' else 'E')+f'{j+1:02d}'
    attempt = _data_hash(str(a['attemptId']).encode())[:20]
    sid = _data_hash((session+attempt+str(i)).encode())[:20]
    w,h = a['canvasWidth'],a['canvasHeight']
    if not (1<w<=32768 and 1<h<=32768):
        raise ValueError('Bad canvas size in pinned archive')
    paths = [[[p['x']/w,p['y']/h] for p in line['points']] for line in a['strokes']]
    png = z.read(a['imageUri'])
    binding = dict(sample_id=sid,image_path=f'images/{sid}.png',image_sha256=_data_hash(png),
                   strokes=paths,width=w,height=h,session_id=session,participant_id=participant,
                   target=a['targetClass'],split=split)
    return _data_hash(_data_json(binding)),paths,png


def _check_partitions(rows,mode):
    assignment = {}
    for r in rows:
        split = 'diagnostic' if r['split']=='external' else r['split']
        if assignment.setdefault(r['group'],split)!=split:
            raise ValueError('Writer/session overlaps frozen partitions. Resolve locally and re-review.')
        if mode=='reviewed' and (not r['writer'] or r['kind']=='provisional'):
            raise ValueError('Reviewed mode requires adjudication and verified writers')
    if len({r['id'] for r in rows})!=len(rows):
        raise ValueError('Repeated record')
    for split,needed in [('train',4),('validation',1)]:
        sub = [r for r in rows if r['split']==split]
        support = defaultdict(set)
        for r in sub:
            if r['valid']:
                support[r['y']].add(r['group'])
        if any(len(support[y])<needed for y in range(59)):
            raise ValueError(f'Insufficient {split} group coverage across 59 classes')
        if mode=='reviewed' and not {'unrelated','reviewed_invalid'}<={r['kind'] for r in sub}:
            raise ValueError(f'{split} needs reviewed unrelated and recognizable defective inputs')


def load_sources(primary,external,supervision,mode,report_dir,private_dir):
    """Apply the collection's shared session assignments and exclusions before augmentation."""
    if mode not in ('experimental','reviewed') or primary is None:
        raise ValueError('Supply a primary ZIP and choose experimental or reviewed mode')
    if mode=='reviewed' and supervision.get('reviewed_ready') is not True:
        raise ValueError('No verified reviewed snapshot. Complete independent review, writer checks, '
                         'adjudication, reserved roster and local preflight before reviewed training.')
    # Digest of the ordered "classes" array in the original V6 labels.json.
    labels_hash = _data_hash(_data_json(LABELS))
    if (labels_hash!='6bdf0f9b30ad6d13f3cbf95ced03472915a5c555bc0a023638be33b45358d3bf'
            or len(DISPLAY)!=60 or len(set(DISPLAY))!=60):
        raise ValueError('Expected V6 canonical order')
    records, excluded, sources = [], [], {}
    original_sessions = Counter()
    original, reasons, flags_seen, statuses = Counter(),Counter(),Counter(),Counter()
    duplicate = quarantined = canonical = 0
    for cohort,path in [('primary',primary),('external',external)]:
        if path is None:
            continue
        audit = supervision['sources'][cohort]
        sources[cohort] = dict(sha256=audit['sha256'],screen_counts=audit['screen_counts'])
        if 'session_sha256' in audit:
            sources[cohort].update(session_sha256=audit['session_sha256'],
                                   sha256=_data_hash(Path(path).read_bytes()))
        bindings = []
        for j,i,a,z in _data_archive(path,audit,cohort):
            original[cohort] += 1
            target = a['targetClass']
            session = f'{cohort}_{j:02d}'
            original_sessions[session] += 1
            if target in ('r','ra','re_ri','ro_ru'):
                reasons['legacy_r_prompt'] += 1
                excluded.append(dict(session=session,index=i,reason='legacy_r_prompt'))
                continue
            if target not in LABELS[:-1]:
                raise ValueError('Unexpected collector prompt')
            canonical += 1
            old_split = audit['splits'][j]
            key,paths,png = _capture_record(cohort,j,i,a,z,old_split)
            bindings.append(key)
            flags = list(audit['flags'].get(key,[]))
            if j in audit['quarantined_sessions']:
                flags.append('contaminated_session')
            flags_seen.update(flags)
            duplicate += int(any(f.startswith('duplicate_') for f in flags))
            quarantined += bool(flags)
            evidence = audit['evidence'].get(key,{})
            status = evidence.get('status','unreviewed')
            statuses[status] += 1
            decision = _supervise(target,evidence,mode)
            reason = 'quarantine' if flags else decision if isinstance(decision,str) else None
            if not reason:
                if (not paths or not all(paths) or sum(map(len,paths))>4000 or
                    any(not 0<=x<=1 for line in paths for point in line for x in point)):
                    reason = 'invalid_path'
                try:
                    with Image.open(io.BytesIO(png),formats=['PNG']) as im:
                        if im.width*im.height>4_000_000:
                            reason = 'oversized_image'
                        else:
                            im.verify()
                except (OSError,SyntaxError,ValueError):
                    reason = 'invalid_png'
            if reason:
                reasons[reason] += 1
                excluded.append(dict(id=key,session=session,reason=reason,flags=flags,status=status))
                continue
            kind,observed,valid,weight = decision
            writer = audit['writers'].get(str(j))
            if kind!='provisional' and not writer:
                raise ValueError('Adjudication requires a verified writer')
            pen = a.get('strokeWidth')
            records.append(dict(id=key,session=session,target=target,y=LABELS.index(observed),
                                split='external' if cohort=='external' else old_split,
                                group=writer or session,writer=writer,kind=kind,status=status,
                                defect=evidence.get('defect'),valid=valid,weight=weight,paths=paths,
                                w=float(a['canvasWidth']),h=float(a['canvasHeight']),
                                pen=float(pen) if pen is not None else None,png=png))
        if _data_hash(''.join(sorted(bindings)).encode())!=audit['queue_sha256']:
            raise ValueError('Original records differ from the collection manifest')
        if (set(audit['evidence'])|set(audit['flags']))-set(bindings):
            raise ValueError('Review evidence includes an unknown original')
    _check_partitions(records,mode)
    manifest = [{k:v for k,v in r.items() if k not in ('paths','png')} for r in records]
    parts = ('train','validation','diagnostic','external','independent')
    hashes = {s:_data_hash(_data_json([r for r in manifest if r['split']==s])) for s in parts}
    split_hash = _data_hash(_data_json(hashes))
    kinds = Counter(r['kind'] for r in records)
    counts = Counter(r['y'] for r in records)
    counts_by_split = Counter((r['split'],r['y']) for r in records)
    summary = dict(mode=mode,original=sum(original.values()),original_by_archive=original,
                   canonical=canonical,retained=len(records),excluded=len(excluded),exclusions=reasons,
                   quarantine_flags=flags_seen,quarantined=quarantined,duplicates=duplicate,
                   review_status_before_exclusions=statuses,ambiguous=statuses['ambiguous'],
                   reviewed=len(records)-kinds['provisional'],provisional=kinds['provisional'],
                   invalid=kinds['reviewed_invalid']+kinds['unrelated'],kinds=kinds,
                   per_class={label:counts[y] for y,label in enumerate(DISPLAY)},
                   per_class_by_split={s:{label:counts_by_split[s,y] for y,label in enumerate(DISPLAY)}
                                       for s in parts},
                   per_split={s:sum(r['split']==s for r in records) for s in parts},
                   sources=sources,split_sha256=split_hash,labels_sha256=labels_hash,
                   supervision_sha256=_data_hash(_data_json(supervision)),
                   verified_writers=len({r['writer'] for r in records if r['writer']}),
                   sessions=len({r['session'] for r in records}),
                   independent_evaluation='Unavailable. The reused holdout and external sessions are diagnostic.',
                   screening='Counts by split are descriptive only. Screens do not supply labels.')
    private = dict(rows=manifest,excluded=excluded,original_per_session=original_sessions,
                   per_session=Counter(r['session'] for r in records),
                   per_verified_writer=Counter(r['writer'] for r in records if r['writer']))
    for folder,name,value in [(report_dir,'dataset_summary',summary),(report_dir,'split_hashes',hashes),
                              (private_dir,'split_manifest',private)]:
        folder = Path(folder)
        folder.mkdir(parents=True,exist_ok=True)
        (folder/f'{name}.json').write_text(json.dumps(value,indent=2,allow_nan=False),encoding='utf8')
    return records,split_hash
