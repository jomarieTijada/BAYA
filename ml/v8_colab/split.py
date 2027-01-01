def partition(rows):
    # Derive exclusions from session provenance. Keep all four exploratory negative sessions in development.
    old=snapshot.get('baseline_split',{})
    groups=defaultdict(set)
    for r in rows:groups[r['group']].add(r['session'])
    def eligible(g):
        for s in groups[g]:
            if s.startswith('incorrect') and int(s[-2:])<4:return False
            if s.startswith('primary') and old and old[sessions[s]]!='diagnostic':return False
        return True
    rng=rng_for('groups')
    # Select whole linked groups, prefer the intended 2+1 holdout size where feasible.
    from itertools import combinations
    def choose(pool):
        options=[]
        for n in range(1,min(3,len(pool))+1):
            for combo in combinations(sorted(pool),n):
                chosen=set().union(*(groups[g] for g in combo))
                p=sum(s.startswith('primary') for s in chosen)
                q=len(chosen)-p
                if p and q:options.append((abs(p-2)+abs(q-1),rng.random(),combo))
        if not options:raise ValueError('Need independent groups from both cohorts in each partition')
        return set(min(options)[-1])
    test=choose([g for g in groups if eligible(g)])
    development=set(groups)-test
    validation_pool=[g for g in development if not any(s.startswith('incorrect') and int(s[-2:])<4 for s in groups[g])]
    # Prefer V7A's validation sessions over any of its training sessions for a fair paired comparison.
    shared=[g for g in validation_pool if all(not s.startswith('primary') or not old or
        old[sessions[s]]=='validation' for s in groups[g])]
    val=choose(shared if all(any(s.startswith(k) for g in shared for s in groups[g]) for k in sources)
               else validation_pool)
    for r in rows:
        r['split']='test' if r['group'] in test else 'validation' if r['group'] in val else 'train'
    for key in ['group','session','attempt','vector_hash','image_hash','canonical_hash','raster_hash']:
        seen={}
        for r in rows:
            if r['usable'] and r.get(key):assert seen.setdefault(r[key],r['split'])==r['split']
    for split in ('train','validation','test'):
        sub=[r for r in rows if r['split']==split]
        assert all({r['target'] for r in sub if r['cohort']==k}==set(KNOWN) for k in sources)
        print(split,len({r['group'] for r in sub}),Counter(r['cohort'] for r in sub))
    return {s:next(r['split'] for r in rows if r['session']==s) for s in sessions}

def audit_reports(rows):
    for r in rows:
        r['flags']=sorted(set(r['flags']))
    sheets(rows)
    def table(keys):
        return pd.DataFrame([{k:('|'.join(r[k]) if k=='flags' else r.get(k)) for k in keys.split()} for r in rows])
    table('id image_hash vector_hash cohort target observed global_valid correct review certainty defect usable').to_csv(REPORT/'dataset_manifest.csv',index=False)
    table('id session digest group writer_verified split').to_csv(REPORT/'split_manifest.csv',index=False)
    audit=table('id target cohort session usable mismatch components holes ends forks length modifier_evidence flags')
    audit.to_csv(REPORT/'dataset_audit.csv',index=False)
    audit[audit['flags']!=''].sort_values(['target','flags']).to_csv(PRIVATE/'review_queue.csv',index=False)
    stats=dict(sources=sources,raw=dict(primary=4725,incorrect=1890),retained=Counter(r['cohort'] for r in rows),
        reviews=Counter(r['review'] for r in rows),near_pairs=near_count,flags=Counter(f for r in rows for f in r['flags']),
        usable=Counter(r['cohort'] for r in rows if r['usable']),verified_sessions=len(writers),
        partitions=split_plan,assignment='writer' if all(r['writer_verified'] for r in rows) else 'session proxies with known links')
    dump(REPORT/'audit_summary.json',stats)
    print(stats['flags'],stats['usable'])
    return stats
