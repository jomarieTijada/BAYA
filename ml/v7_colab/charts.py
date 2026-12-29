def _chart_samples(rows):
    return [r for r in rows if r['split']=='train' and r['y']<len(DISPLAY)-1
            and r['kind'] in ('provisional','reviewed_valid') and r.get('usable',True)]


def _chart_image(ax,ink):
    ax.imshow(ink,cmap='gray_r',vmin=0,vmax=255,interpolation='nearest')
    ax.set(xticks=[],yticks=[])
    for s in ax.spines.values():
        s.set_color('#DCE1E6')


def eda_charts(rows,cfg,report_dir,private_dir):
    """Count materialized records, then measure width and size on training positives only."""
    from pathlib import Path
    from collections import Counter
    import io
    import matplotlib.pyplot as plt
    import numpy as np
    from PIL import Image
    report = Path(report_dir)
    gallery = Path(private_dir)/'figures'
    for folder in (gallery,report):
        folder.mkdir(parents=True,exist_ok=True)
    qualifier = 'Smoke subset  /  ' if SMOKE else ''
    train = _chart_samples(rows)
    blue,orange = '#00669B','#B14B00'
    fig,axes = plt.subplots(2,2,figsize=(11,6.4),layout='constrained')
    fig.suptitle(f'{qualifier}Source records in this run  (n = {len(rows):,})',fontsize=15)
    for ax,k,title in zip(axes[0],('split','kind'),('Partition','Supervision')):
        counts = Counter(r[k].replace('_',' ').capitalize() for r in rows)
        bars = ax.barh(list(counts),list(counts.values()),color=blue)
        ax.bar_label(bars,padding=4)
        ax.set(xlim=(0,1.25*max(counts.values())),title=title,xlabel='Records')
    for ax,k,title in zip(axes[1],('session','writer'),('Collection sessions','Verified writers')):
        counts = Counter(r[k] for r in rows if r.get(k) is not None)
        if not counts:
            ax.text(.5,.48,'No verified identities available' if k=='writer' else 'No sessions available',
                    ha='center',transform=ax.transAxes)
            ax.set(xticks=[],yticks=[],title=title)
            continue
        ax.bar(np.arange(1,len(counts)+1),sorted(counts.values(),reverse=True),color=orange)
        ax.set(title=f'{title}  (n = {len(counts)}, {sum(counts.values())} records)',
               xlabel='Rank by record count',ylabel='Records')
    for ax in axes.ravel():
        ax.spines[['top','right']].set_visible(False)
    figure(report/'dataset_distribution.png')

    counts = Counter(r['y'] for r in rows)
    fig,axs = plt.subplots(1,3,figsize=(13,7.5),layout='constrained')
    fig.suptitle(f'{qualifier}Source records by assigned class  (n = {len(rows):,})',fontsize=15)
    for ax,idx in zip(axs,np.array_split(np.arange(len(DISPLAY)),3)):
        bars = ax.barh([DISPLAY[i] for i in idx],[counts[i] for i in idx],color=blue)
        ax.bar_label(bars,padding=3,fontsize=9)
        ax.invert_yaxis()
        ax.set(xlim=(0,1.22*max(counts.values())),xlabel='Records')
        ax.spines[['top','right']].set_visible(False)
    figure(report/'class_distribution.png')

    stats = np.array([_capture_stats(r,v6_png(r)) for r in train])
    fig,axs = plt.subplots(1,2,figsize=(10,3.5),layout='constrained')
    fig.suptitle(f'{qualifier}Training captures before augmentation  (n = {len(train):,})',fontsize=14)
    for ax,col,color,name in zip(axs,stats.T[:2],(blue,orange),
            ('Estimated pen width at a 112 px span (px)','Drawing span / longest canvas side')):
        values = col[np.isfinite(col)]
        if len(values):
            ax.hist(values,bins=24,edgecolor='white',color=color)
            ax.axvline(np.median(values),ls='--',c='black',label=f'Median {np.median(values):.2f}')
            ax.legend(frameon=False)
        ax.set(xlabel=name,ylabel=f'Captures  (n = {len(values):,})')
        ax.spines[['top','right']].set_visible(False)
    figure(report/'training_size_and_width.png')

    # One unmodified source for every available class, paired with seeded training draws.
    selected = {}
    for r in train:
        selected.setdefault(r['y'],r)
    examples = [selected[y] for y in sorted(selected)]
    for start in range(0,len(examples),6):
        page = examples[start:start+6]
        fig,axs = plt.subplots(len(page),6,squeeze=False,figsize=(10,1.45*len(page)+.85))
        fig.suptitle('Training views   /   Augmentation can retain the original',fontsize=14)
        fig.subplots_adjust(left=.14,right=.99,bottom=.02,top=1-.78/fig.get_figheight(),wspace=.07,hspace=.09)
        for ax,t in zip(axs[0],['Capture','V6 PNG','Normalized','Draw 1','Draw 2','Draw 3']):
            ax.set_title(t,fontsize=10)
        for r,axes in zip(page,axs):
            with Image.open(io.BytesIO(r['png'])) as im:
                bg=Image.alpha_composite(Image.new('RGBA',im.size,'white'),im.convert('RGBA'))
                original=255-np.array(bg.convert('L'))
            gen = rng_for('training-gallery',r['id'])
            views = [original,v6_png(r),r['ink']]+[augment(r,cfg,gen) for _ in range(3)]
            for ax,ink in zip(axes,views):
                _chart_image(ax,ink)
            axes[0].set_ylabel(DISPLAY[r['y']],rotation=0,ha='right',va='center',labelpad=8,fontsize=10)
        figure(gallery/f'training_views_{1+start//6:02d}.png')


def enhanced_charts(model,rows,cfg,report_dir,private_dir):
    """Inspect actual trained gates and pooled activations on training examples."""
    from pathlib import Path
    import numpy as np
    import torch
    import torch.nn.functional as F
    import matplotlib.pyplot as plt
    gallery=Path(private_dir)/'figures'
    gallery.mkdir(parents=True,exist_ok=True)
    families={}
    for r in sorted(_chart_samples(rows),key=lambda r:r['y']):
        families.setdefault(MAP[LABELS[r['y']]][1],r)
    chosen=list(families.values())
    images=[r['ink'] for r in chosen]
    n=len(chosen)
    maps={}
    hooks=[]
    pyramid=hasattr(model.pool,'windows')
    def gate(name):
        def save(module,args,out):
            maps[name]=torch.sigmoid(out[:,0]).cpu().numpy()
        return save
    def levels(module,args,out):
        for kernel,stride in model.pool.windows:
            values=F.avg_pool2d(F.relu(out),kernel,stride).mean(1)
            side=values.shape[-1]
            maps[f'{side} × {side}']=values.cpu().numpy()
    was_training=model.training
    try:
        for stage,block in model.after.items():
            hooks.append(block.spatial.register_forward_hook(gate('Stage '+stage)))
        if pyramid:
            hooks.append(model.pool.reduce.register_forward_hook(levels))
        model.eval()
        with torch.inference_mode():
            model(batch_tensor(images).to(next(model.parameters()).device))
    finally:
        for hook in hooks:
            hook.remove()
        model.train(was_training)
    for gates,title,filename in [
            (True,'CBAM spatial gates by stage','cbam_attention'),
            (False,'Spatial pyramid after reduction and ReLU','pyramid_features')]:
        group={k:v for k,v in maps.items() if k.startswith('Stage')==gates}
        if not group:
            continue
        upper=1. if gates else max(1e-8,max(float(v.max()) for v in group.values()))
        fig,axs=plt.subplots(n,len(group)+1,squeeze=False,figsize=(2.2*len(group)+3.8,1.65*n+1),
                             layout='constrained')
        fig.suptitle(title+'  /  Training examples',fontsize=13)
        axs[0,0].set_title('Input')
        for i,(r,axes) in enumerate(zip(chosen,axs)):
            _chart_image(axes[0],r['ink'])
            axes[0].set_ylabel(DISPLAY[r['y']],rotation=0,ha='right',va='center',labelpad=8)
            for ax,(name,arr) in zip(axes[1:],group.items()):
                m=ax.imshow(arr[i],cmap='viridis',vmin=0,vmax=upper,interpolation='nearest')
                ax.set(xticks=[],yticks=[])
                if i==0:
                    ax.set_title(name)
        fig.colorbar(m,ax=axs[:,1:].ravel().tolist(),shrink=.7,
                     label='Sigmoid gate' if gates else 'Mean activation across 64 channels')
        figure(gallery/(filename+'.png'))

    # The example acts as reference. Perturb it using the same renderer as training.
    fig,axs=plt.subplots(n,5,squeeze=False,figsize=(12,1.95*n+1),layout='constrained')
    fig.suptitle('Training pairs  /  Aligned similarity and directional Chamfer distances',fontsize=14)
    for ax,title in zip(axs[0],['Reference','Training view','Similarity','View → reference','Reference → view']):
        ax.set_title(title,fontsize=10)
    for r,axes in zip(chosen,axs):
        gen=rng_for('paired-maps',r['id'])
        view=augment(r,cfg,gen)
        for _ in range(5):
            if not np.array_equal(view,r['ink']):
                break
            view=augment(r,cfg,gen)
        a,b=prepare_shape(view),prepare_shape(r['ink'])
        scores=compare_shape(a,b,r['y'],None)
        dx,dy=int(scores['dx']),int(scores['dy'])
        _chart_image(axes[0],r['ink'])
        _chart_image(axes[1],view)
        axes[0].set_ylabel(DISPLAY[r['y']],rotation=0,ha='right',va='center',labelpad=6)
        bars=axes[2].barh(['SSIM¹','MS-SSIM','Chamfer'],[scores[k] for k in ('ssim','msssim','chamfer')],
                          color=['#00669B','#B14B00','#007458'])
        axes[2].set(xlim=(0,1.3),xticks=[0,.5,1])
        axes[2].bar_label(bars,fmt='%.2f',padding=2,fontsize=8)
        axes[2].tick_params(labelsize=8)
        axes[2].spines[['right','top']].set_visible(False)
        scale=max(a['scale'],b['scale'])
        for ax,src,dst,u,v in [(axes[3],a,b,dx,dy),(axes[4],b,a,-dx,-dy)]:
            y,x=src['yx']
            dist=dst['edt'][6+y-v,6+x-u]/scale
            ax.imshow(src['mask'],cmap='gray_r',vmin=0,vmax=6)
            m=ax.scatter(x,y,c=dist,cmap='plasma',s=7,lw=0,vmin=0,vmax=.2)
            ax.set(xticks=[],yticks=[],xlabel=f'Mean {dist.mean():.3f}   P95 {np.quantile(dist,.95):.3f}')
            ax.xaxis.label.set_size(8)
    fig.colorbar(m,ax=axs[:,3:].ravel().tolist(),shrink=.7,extend='max',label='Distance / larger span')
    fig.supxlabel('¹ SSIM mapped to [0, 1]. Distances use each source’s own coordinates after matching.',fontsize=9)
    figure(gallery/'multiscale_chamfer.png')
