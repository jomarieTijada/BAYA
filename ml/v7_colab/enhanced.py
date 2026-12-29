# Candidate B. Keep every extra measure outside the neural input contract.
_ENHANCED_KEYS = ('msssim msssim_unaligned distance chamfer chamfer_extra_mean chamfer_missing_mean '
                  'chamfer_extra_local chamfer_missing_local chamfer_extra_p95 chamfer_missing_p95')
_ENHANCED_CONFIG = dict(
    msssim='Foreground adaptation of https://ece.uwaterloo.ca/~z70wang/publications/msssim.pdf . '
           'Box average 2x2 twice, union foreground max-pooled to preserve tap support. '
           'Geometric mean of mean CS at 160, mean CS at 80, mean SSIM at 40. '
           'Clip each to [0,1]. Equal exponents are an experimental choice.',
    chamfer='Euclidean nearest centerline distance divided by larger bbox side across the pair. '
            'Each direction pools global mean, p95 and largest local mean over both 4x4 cells '
            'and connected components. Average six summaries, score exp(-mean / 0.1).',
    distance='Optional similarity of clipped linear fields max(0,1-EDT/(0.1*pair scale)) '
             'on the aligned 160px canvas. Sum of minima / sum of maxima.',
    limitations='Spatial scale and fusion constants are research settings. No mobile speed claim.')


def _prepare_enhanced(shape,parts):
    y,x = np.nonzero(shape['skeleton'])
    shape['yx'] = (y,x)
    shape['regions'] = (parts[y,x], (y//40)*4+x//40)
    # Padding lets us query even the extreme alignment shifts without clipping.
    anti = np.pad((~shape['skeleton']).astype(np.uint8),6,constant_values=1)
    shape['edt'] = cv2.distanceTransform(anti,cv2.DIST_L2,cv2.DIST_MASK_PRECISE)


def _directed_chamfer(a,b,dx,dy,scale):
    y,x = a['yx']
    d = b['edt'][6+y-dy,6+x-dx]/scale
    def worst(ids):
        return np.max(np.bincount(ids,weights=d)/np.maximum(1,np.bincount(ids)))
    return float(d.mean()),float(np.quantile(d,.95)),max(map(worst,a['regions']))


def _multiscale(a,b,cs):
    region = ((a>30)|(b>30)).astype(np.uint8)
    x,y = a.astype(np.float32),b.astype(np.float32)
    terms = [cs]
    for size in (80,40):
        x,y = [cv2.resize(im,(size,size),interpolation=cv2.INTER_AREA) for im in (x,y)]
        region = region.reshape(size,2,size,2).max(axis=(1,3))
        full,contrast = _foreground_ssim(x,y,region)
        terms.append(contrast if size==80 else full)
    return np.cbrt(np.prod(np.clip(terms,0.,1.)))


def _enhanced_scores(a,b,image,dx,dy,cs,unaligned_cs):
    scale = max(a['scale'],b['scale'])
    extra = _directed_chamfer(a,b,dx,dy,scale)
    missing = _directed_chamfer(b,a,-dx,-dy,scale)
    fa = np.maximum(0.,1-a['edt'][6:166,6:166]/(.1*scale))
    fb = np.maximum(0.,1-b['edt'][6-dy:166-dy,6-dx:166-dx]/(.1*scale))
    ms = _multiscale(a['ink'],image,cs)
    ms0 = _multiscale(a['ink'],b['ink'],unaligned_cs) if dx or dy else ms
    return dict(msssim=ms,msssim_unaligned=ms0,chamfer=np.exp(-np.mean(extra+missing)/.1),
                chamfer_extra_mean=extra[0],chamfer_missing_mean=missing[0],
                chamfer_extra_p95=extra[1],chamfer_missing_p95=missing[1],
                chamfer_extra_local=extra[2],chamfer_missing_local=missing[2],
                distance=np.minimum(fa,fb).sum()/np.maximum(fa,fb).sum())
