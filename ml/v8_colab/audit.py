def read_sources():
    rows=[]
    sources={}
    sessions={}
    for cohort,path,number in [('primary',PRIMARY,15),('incorrect',INCORRECT,6)]:
        file=INPUT/path
        sources[cohort]=filehash(file)
        with zipfile.ZipFile(file) as archive:
            children=sorted(n for n in checked(archive).namelist() if n.lower().endswith('.zip'))
            assert len(children)==number,(cohort,len(children))
            for j,name in enumerate(children):
                data=read_member(archive,name,64<<20)
                digest=sha(data)
                assert digest not in sessions.values(),'Duplicate session ZIP'
                linked=snapshot.get('sessions',{}).get(cohort,[])
                if linked and digest not in linked:raise ValueError('Wrong review companion for '+cohort)
                pos=linked.index(digest) if linked else j
                session=f'{cohort}_{pos:02d}'
                sessions[session]=digest
                with zipfile.ZipFile(io.BytesIO(data)) as z:
                    attempts=json.loads(read_member(checked(z),'attempts.json',64<<20))
                    if "metadata.json" in z.namelist():
                        assert int(json.loads(read_member(z,"metadata.json")).get('attemptCount',len(attempts)))==len(attempts)
                    assert Counter(a['targetClass'] for a in attempts)==Counter({k:5 for k in KNOWN+list(ALIASES)}),session
                    for i,a in enumerate(attempts):
                        label=a['targetClass']
                        if label in ALIASES:continue
                        key=sha(str(a['attemptId']).encode())[:20]
                        sid=sha((session+key+str(i)).encode())[:20]
                        row=dict(id=sid,attempt=key,target=label,t=KNOWN.index(label),session=session,
                            digest=digest,group=writers.get(digest,digest),writer_verified=digest in writers,
                            cohort=cohort,slot=i,flags=[],usable=False,paths=[],w=a.get('canvasWidth'),h=a.get('canvasHeight'),
                            image_hash=None,ink=np.zeros((160,160),np.uint8),vector_hash=None)
                        rows.append(row)
                        flags=row['flags']
                        try:
                            if any(a.get(k) is None for k in ['durationMs','pixelRatio','strokeWidth','normalizedStrokeUri','screenWidth','screenHeight']):
                                flags.append('missing_metadata')
                            png=read_member(z,a['imageUri'])
                            row['image_hash']=sha(png)
                            with Image.open(io.BytesIO(png)) as im:
                                if max(im.size)>8192:raise ValueError('oversized PNG')
                                im.verify()
                            w,h=row['w'],row['h']
                            if not (1<w<10000 and 1<h<10000):raise ValueError('dimensions')
                            if max(w/h,h/w)>4 or min(w,h)<60:flags.append('extreme_dimensions')
                            paths=[[[p['x']/w,p['y']/h] for p in stroke['points']] for stroke in a['strokes']]
                            if not paths or not all(paths):raise ValueError('empty')
                            row.update(paths=paths,vector_hash=fingerprint(paths))
                            if a.get('normalizedStrokeUri'):
                                meta=json.loads(read_member(z,a['normalizedStrokeUri']))
                                if (meta.get('targetClass'),meta.get('attemptId'))!=(label,a['attemptId']):flags.append('mapping')
                            if any(np.any(np.diff([p.get('t',p.get('timestamp',0)) for p in s['points']])<0) for s in a['strokes']):
                                flags.append('timing')
                            raster=v6_png({'png':png})
                            row['raster_hash']=sha(raster.tobytes())
                            if not ready(row):flags.append('capture_ineligible')
                            if not np.all(np.isfinite(np.concatenate(paths))):raise ValueError('nonfinite')
                            if sum(map(len,paths))>4000:raise ValueError('excess_points')
                            if np.min(np.concatenate(paths))<.004 or np.max(np.concatenate(paths))>.996:flags.append('clipped')
                            ink=render(row,cfg)
                            row.update(ink=ink,canonical_hash=sha(ink.tobytes()))
                            # Both renderings have the same source and aspect. Compare tolerant centerline coverage.
                            mask=(ink>30).astype('uint8')
                            other=(raster>30).astype('uint8')
                            def spill(u,v):
                                return float(np.mean(cv2.distanceTransform(1-v,cv2.DIST_L2,5)[u>0]>7))
                            mismatch=max(spill(mask,other),spill(other,mask))
                            if mismatch>.24:flags.append('vector_raster')
                            sk,graph=_ink_graph(ink)
                            if sk.sum()<20 or graph[0]>6 or graph[2]>20 or graph[3]>12:flags.append('complexity')
                            if max(len(s) for s in paths)>2000 or len(paths)>18:flags.append('stroke_geometry')
                            row.update(mismatch=mismatch,components=graph[0],holes=graph[1],ends=graph[2],forks=graph[3],length=int(sk.sum()))
                            row['usable']=not set(flags).intersection({'mapping','capture_ineligible','vector_raster'})
                        except (KeyError,TypeError,ValueError,IndexError,OSError,zipfile.BadZipFile,cv2.error) as error:
                            flags.append('unreadable_'+type(error).__name__)
                            row['paths']=[]
                print(session, 'retained',len(rows),flush=True)
    assert len(rows)==len({r['id'] for r in rows})==6195
    assert set(writers)<=set(sessions.values())
    for key,n in [('primary',75),('incorrect',30)]:
        assert Counter(r['target'] for r in rows if r['cohort']==key)==Counter({k:n for k in KNOWN})
    dump(PRIVATE/'sources.json',dict(archives=sources,sessions=sessions))
    return rows,sources,sessions

def nearby(rows):
    for k in ('attempt','vector_hash','image_hash','canonical_hash','raster_hash'):
        buckets=defaultdict(list)
        for r in rows:
            if r.get(k):buckets[r[k]].append(r)
        for group in buckets.values():
            if len(group)<2:continue
            for r in group:
                r['flags'].append('duplicate_'+k)
                if len({(u['target'],u['cohort']) for u in group})>1:r['flags'].append('contradiction')
                r['usable']=False
    # Flag high cosine overlap, confirm on the full mask. Quarantine strong near matches on both sides.
    x=np.stack([_thumbnail(r['ink']) for r in rows])
    pairs=[]
    from threadpoolctl import threadpool_limits
    with threadpool_limits(limits=2):
        for start in range(0,len(rows),192):
            scores=x[start:start+192]@x.T
            for i,j in zip(*np.where(scores>=.98)):
                a,b=start+i,j
                if a>=b:continue
                u,v=rows[a]['ink']>30,rows[b]['ink']>30
                iou=float((u&v).sum()/max(1,(u|v).sum()))
                pairs.append([rows[a]['id'],rows[b]['id'],scores[i,j],iou])
                for r in (rows[a],rows[b]):
                    r['flags'].append('near')
                    if iou>=.94:
                        r['usable']=False
                        r['flags'].append('near_quarantine')
    pd.DataFrame(pairs,columns=['a','b','cosine','iou']).to_csv(PRIVATE/'near.csv',index=False)
    return len(pairs)

def sheets(rows):
    from PIL import ImageDraw
    out=PRIVATE/'contact_sheets'
    out.mkdir(exist_ok=True)
    for label in KNOWN:
        canvas=Image.new('L',(740,21*112+42),246)
        pen=ImageDraw.Draw(canvas)
        pen.text((12,10),DISPLAY[KNOWN.index(label)]+'    Five attempts per session    * audit flag',fill=0)
        group=sorted([r for r in rows if r['target']==label],key=lambda r:(r['cohort']!='primary',r['session'],r['slot']))
        for i,r in enumerate(group):
            y=36+112*(i//5)
            x=118+122*(i%5)
            if i%5==0:pen.text((8,y+43),r['session'],fill=0)
            canvas.paste(Image.fromarray(255-r['ink']).resize((94,94)),(x,y))
            pen.text((x,y+95),r['id'][:9]+(' *' if r['flags'] else ''),fill=0)
        canvas.save(out/(label+'.png'))
    assert len(list(out.glob('*.png')))==59

def bind_reviews(rows):
    matched=0
    for r in rows:
        rec=snapshot.get('records',{}).get(r['id'])
        r.update(review='unreviewed',observed=None,global_valid=None,correct=None,defect='unspecified',
                 y=-100,v=-1,weight=0.,kind='uncertain',certainty='masked')
        if rec:
            sid=r['id']
            binding=dict(sample_id=sid,image_path='images/'+sid+'.png',image_sha256=r['image_hash'],
                strokes=r['paths'],width=r['w'],height=r['h'],session_id=r['session'],
                participant_id=('P' if r['cohort']=='primary' else 'E')+f"{int(r['session'][-2:])+1:02d}",
                target=r['target'],split=rec['prior_split'])
            if sha(json.dumps(binding,sort_keys=True,separators=(',',':'),allow_nan=False).encode())!=rec['binding']:
                raise ValueError('Stale review '+sid)
            matched+=1
        expert=(rec or {}).get('consensus')
        vote=(rec or {}).get('curator',{})
        if expert:
            r.update(review='independent',defect=expert['defect'])
            if expert['ambiguous']:continue
            token=expert['observed']
            assert token in LABELS and not (token=='no_class' and expert['valid'])
            valid=bool(expert['valid'])
            r.update(observed=token,global_valid=int(valid),correct=int(valid and token==r['target']),
                     y=LABELS.index(token),v=int(valid),weight=1.,certainty='adjudicated',
                     kind='reviewed_valid' if valid else 'unrelated' if token=='no_class' else 'reviewed_invalid')
        else:
            decision=vote.get('decision')
            if decision:
                r.update(review='curator_'+decision,defect=vote.get('defect','unspecified'))
                if decision=='uncertain':continue
            intended=int(r['cohort']=='primary')
            if decision and (decision=='accept')!=bool(intended):
                r['flags'].append('review_conflict')
                continue
            # Preserve unknown ground truth. Proxies are separate optimization targets.
            if intended:
                r.update(y=r['t'],v=1,weight=.65 if decision else .45,certainty='proxy',kind='provisional')
            else:
                r.update(kind='real_negative',certainty='target_proxy')
        if not r['usable']:r.update(y=-100,v=-1,weight=0.)
    if matched!=len(snapshot.get('records',{})):raise ValueError('Incomplete review replay')
    print('Bound decisions',matched,Counter(r['review'] for r in rows))
