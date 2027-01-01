def load_bundle(folder):
    root=Path(folder)
    def load(key):return json.loads((root/(key+'.json')).read_bytes())
    labels=load('labels')['classes']
    assert labels==load('model_contract')['classes'] and labels[-1]=='no_class' and len(set(labels))==60
    st,cu,mod,refs=[load(k) for k in ('structural_profiles','curvature_profiles','modifier_profiles','reference_embeddings')]
    assert all(set(d)==set(labels[:-1]) for d in (st,cu,mod,refs))
    bank={};profiles={};marks={}
    for y,key in enumerate(labels[:-1]):
        profiles[y]={**st[key],**cu[key]}
        marks[y]=mod[key]
        bank[y]=[]
        for item in refs[key]:
            content=(root/item['image']).read_bytes()
            assert sha(content)==item['sha256']
            z=np.asarray(item['embedding'],np.float32)
            assert z.shape==(64,) and abs(np.linalg.norm(z)-1)<1e-5
            a=v8_shape(255-np.asarray(Image.open(io.BytesIO(content)).convert('L')))
            assert a['features'].keys()==profiles[y].keys()
            bank[y].append((z,a))
        assert len(bank[y])==4
    return labels,load('preprocessing'),bank,profiles,marks,load('similarity_policy'),load('confidence_calibration')['temperature']

def capture(bundle,paths=None,w=None,h=None,png=None,target=None):
    # Normalized x,y pairs and native width/height. Use PNG bytes only if no paths were captured.
    row=dict(paths=paths or [],w=w,h=h,png=png,t=-1 if target is None else bundle[0][:-1].index(target),y=-100,usable=False)
    try:
        if row['paths']:
            if not all(row['paths']) or not (1<w<10000 and 1<h<10000) or not ready(row):return row
        elif not png:return row
        ink=render(row,bundle[1])
        if np.count_nonzero(ink>30)<10:return row
        row.update(ink=ink,mark=modifier(ink,_physical(row)),usable=True)
    except (ValueError,TypeError,OSError,IndexError,cv2.error):
        row['usable']=False
    return row

def tensor_for(ink):
    assert ink.shape==(160,160) and ink.dtype==np.uint8
    x=1-ink.astype(np.float32)/255
    return (x[None,None]-np.array([.485,.456,.406],np.float32)[None,:,None,None])/np.array([.229,.224,.225],np.float32)[None,:,None,None]

def assess(bundle,row,heads):
    if not row['usable']:return dict(outcome='incomplete drawing',credit=False)
    labels,_,bank,profiles,marks,rule,temp=bundle
    m=measure_case(row,heads,bank,profiles,marks,{})
    outcome=decision(row,m,rule)
    return dict(observed=labels[m['pred']],raw=m['prob'],confidence=float(softmax(heads[0]/temp).max()),
                validity=m['validity'],outcome=outcome,credit=outcome=='accepted',evidence=m['pairs'])
