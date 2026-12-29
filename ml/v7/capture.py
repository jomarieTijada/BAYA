"""Replay reviewed vectors through the actual V6 capture and preprocessing modules."""
import base64
import json
from pathlib import Path
import subprocess

import cv2
import numpy as np
from skimage.morphology import skeletonize

from ml.v7.review import ROOT, LABELS, require, sha


def render(rows):
    """Send only geometry across the pipe. The headless page blocks all external requests."""
    inputs = [dict(width=r["width"], height=r["height"], strokes=r["strokes"],
                   weight=r.get("weight", 1)) for r in rows]
    batches = [json.dumps(inputs[i:i+32], allow_nan=False) for i in range(0,len(rows),32)]
    result = subprocess.run(["node", str(Path(__file__).with_name("render.mjs"))],
                            cwd=ROOT, input="\n".join(batches), text=True,
                            stdout=subprocess.PIPE, check=True)
    data = [np.frombuffer(base64.b64decode(s, validate=True), np.uint8).reshape(160,160)
            for line in result.stdout.splitlines() for s in json.loads(line)]
    require(len(data) == len(rows), "Capture returned an incomplete batch")
    return data


def tensor(inks):
    gray = 1 - np.asarray(inks, np.float32)[:,None,:,:] / 255
    mean = np.asarray(LABELS["rgb_mean"], np.float32)[None,:,None,None]
    std = np.asarray(LABELS["rgb_std"], np.float32)[None,:,None,None]
    return (gray - mean) / std


def variants(rows, seed):
    """Positive orientation-preserving transforms in physical coordinates, before rasterization."""
    rng = np.random.default_rng(seed)
    edits = []
    for index,r in enumerate(rows):
        if r["split"] != "train" or not r["valid"]:
            continue
        dims = np.array([r["width"],r["height"]])
        paths = [np.asarray(s)*dims for s in r["strokes"]]
        xy = np.concatenate(paths)
        middle = (xy.min(0)+xy.max(0))/2
        # Apply one factor at a time. Negative determinant, large bends and local mark edits are excluded.
        for factor in (.9, 1.1):
            edits.append(dict(source_index=index, width=dims[0].item(), height=dims[1].item(),
                              strokes=r["strokes"], weight=factor))
        shear = rng.uniform(-.05,.05)
        scale = rng.uniform(.96,1.04)
        matrix = np.array([[scale,shear],[0,1/scale]])
        transformed = [((line-middle) @ matrix.T+middle)/dims for line in paths]
        if all(np.all((0 <= s) & (s <= 1)) for s in transformed):
            edits.append(dict(source_index=index, width=r["width"], height=r["height"],
                              strokes=[s.tolist() for s in transformed]))
    return edits


def signature(ink):
    mask = (ink>30).astype(np.uint8)
    fg = cv2.connectedComponents(mask, connectivity=8)[0]-1
    holes = cv2.connectedComponents(1-mask, connectivity=4)[0]-2
    center = skeletonize(mask).astype(np.uint8)
    neighbors = cv2.filter2D(center,-1,np.ones((3,3),np.uint8))-center
    ends = int(((neighbors==1) & (center==1)).sum())
    junctions = cv2.connectedComponents(((neighbors>=3) & (center==1)).astype(np.uint8))[0]-1
    return fg, holes, ends, junctions


def compatible(ink, edited):
    if np.any(edited[[0,-1],:]>30) or np.any(edited[:,[0,-1]]>30):
        return False
    return signature(ink) == signature(edited)


def prepare(rows, seed, augment=False):
    """Each original owns an ink list. Derivatives never change split or become new writers."""
    require(all("weight" not in r for r in rows), "Raw records cannot override pen width")
    additions = variants(rows, seed) if augment else []
    rendered = render(rows + additions)
    owners = {}
    groups = []
    for i,ink in enumerate(rendered[:len(rows)]):
        key = sha(ink.tobytes())
        require(key not in owners, "Matching normalized originals need duplicate adjudication")
        owners[key] = i
        groups.append([ink])
    for q,ink in zip(additions,rendered[len(rows):],strict=True):
        i = q["source_index"]
        key = sha(ink.tobytes())
        if key not in owners and compatible(groups[i][0], ink):
            owners[key] = i
            groups[i].append(ink)
    return groups
