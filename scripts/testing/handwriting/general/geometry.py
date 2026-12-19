"""Offline structural probes. All distances are in production 160px crop coordinates."""
import base64
from functools import lru_cache
from itertools import combinations
import cv2
import numpy as np
from skimage.morphology import skeletonize
from cases import ROOT, KNOWN

cv2.setNumThreads(1)
RADIUS = 7  # BAYA spatial tolerance
N = 160
# Symmetric closing avoids a translation artifact with even-sized kernels.
DISK = cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*(RADIUS//2)+1,)*2)


def mask_from_row(row):
    return np.unpackbits(np.frombuffer(base64.b64decode(row['mask']),np.uint8),
                         bitorder='little').reshape(N,N)


def regions(mask):
    closed=cv2.morphologyEx(mask,cv2.MORPH_CLOSE,DISK)
    _,_,stats,_=cv2.connectedComponentsWithStats(closed)
    bodies=int(np.sum(stats[1:,cv2.CC_STAT_AREA]>=RADIUS**2))
    _,_,holes,_=cv2.connectedComponentsWithStats(1-closed)
    loops=sum(int(x>0 and y>0 and x+w<N and y+h<N and area>=RADIUS**2) for x,y,w,h,area in holes[1:])
    return bodies,loops


class Profile:
    def __init__(self, mask):
        self.mask=mask
        self.skel=skeletonize(mask!=0).astype(np.uint8)
        self.points=np.column_stack(np.nonzero(self.skel))
        self.distance=cv2.distanceTransform(1-self.skel,cv2.DIST_L2,cv2.DIST_MASK_PRECISE)
        # Count connected sectors around each skeleton pixel, clustering nearby forks.
        ring=np.stack([np.roll(self.skel,(y,x),(0,1)) for y,x in
                       [(-1,0),(-1,1),(0,1),(1,1),(1,0),(1,-1),(0,-1),(-1,-1)]])
        degree=((ring==1)&(np.roll(ring,1,0)==0)).sum(axis=0)
        endpoints=int(((degree==1)&(self.skel>0)).sum())
        forks=cv2.dilate(((degree>2)&(self.skel>0)).astype(np.uint8),DISK)
        junctions=cv2.connectedComponents(forks)[0]-1
        self.topology=np.array([endpoints,junctions,*regions(mask)])
        # Reconstruct a fixed-width contour to suppress pen-width differences.
        contours,_=cv2.findContours(cv2.dilate(self.skel,DISK),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
        self.bends=sum(len(cv2.approxPolyDP(c,RADIUS,True)) for c in contours)
        self.complexity=sum(cv2.arcLength(c,True) for c in contours)/max(1,len(self.points))
        self.near=cv2.boxFilter(self.skel,cv2.CV_32F,(4*RADIUS+1,)*2,normalize=False)


@lru_cache(maxsize=252)
def reference(label,index):
    image=cv2.imread(str(ROOT/'reference_templates'/label/f'{index:02}.png'),cv2.IMREAD_GRAYSCALE)
    assert image.shape==(N,N)
    return Profile((255-image>30).astype(np.uint8))


def directed(a,b,dx,dy):
    y,x=a.points.T
    distances=b.distance[np.clip(y-dy,0,N-1),np.clip(x-dx,0,N-1)]
    residual=np.zeros_like(b.distance)
    residual[y,x]=distances
    sums=cv2.boxFilter(residual,-1,(4*RADIUS+1,)*2,normalize=False)
    # Sliding neighbourhoods centred on occupied pixels. Short spurs need
    # support from nearby ink, rather than dominating as isolated pixels.
    local=sums[y,x]/np.maximum(RADIUS,a.near[y,x])
    return float(distances.mean()),float(local.max())


def trajectory(lines,a):
    pts=np.vstack(lines)
    span=np.ptp(pts,axis=0).max()
    start=(pts.max(axis=0)+pts.min(axis=0))/2
    # Map raw paths to the skeleton envelope for approximate local diagnostics.
    scale=np.ptp(a.points,axis=0).max()/max(1e-6,span)
    center=(a.points.max(axis=0)+a.points.min(axis=0))[::-1]/2
    paths=[(np.array(line)-start)*scale+center for line in lines]
    travel=sum(np.linalg.norm(np.diff(line,axis=0),axis=1).sum() for line in paths)
    # Length divided by unique skeleton support. Independent of lift order and direction.
    return float(travel/max(len(a.points),1)),paths


def compare(a,b,dx=0,dy=0,paths=()):
    extra,local_extra=directed(a,b,dx,dy)
    missing,local_missing=directed(b,a,-dx,-dy)
    delta=np.abs(a.topology-b.topology)
    # Largest unsupported path length, independent of sample frequency.
    stray=0.
    for line in paths:
        xy=np.clip(np.rint(line-[dx,dy]).astype(int),0,N-1)
        far=b.distance[xy[:,1],xy[:,0]]>2*RADIUS
        stray=max(stray,float(np.linalg.norm(np.diff(line,axis=0),axis=1)[far[1:]&far[:-1]].sum()))
    return dict(extra=extra,missing=missing,localExtra=local_extra,localMissing=local_missing,
                endpoints=int(delta[0]),forks=int(delta[1]),regions=int(delta[2]),loops=int(delta[3]),
                bends=abs(a.bends-b.bends),contour=abs(a.complexity-b.complexity),stray=stray)


def features(row,lines):
    a=Profile(mask_from_row(row))
    retrace,paths=trajectory(lines,a)
    return [dict(**compare(a,reference(row['label'],r['referenceIndex']),r['dx'],r['dy'],paths),
                 retrace=retrace) for r in row.get('refs',[])]


def diversity():
    result={}
    for label in KNOWN:
        refs=[reference(label,i) for i in range(4)]
        pairs=[compare(a,b) for a,b in combinations(refs,2)]
        mean=[(m['extra']+m['missing'])/2 for m in pairs]
        result[label]=dict(pairDistance=[round(v,3) for v in mean],
                           topology=[p.topology.tolist() for p in refs])
    return result
