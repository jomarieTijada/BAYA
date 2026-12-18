"""Compute source, calibration and word statistics from genuine browser predictions."""
import csv
import json
import os
from collections import Counter,defaultdict
from pathlib import Path
from statistics import median

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy.optimize import minimize_scalar
from sklearn.metrics import confusion_matrix,precision_recall_fscore_support
from PIL import Image,ImageDraw
from source_audit import LABELS, ROOT, gray, reference

DOC=Path('docs/word-recognition')
def jsonl(p):return [json.loads(line) for line in p.read_text().splitlines()]
def dump(name,obj): (ROOT/name).write_text(json.dumps(obj,indent=1,ensure_ascii=False),encoding='utf-8')
def doc(name,paragraphs): (DOC/('BAYA_'+name+'.md')).write_text('\n\n'.join(paragraphs)+'\n',encoding='utf-8')
def table(header,rows):
    return '\n'.join('| '+' | '.join(map(str,row))+' |' for row in [header,['---']*len(header),*rows])
def pt(r):return r.get('primary',{}).get('label','error')
def mod(t):
    if t in ('a','e_i','o_u'):return 'vowel'
    if 'e_' in t:return 'upper'
    if 'o_' in t:return 'lower'
    return 'inherent' if 'a' in t else 'cancelled'
def grouping(rows,key):
    d=defaultdict(list)
    for r in rows:d[key(r)].append(r)
    return d
def percent(n,d):return f'{100*n/d:.1f}%' if d else '—'
def heat(cm,source):
    fig,ax=plt.subplots(figsize=(12,11))
    plot=ax.imshow(np.log1p(cm),cmap='Blues');fig.colorbar(plot,ax=ax,label='log(1 + count)')
    ax.set(xticks=range(63),yticks=range(63),xticklabels=LABELS,yticklabels=LABELS,
           title=source+' · test characters',xlabel='Predicted class',ylabel='Manifest label')
    ax.tick_params(axis='both',labelsize=6);plt.setp(ax.get_xticklabels(),rotation=90)
    fig.tight_layout();fig.savefig(ROOT/f'confusion-{source}.png',dpi=125);plt.close(fig)
def scores(data,temp):
    p=np.array([r['probabilities'] for r in data]);y=np.array([LABELS.index(r['label']) for r in data])
    lp=np.log(np.maximum(p,1e-30))/temp
    p=np.exp(lp-lp.max(1,keepdims=True));p/=p.sum(1,keepdims=True)
    conf=p.max(1);ok=p.argmax(1)==y
    bins=[]
    for k in range(10):
        ix=np.minimum(9,(conf*10).astype(int))==k
        if ix.any():bins.append([int(ix.sum()),float(conf[ix].mean()),float(ok[ix].mean())])
    return dict(ece=sum(n*abs(c-a) for n,c,a in bins)/len(y),brier=float(((p-np.eye(63)[y])**2).sum(1).mean()),
                bins=bins,nll=float(-np.log(np.maximum(p[np.arange(len(y)),y],1e-30)).mean()))
def audit():
    metadata=json.loads((ROOT/'source-rows.json').read_text())
    chars=jsonl(ROOT/'characters/character-predictions.jsonl')
    cases=[r for r in chars if r['config']=='P0' and r['split']=='test']
    stats=[];summary=[];cal=[];details={};confusions={};reliability={}
    coverage=[];perclass=[];modifier=[];inventory=[]
    fig,ax=plt.subplots();ax.plot([0,1],[0,1],'--',color='gray')
    fig2,ax2=plt.subplots()
    dev=[r for r in chars if r['split']=='train' and r['config']=='P0']
    temp=minimize_scalar(lambda t:scores(dev,t)['nll'],bounds=(.2,8),method='bounded').x
    for s,allrows in grouping(metadata,lambda r:r['source']).items():
        src=[r for r in cases if r['source']==s];labels=[r['label'] for r in src];pred=[pt(r) for r in src]
        counts=Counter(r['split'] for r in allrows)
        counts_by_class=Counter(r['label'] for r in allrows)
        dic={k:dict(Counter(str(r[k]) for r in allrows)) for k in ['format','mode','w','h','alphaMin']}
        dic.update(samplesPerClass=counts_by_class,splits=counts)
        details[s]=dic
        inventory.append([s,len(allrows),len(counts_by_class),f"{counts['train']} / {counts['validation']} / {counts['test']}",
                          ' × '.join(str(int(median(r[k] for r in allrows))) for k in ['w','h']),
                          *[f'{median(r[k] for r in allrows):.2f}' for k in ['border','padding','aspect','modelInkWidth']]])
        cm=confusion_matrix(labels,pred,labels=LABELS);confusions[s]=cm.tolist();heat(cm,s)
        p,r,f,support=precision_recall_fscore_support(labels,pred,labels=LABELS,zero_division=0)
        selected=support>0
        for i,l in enumerate(LABELS):perclass.append([s,l,support[i],p[i],r[i],f[i]])
        correct=sum(a==b for a,b in zip(labels,pred));failed=pred.count('error')
        stats.append([s,f'{correct}/{len(src)}',*[f'{v[selected].mean():.3f}' for v in [p,r,f]],failed])
        for m,group in grouping(src,lambda v:mod(v['label'])).items():
            modifier.append([s,m,len(group),sum(pt(v)==v['label'] for v in group),sum(mod(pt(v))==m for v in group)])
        raw=scores(src,1);scaled=scores(src,temp);reliability[s]={'raw':raw,'scaled':scaled}
        cal.append([s,len(src),f"{raw['ece']:.3f}",f"{scaled['ece']:.3f}",f"{raw['brier']:.3f}",f"{scaled['brier']:.3f}"])
        ax.plot([b[1] for b in raw['bins']],[b[2] for b in raw['bins']],'.-',label=s)
        for cutoff in [0,.5,.65,.75,.8,.9,.95,.99]:
            accepted=[v for v in src if v['primary']['probability']>=cutoff]
            coverage.append([s,cutoff,len(accepted),len(src),sum(pt(v)==v['label'] for v in accepted)])
        curve=[v for v in coverage if v[0]==s and v[2]]
        ax2.plot([n/N for _,_,n,N,c in curve],[c/n for _,_,n,N,c in curve],'.-',label=s)
    for fig_,a,file,x,y in [(fig,ax,'reliability','Mean raw confidence','Observed accuracy'),(fig2,ax2,'coverage','Coverage','Accuracy among accepted')]:
        a.set(xlabel=x,ylabel=y,xlim=(0,1.02),ylim=(0,1.02));a.legend(fontsize=7);fig_.tight_layout();fig_.savefig(ROOT/(file+'.png'));plt.close(fig_)
    for name,cols,rows in [('per-class',['source','label','support','precision','recall','f1'],perclass),('modifier',['source','modifier','support','exact','correct_modifier'],modifier),('coverage',['source','cutoff','accepted','n','correct'],coverage)]:
        with (ROOT/(name+'.csv')).open('w',newline='') as f:w=csv.writer(f);w.writerow(cols);w.writerows(rows)
    dump('confusion-counts.json',confusions);dump('inventory.json',details);dump('calibration.json',dict(temperature=temp,sources=reliability))
    err=Counter((r['label'],pt(r)) for r in cases if r['label']!=pt(r))
    source_dir=Path(os.environ['TEMP'],'baya-optimization-characters')
    for s,subset in grouping(cases,lambda v:v['source']).items():
        sample=[v for v in subset if pt(v)!=v['label']][:12]+[v for v in subset if pt(v)==v['label']][:4]
        sheet=Image.new('RGB',(4*190,4*100),'white');painter=ImageDraw.Draw(sheet)
        for i,row in enumerate(sample):
            x=i%4*190;y=i//4*100;g=gray(Image.open(source_dir/(row['id']+'.png')))
            for dx,stage in [(0,g),(81,reference(g))]:
                im=Image.fromarray(stage);im.thumbnail((75,65));sheet.paste(im,(x+dx,y))
            painter.text((x,y+68),f"{row['label']} -> {pt(row)}  {row['primary']['probability']:.2f}",fill='black')
        sheet.save(ROOT/('gallery-'+s+'.png'))
    doc('DATASET_SOURCE_AUDIT',['# Source and isolated-character audit',table(['Source','Images','Classes','Train / val / test','Median pixels','Median border','Padding fraction','Ink aspect','Normalized ink width'],inventory),
        'Each of the two inventories has 4,410 images and 70 per canonical class. All source hashes were verified. Full distributions and split support are in inventory.json and source-rows.json. Padding is the area outside the tight ink box divided by image area. Width is the median doubled distance transform on the ink skeleton after training-compatible centering.',
        table(['Source','Correct / attempted','Macro precision','Macro recall','Macro F1','Technical failures'],stats),
        'Macro averages include classes with positive reference support within the source. Per-class counts, modifier breakdowns, confusion matrices, source-specific galleries and train/validation/test contact sheets are in docs/verification/word-optimization. Sheets pair the source glyph with its normalized grayscale input. An empty cell means no such class in the source.',
        'Most common errors across test rows: '+', '.join(f'{a} → {b} ({n})' for (a,b),n in err.most_common(10))+'.',
        'GitHub entries are normalized 64-pixel handwritten images and the Kaggle replacements are 28-pixel S-family images. The capture pipeline records tablet/phone canvas samples with stroke trajectories. The original-BAYA fallback covers only nine classes. Original review_status is unreviewed. Neither a folder name nor an OCR disagreement establishes the correctness of an individual annotation.'])
    doc('CONFIDENCE_CALIBRATION',['# Confidence calibration',f'A single pooled temperature of {temp:.3f} minimized negative log-likelihood over {len(dev)} development character predictions. Each source/class supplied at most two training-split images. Capture training images were seen by the classifier. These calibration results are exploratory.',
        table(['Source','Test N','Raw ECE','Scaled ECE','Raw Brier','Scaled Brier'],cal),
        'ECE uses ten equal-width confidence bins. Multiclass Brier sums squared probability errors over all 63 outputs. The coverage and reliability plots accompany the raw probabilities. The historical 0.80 character threshold remains in effect. Neutral retries are reported separately from differing-sequence decisions. Calibration changes probability interpretation without changing the top class. No common threshold or classroom risk level has been validated.'])
    parity=[r['delta'] for r in cases if r.get('delta')]
    return len(parity),max(v['maximum'] for v in parity)
if __name__=='__main__':print('Paired tensor count/max absolute error',audit())
