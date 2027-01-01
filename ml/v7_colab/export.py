def convert(model):
    import onnx
    model.cpu().eval()
    inputs=torch.zeros(1,3,160,160)
    names=['class_logits','embedding','validity_logit']
    with torch.no_grad():
        torch.onnx.export(model,inputs,str(MODEL/'model.onnx'),opset_version=17,dynamo=False,
                          input_names=['image'],output_names=names)
    onnx.checker.check_model(str(MODEL/'model.onnx'))
    options=onnxruntime.SessionOptions()
    options.intra_op_num_threads=2
    ort=onnxruntime.InferenceSession(str(MODEL/'model.onnx'),options,providers=['CPUExecutionProvider'])
    ops=lower_fp32(model,MODEL/'model.tflite')
    lite=Interpreter(model_path=str(MODEL/'model.tflite'),num_threads=2)
    lite.allocate_tensors()
    def describe(t):
        return dict(name=t['name'],index=int(t['index']),shape=t['shape'].tolist(),dtype=np.dtype(t['dtype']).name)
    inp=describe(lite.get_input_details()[0])
    outputs=[describe(t) for t in lite.get_output_details()]
    assert inp['shape']==list(inputs.shape) and all(t['dtype']=='float32' for t in [inp]+outputs)
    assert [t['name'] for t in outputs]==names and [t['shape'] for t in outputs]==[[1,60],[1,64],[1,1]]
    assert [t.name for t in ort.get_outputs()]==names
    dump(MODEL/'model_contract.json',dict(architecture=ARCH,run=RUN_NAME,classes=LABELS,
         layout='NCHW',input=inp,outputs=outputs,operators=ops,
         activations=dict(class_logits='external softmax over 60, raw gate. Report softmax(logits/T) from confidence_calibration.json',embedding='L2 normalized in graph',
                          validity_logit='external sigmoid'),
         external='Rendering, eligibility, reference matching, all geometry and final acceptance'))
    return ort,lite,{t['name']:t['index'] for t in outputs}

def benchmark(lite,indices,ink):
    x=batch_tensor([ink]).numpy()
    lite.set_tensor(lite.get_input_details()[0]['index'],x)
    for _ in range(5):lite.invoke()
    times=[]
    for _ in range(50):
        t=time.perf_counter()
        lite.invoke()
        times.append(1000*(time.perf_counter()-t))
    return dict(latency_median_ms=float(np.median(times)),latency_p95_ms=float(np.percentile(times,95)))

@torch.inference_mode()
def parity(model,ort,lite,indices,cases,bank,profiles,rule):
    probes={}
    for c in cases:
        if c['split']=='validation' and c['kind'] in POS|{'unrelated','synthetic_unrelated'}:
            probes.setdefault(c['y'],c)
    if set(probes)!=set(range(60)):raise ValueError('Missing validation coverage')
    for c in cases:
        if c['split']=='validation' and c['kind']=='structural':
            probes.setdefault('defect '+str(c['y']),c)
    maxima={key:defaultdict(float) for key in ('onnx','litert')}
    accepted=0
    for c in tqdm(probes.values(),desc='FP32 parity'):
        x=batch_tensor([c['ink']])
        heads=tuple(t[0].numpy() for t in model(x))
        ref=score_case(c,heads,bank,profiles)
        accepted+=int(assess(ref,rule))
        for key,h in [('onnx',[t[0] for t in ort.run(None,{'image':x.numpy()})]),
                      ('litert',lite_heads(lite,indices,c['ink']))]:
            alt=score_case(c,h,bank,profiles)
            temp=confidence_fit['temperature']
            p,q=[float(torch.as_tensor(t[0]/temp).softmax(0).max()) for t in (heads,h)]
            np.testing.assert_allclose(p,q,rtol=1e-5,atol=2e-4,equal_nan=False)
            maxima[key]['calibrated_confidence']=max(maxima[key]['calibrated_confidence'],abs(p-q))
            for k,a,b in zip(['logits','embedding','validity_logit','confidence','validity'],
                    [*heads,ref['confidence'],ref['validity']],[*h,alt['confidence'],alt['validity']]):
                np.testing.assert_allclose(a,b,rtol=1e-5,atol=2e-4,equal_nan=False,err_msg=key+' '+k)
                maxima[key][k]=max(maxima[key][k],float(np.max(np.abs(a-b))))
            if ref['pred']!=alt['pred'] or assess(ref,rule)!=assess(alt,rule):
                raise ValueError('Top-1 or decision mismatch in '+key)
    stats=dict(verified=True,n=len(probes),known_classes=59,no_class_controls=1,accepted=accepted,
          rejected=len(probes)-accepted,top1_disagreements=0,decision_disagreements=0,
          source='CPU PyTorch FP32. Same external policy and reference bank for all runtimes.',
          tensor_indices=indices,atol=.0002,rtol=.00001,max_absolute_errors=maxima)
    dump(MODEL/'tflite_conversion_check.json',stats)
    print(stats)
    return stats
