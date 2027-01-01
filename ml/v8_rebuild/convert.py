# TODO(verify against original V8 sections 17-22)
def convert(net):
    import inspect,onnx
    net.cpu().float().eval()
    names=['logits','embedding','validity']
    shapes=[[1,60],[1,64],[1,1]]
    x=torch.zeros(1,3,160,160,dtype=torch.float32)
    onnx_path=MODEL/'model.onnx'
    extras={'dynamo':False} if 'dynamo' in inspect.signature(torch.onnx.export).parameters else {}
    with torch.no_grad():
        torch.onnx.export(net,x,str(onnx_path),opset_version=17,input_names=['image'],output_names=names,**extras)
    onnx.checker.check_model(str(onnx_path))
    options=onnxruntime.SessionOptions()
    options.intra_op_num_threads=2
    ort=onnxruntime.InferenceSession(str(onnx_path),options,providers=['CPUExecutionProvider'])
    inp=ort.get_inputs()[0]
    outputs=ort.get_outputs()
    assert inp.name=='image' and inp.shape==list(x.shape)
    assert [o.name for o in outputs]==names and [o.shape for o in outputs]==shapes
    assert all(o.type=='tensor(float)' for o in [inp]+outputs)
    lite=None
    status=dict(onnx='verified graph',tflite='unavailable',writer='ResNet-18 FP32 FlatBuffer lowering',
                verifier='LiteRT Interpreter',operators=[])
    path=MODEL/'model.tflite'
    indices={}
    try:
        import flatbuffers,tflite
        from ai_edge_litert.interpreter import Interpreter
    except (ImportError,OSError) as error:
        status['reason']=str(error)
        dump(REPORT/'conversion.json',status)
        warnings.warn('FP32 TFLite unavailable. Install flatbuffers, tflite and ai-edge-litert to export and verify it. '+str(error))
        if path.exists():raise RuntimeError('An older TFLite file exists. Refusing to package an unverifiable model.') from error
    else:
        try:
            draft=path.with_suffix('.partial')
            status['operators']=lower_fp32(net,draft)
            engine=Interpreter(model_path=str(draft),num_threads=2)
            engine.allocate_tensors()
            ins=engine.get_input_details()
            outs=engine.get_output_details()
            assert len(ins)==1 and ins[0]['name']=='image' and ins[0]['shape'].tolist()==list(x.shape)
            assert [o['name'] for o in outs]==names and [o['shape'].tolist() for o in outs]==shapes
            assert all(o['dtype']==np.float32 for o in ins+outs)
            indices={o['name']:int(o['index']) for o in outs}
            status.update(tflite='converted',input_index=int(ins[0]['index']),output_indices=indices)
            del engine
            draft.replace(path)
            lite=Interpreter(model_path=str(path),num_threads=2)
            lite.allocate_tensors()
        except Exception as error:
            status.update(tflite='failed',reason=str(error))
            dump(REPORT/'conversion.json',status)
            raise RuntimeError('The FP32 FlatBuffer conversion failed. Export stopped before packaging.') from error
    dump(REPORT/'conversion.json',status)
    dump(MODEL/'model_contract.json',dict(architecture=ARCH,run=RUN_NAME,classes=LABELS,layout='NCHW',
        input=dict(name='image',shape=list(x.shape),dtype='float32'),
        outputs=[dict(name=n,shape=s,dtype='float32') for n,s in zip(names,shapes)],
        activations=dict(logits='external softmax',embedding='unit vector',validity='raw logit, external sigmoid'),
        conversion=status,external='Rendering, matching, structural verification, target check and decision'))
    return ort,lite,indices

ort,lite,indices=convert(model)
