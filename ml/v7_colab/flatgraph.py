# Exact FP32 lowering for the fixed ResNet18 defined above. No traced Python callbacks.
import flatbuffers
import tflite as schema
import numpy as np
import torch

def lower_fp32(model,path):
    assert not model.training and next(model.parameters()).device.type=='cpu'
    b=flatbuffers.Builder(48*1024*1024)
    def table(name,**fields):
        getattr(schema,name+'Start')(b)
        for k,v in fields.items():
            getattr(schema,name+'Add'+k)(b,v)
        return getattr(schema,name+'End')(b)
    def vec(a):
        return b.CreateNumpyVector(np.asarray(a,dtype='<i4'))
    def objects(offsets):
        b.StartVector(4,len(offsets),4)
        for v in reversed(offsets):
            b.PrependUOffsetTRelative(v)
        return b.EndVector()
    tensors,shapes,codes,operators=[],[],{},[]
    buffers=[table('Buffer')]
    def tensor(shape,buf=0,name='',integer=False):
        idx=len(tensors)
        tensors.append(table('Tensor',Name=b.CreateString(name or 't'+str(idx)),
              Shape=vec(shape),Type=schema.TensorType.INT32 if integer else schema.TensorType.FLOAT32,Buffer=buf))
        shapes.append(list(shape))
        return idx
    def const(a,integer=False):
        if isinstance(a,torch.Tensor):
            a=a.detach().numpy()
        a=np.ascontiguousarray(a,dtype='<i4' if integer else '<f4')
        buffers.append(table('Buffer',Data=b.CreateByteVector(a.tobytes())))
        return tensor(a.shape,len(buffers)-1,integer=integer)
    def op(name,inputs,shape,options=None,out='',**fields):
        code=getattr(schema.BuiltinOperator,name)
        if name not in codes:
            codes[name]=(len(codes),table('OperatorCode',BuiltinCode=code,DeprecatedBuiltinCode=min(127,code),Version=1))
        dst=tensor(shape,name=out)
        args={}
        if options:
            args=dict(BuiltinOptionsType=getattr(schema.BuiltinOptions,options),
                      BuiltinOptions=table(options,**fields))
        operators.append(table('Operator',OpcodeIndex=codes[name][0],Inputs=vec(inputs),Outputs=vec([dst]),**args))
        return dst
    def pad(x,p):
        n,h,w,c=shapes[x]
        return op('PAD',[x,const([[0,0],[p,p],[p,p],[0,0]],True)],[n,h+2*p,w+2*p,c],'PadOptions')
    def conv(x,m,norm=None,relu=False):
        assert m.groups==1 and m.dilation==(1,1)
        if norm is not None:
            m=torch.nn.utils.fusion.fuse_conv_bn_eval(m,norm)
        w=m.weight.permute(0,2,3,1)
        bias=m.bias if m.bias is not None else np.zeros(m.out_channels)
        p,k,s=m.padding[0],m.kernel_size[0],m.stride[0]
        if p and s>1:
            x=pad(x,p)
            p=0
        h=(shapes[x][1]+2*p-k)//s+1
        return op('CONV_2D',[x,const(w),const(bias)],[1,h,h,m.out_channels],'Conv2DOptions',
                  Padding=schema.Padding.SAME if p else schema.Padding.VALID,StrideH=s,StrideW=s,
                  FusedActivationFunction=int(relu))
    def pool(x,k,s,maximum=False):
        h=(shapes[x][1]-k)//s+1
        return op('MAX_POOL_2D' if maximum else 'AVERAGE_POOL_2D',[x],[1,h,h,shapes[x][-1]],
                  'Pool2DOptions',Padding=schema.Padding.VALID,StrideH=s,StrideW=s,FilterHeight=k,FilterWidth=k)
    def fc(x,m,name='',relu=False):
        return op('FULLY_CONNECTED',[x,const(m.weight),const(m.bias)],[1,m.out_features],
                  'FullyConnectedOptions',out=name,FusedActivationFunction=int(relu))
    def flatten(x):
        shape=[1,int(np.prod(shapes[x]))]
        return op('RESHAPE',[x,const(shape,True)],shape,'ReshapeOptions')
    def join(xs,axis):
        shape=shapes[xs[0]].copy()
        shape[axis]=sum(shapes[x][axis] for x in xs)
        return op('CONCATENATION',xs,shape,'ConcatenationOptions',Axis=axis)
    def attend(x,m):
        def reduce(z,axes,maximum):
            shape=[1 if i in axes else k for i,k in enumerate(shapes[z])]
            return op('REDUCE_MAX' if maximum else 'MEAN',[z,const(axes,True)],shape,'ReducerOptions',KeepDims=True)
        def gate(z,g):
            sig=op('LOGISTIC',[g],shapes[g])
            return op('MUL',[z,sig],shapes[z],'MulOptions')
        channels=[conv(conv(reduce(x,[1,2],mx),m.channel[0],relu=True),m.channel[2]) for mx in (False,True)]
        z=gate(x,op('ADD',channels,shapes[channels[0]],'AddOptions'))
        return gate(z,conv(join([reduce(z,[3],mx) for mx in (False,True)],3),m.spatial))
    src=tensor([1,3,160,160],name='image')
    x=op('TRANSPOSE',[src,const([0,2,3,1],True)],[1,160,160,3],'TransposeOptions')
    e=model.encoder
    x=pool(pad(conv(x,e.conv1,e.bn1,True),1),3,2,True)
    for i,stage in enumerate((e.layer1,e.layer2,e.layer3,e.layer4),1):
        for block in stage:
            skip=x if block.downsample is None else conv(x,*block.downsample)
            z=conv(conv(x,block.conv1,block.bn1,True),block.conv2,block.bn2)
            assert shapes[z]==shapes[skip]
            x=op('ADD',[z,skip],shapes[z],'AddOptions',FusedActivationFunction=1)
        if str(i) in model.after:
            x=attend(x,model.after[str(i)])
    assert shapes[x]==[1,5,5,512]
    if isinstance(model.pool,torch.nn.Sequential):
        x=flatten(pool(x,5,5))
    else:
        z=conv(x,model.pool.reduce,relu=True)
        x=fc(join([flatten(pool(z,k,s)) for k,s in model.pool.windows],1),model.pool.project,relu=True)
    logits=fc(x,model.classifier,'class_logits')
    emb=op('L2_NORMALIZATION',[fc(x,model.embedding)],[1,64],'L2NormOptions',out='embedding')
    validity=fc(x,model.validity,'validity_logit')
    graph=table('SubGraph',Tensors=objects(tensors),Inputs=vec([src]),Outputs=vec([logits,emb,validity]),
                Operators=objects(operators),Name=b.CreateString('BAYA'))
    asset=table('Model',Version=3,OperatorCodes=objects([v for _,v in codes.values()]),
                Buffers=objects(buffers),Subgraphs=objects([graph]))
    b.Finish(asset,file_identifier=b'TFL3')
    path.write_bytes(b.Output())
    return list(codes)
