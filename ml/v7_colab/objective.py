import torch
import torch.nn.functional as F

def components(outputs,y,v,w,smoothing=0.):
    logits,z,raw=(t.float() for t in outputs)
    known=y.ne(-100)
    ocr=F.cross_entropy(logits,y,ignore_index=-100,reduction='sum',label_smoothing=smoothing)/known.sum().clamp_min(1)
    # Weighted mean over the batch, not over only the positive targets.
    binary=(F.binary_cross_entropy_with_logits(raw.flatten(),v,reduction='none')*w).mean()
    # Batch-hard contrastive loss. Only eligible positives anchor a pair.
    # No Class is a distractor, never a positive cluster. Defects with
    # unknown identity participate only as negatives when explicitly weighted.
    z=z.float()
    sq=(2-2*z@z.T).clamp(min=0)
    anchors=(v>0)&(y>=0)&(y<59)
    pos=(y[:,None]==y[None,:])&anchors[:,None]&anchors[None,:]
    pos.fill_diagonal_(False)
    neg=anchors[:,None]&((anchors[None,:] & (y[:,None]!=y[None,:])) | ((v==0)&(w>0))[None,:])
    pull=sq.masked_fill(~pos,0).amax(1)
    nearest=sq.masked_fill(~neg,4.).amin(1).clamp_min(1e-8).sqrt()
    push=F.relu(1-nearest).square()
    metric=(pull*pos.any(1)+push*neg.any(1)).sum()/anchors.sum().clamp_min(1)
    return ocr,binary,metric
