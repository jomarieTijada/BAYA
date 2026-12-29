"""Create synthetic pointer trajectories from the project's glyph guides."""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from skimage.morphology import skeletonize


def paths(label):
    guides = Path(__file__).resolve().parents[2] / "apps/mobile/assets/illustrations/baybayin/guides-1024"
    glyph = Image.open(guides / (label+".png")).convert("RGBA")
    paper = Image.new("L",glyph.size,255)
    paper.paste(glyph.convert("L"),mask=glyph.getchannel("A"))
    binary = np.asarray(paper) < 160
    y,x = np.where(binary)
    binary = binary[y.min():y.max()+1,x.min():x.max()+1]
    h,w = binary.shape
    scale = 120/max(h,w)
    small = cv2.resize(binary.astype("uint8"),(round(w*scale),round(h*scale)))
    lines = skeletonize(small>0).astype("uint8")
    contours,_ = cv2.findContours(lines,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    result = []
    for contour in contours:
        points = cv2.approxPolyDP(contour,0.9,False).reshape(-1,2)
        result.append([[round((x+0.5+(120-small.shape[1])/2)/120,4),
                        round((y+0.5+(120-small.shape[0])/2)/120,4)] for x,y in points])
    return result


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("out",type=Path)
    args=parser.parse_args()
    (args.out/"qa-strokes.json").write_text(json.dumps({k:paths(k) for k in ("ba","ta","ma","bo_bu","be_bi")}))
