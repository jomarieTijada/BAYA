"""Local priority estimates only. Never generate a reviewer decision or change the queue."""
from collections import defaultdict
import math
import numpy as np
from PIL import Image, ImageDraw

READINGS = {"da_ra":"DA/RA", "de_di":"DE/DI/RE/RI", "do_du":"DO/DU/RO/RU", "d":"D/R"}


def display_name(token):
    return READINGS.get(token, token.upper().replace("_", "/"))


def thumbnail(row):
    # Compare normalized centerlines across prompts without requiring a model or new files.
    paths = [[(x*row["width"], y*row["height"]) for x,y in line] for line in row["strokes"]]
    xs,ys = zip(*(p for line in paths for p in line))
    w,h = max(xs)-min(xs), max(ys)-min(ys)
    scale = 19 / max(w,h,1e-8)
    dx,dy = 11.5-scale*(min(xs)+max(xs))/2, 11.5-scale*(min(ys)+max(ys))/2
    image = Image.new("L",(24,24))
    draw = ImageDraw.Draw(image)
    for path in paths:
        points = [(x*scale+dx,y*scale+dy) for x,y in path]
        draw.line(points,fill=255,width=2)
        if len(set(points))==1:
            x,y = points[0]
            draw.ellipse((x-1,y-1,x+1,y+1),fill=255)
    return np.asarray(image,dtype=np.float32).ravel(), (math.log((w+1)/(h+1)),len(paths))


def screen(items):
    if not items:
        return {}
    groups = defaultdict(list)
    for i,row in enumerate(items):
        groups[row["target"]].append(i)
    masks, features = zip(*(thumbnail(row) for row in items))
    values = np.asarray(features)
    def unit(a):
        return a / np.maximum(np.linalg.norm(a,axis=1,keepdims=True),1e-8)
    vectors = unit(np.stack(masks))
    centroids = unit(np.stack([vectors[idx].mean(axis=0) for idx in groups.values()]))
    similarity = vectors @ centroids.T
    result = {}
    for col, indices in enumerate(groups.values()):
        sub = values[indices]
        center = np.median(sub,axis=0)
        spread = np.maximum(np.median(abs(sub-center),axis=0),[.12,1])
        deviation = np.max(abs(sub-center)/spread,axis=1)
        for i,delta in zip(indices,deviation):
            row = items[i]
            own = float(similarity[i,col])
            margin = float(similarity[i].max()) - own
            reasons = []
            score = 1-own + min(delta,6)*.09 + 4*margin
            if margin > .06:
                reasons.append("Closer to another character")
            if delta > 3 or own < .45:
                reasons.append("Unusual shape")
            if row.get("group")=="retry":
                score += .9
                reasons.append("Recognition retry")
            if row.get("geometry",{}).get("screen") in ("unavailable","not_separate"):
                score += .24
                reasons.append("Check mark")
            if row.get("flags"):
                score += .6
                reasons.append("Source flag")
            result[row["sample_id"]] = (score, reasons)
    return result
