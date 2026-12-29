@torch.inference_mode()
def forward_inks(model,inks):
    values=[[],[],[]]
    for i in range(0,len(inks),32):
        for col,t in zip(values,model(batch_tensor(inks[i:i+32]).to(next(model.parameters()).device))):
            col.append(t.cpu().numpy())
    return tuple(np.concatenate(col,axis=0) for col in values)


def select_templates(rows,max_count=8):
    # Deterministic image-space medoid followed by capped diversity, independent of learned weights.
    chosen={}
    for y in range(59):
        group=sorted([r for r in rows if r['y']==y and r['usable'] and r['valid'] and r['split']=='train'],
                     key=lambda r:r['id'])
        if not group:raise ValueError('No training examples for '+DISPLAY[y])
        features=np.stack([_thumbnail(r['ink']) for r in group])
        dist=np.maximum(0,1-features@features.T)
        represent=np.median(dist,axis=1)
        take=[]
        for _ in range(max_count):
            eligible=[i for i in range(len(group)) if i not in take and
                      (not take or dist[i,take].min()>.005)]
            if not eligible:break
            authors={group[i]['group'] for i in take}
            def rank(i):
                novelty=min(.30,dist[i,take].min()) if take else 0
                return (group[i]['group'] in authors,group[i]['kind']!='reviewed_valid',
                        represent[i]-.65*novelty,i)
            take.append(min(eligible,key=rank))
        if len(take)<4:raise ValueError('Fewer than four distinct templates for '+DISPLAY[y])
        chosen[y]=[group[i] for i in take]
    return chosen


def make_bank(model,rows):
    chosen=select_templates(rows)
    count=min(len(g) for g in chosen.values())
    sizes=[n for n in [4,6,8] if n<=count]
    result={}
    exported={}
    selected={}
    for y,group in chosen.items():
        token=LABELS[y]
        selected[token]=[r['id'] for r in group[:max(sizes)]]
        emb=forward_inks(model,[r['ink'] for r in group[:max(sizes)]])[1]
        result[y]=[]
        exported[token]=[]
        for i,(r,z) in enumerate(zip(group,emb)):
            ink=r['ink']
            result[y].append((z,prepare_shape(ink)))
            if i<4:
                path=Path('reference_templates')/token/f'{i:02}.png'
                (MODEL/path).parent.mkdir(exist_ok=True,parents=True)
                Image.fromarray(255-ink).save(MODEL/path)
                exported[token].append(dict(image=path.as_posix(),embedding=z.tolist(),display=DISPLAY[y]))
    dump(PRIVATE/'reference_sources.json',selected)
    dump(MODEL/'reference_embeddings.json',exported)
    return result,sizes,fingerprint(selected)


def baseline_bundle(path):
    # A single optional ZIP of the original registry assets, never active app state.
    with zipfile.ZipFile(path) as z:
        def get(name):
            info=z.getinfo(name)
            if info.file_size>60*1024**2:raise ValueError('Unexpected baseline asset size')
            raw=z.read(info)
            if hashlib.sha256(raw).hexdigest()!=V6_HASHES[name]:
                raise ValueError("Baseline digest mismatch: "+name)
            return raw
        lite=Interpreter(model_content=get(next(k for k in V6_HASHES if k.endswith('.tflite'))),num_threads=2)
        lite.allocate_tensors()
        if json.loads(get('labels.json'))['classes']!=LABELS:raise ValueError('V6 labels differ')
        meta=json.loads(get('tflite_conversion_check.json'))
        refs=json.loads(get('reference_embeddings.json'))
        policy=json.loads(get('similarity_policy.json'))['selected_policy']
        bank={}
        for y,t in enumerate(LABELS[:-1]):
            bank[y]=[(np.asarray(r['embedding']),prepare_shape(255-np.asarray(
                      Image.open(io.BytesIO(get(r['image']))).convert('L')))) for r in refs[t]]
        return lite,meta['tensor_indices'],bank,policy
