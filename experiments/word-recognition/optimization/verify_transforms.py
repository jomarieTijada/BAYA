"""Check applicable P1–P4 invariants on every isolated test image using the notebook warp."""
import argparse
import json
from collections import Counter
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from source_audit import ROOT, gray, reference


def check(directory):
    counts=Counter()
    for row in json.loads((directory/'characters.json').read_text()):
        if row['split']!='test':
            continue
        g=gray(Image.open(directory/(row['id']+'.png')))
        expected=reference(g)
        # Use the method under test independently of the production TypeScript sampler.
        rim=np.concatenate((g[0],g[-1],g[:,0],g[:,-1]))
        corrected=255-g if np.median(rim)<128 else g
        x,y,w,h=cv2.boundingRect((g<225).astype(np.uint8))
        # Equal X/Y scale, tight ink center and training border of 17% per side.
        side=max(10,w,h)
        factor=160/(side+2*(.17*side))
        center=np.array([x+(w-1)/2,y+(h-1)/2])
        M=np.array([[factor,0,80-factor*center[0]],[0,factor,80-factor*center[1]]],dtype=np.float32)
        normalized=cv2.warpAffine(g,M,(160,160),flags=cv2.INTER_LINEAR,borderValue=255)
        counts['tested']+=1
        counts['polarityChanges']+=int(not np.array_equal(g,corrected))
        counts['geometryTensorDifferences']+=int(not np.array_equal(expected,normalized))
    (ROOT/'preprocessing-invariants.json').write_text(json.dumps(counts,indent=2))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('directory',type=Path)
    check(parser.parse_args().directory)
