"""CPU-only research experiment. Never selects or modifies an app model."""
from collections import Counter, defaultdict
from dataclasses import asdict, dataclass
import json
from pathlib import Path
import random
import sys

import numpy as np
import sklearn
from sklearn.metrics import confusion_matrix, precision_recall_fscore_support
import torch
from torch import nn
from torch.nn import functional as F
from torchvision.models import resnet18

from ml.v7 import capture
from ml.v7.review import CLASSES, KNOWN, FORMS, LABELS, LABEL_PATH, ROOT, preflight, require, sha


@dataclass(frozen=True)
class Config:
    seed: int = 20261227
    epochs: int = 20
    batch: int = 16
    lr: float = 0.0003
    augment: bool = False
    balance: bool = False
    triplet_weight: float = 0.0


def check_reserved(rows, roster):
    require(isinstance(roster, list) and roster and
            all(isinstance(w, str) and w.strip() == w and w for w in roster)
            and len(set(map(str.casefold,roster))) == len(roster)
            and not set(map(str.casefold,roster)).intersection(r["writer_id"].casefold() for r in rows),
            "Reserve confirmed, disjoint final writer codes before fitting")


def pair_pools(rows):
    """Cross-writer positives, reviewed same-label defects and different same-base forms."""
    train = [i for i,r in enumerate(rows) if r["split"] == "train" and r["observed"] in KNOWN]
    by_base = defaultdict(list)
    for i in train:
        by_base[FORMS[rows[i]["observed"]][0]].append(i)
    result = {}
    for i in train:
        r = rows[i]
        if not r["valid"]:
            continue
        y = r["observed"]
        positives, negatives = [], []
        for j in by_base[FORMS[y][0]]:
            candidate = rows[j]
            same = candidate["observed"] == y
            if candidate["valid"] and same and candidate["writer_id"] != r["writer_id"]:
                positives.append(j)
            if (same and not candidate["valid"]) or (not same and candidate["valid"]):
                negatives.append(j)
        if positives and negatives:
            result[i] = positives, negatives
    return result


def references(rows, embeddings, token):
    pool = [i for i,r in enumerate(rows) if r["split"] == "train" and r["valid"]
            and r["observed"] == token]
    require(len({rows[i]["writer_id"] for i in pool}) >= 4, "Four distinct writers required")
    center = embeddings[pool].mean(0)
    selected = [max(pool, key=lambda i: embeddings[i] @ center)]
    while len(selected) < 4:
        writers = {rows[j]["writer_id"] for j in selected}
        remaining = [i for i in pool if rows[i]["writer_id"] not in writers]
        selected.append(min(remaining, key=lambda i: max(embeddings[selected] @ embeddings[i])))
    return selected


def best_epoch(scores):
    require(len(scores) > 0 and np.isfinite(scores).all(), "Nonfinite validation objective")
    return int(np.argmin(scores)) + 1


def summary(rows, pred, probability, validity, losses):
    truth = np.array([CLASSES.index(r["observed"]) for r in rows])
    authors = np.array([r["writer_id"] for r in rows])
    valid = np.array([r["valid"] for r in rows])
    defect = np.array([r["defect"] for r in rows])
    match = truth == pred
    accepted = (probability >= .80) & (validity >= .50) & (pred != 59)

    def count(mask, correct=False):
        return dict(n=int(mask.sum()), accepted=int((accepted & mask & (match if correct else True)).sum()))

    def rates(mask):
        return dict(valid=count(mask & valid, True), invalid=count(mask & ~valid),
                    invalid_matching=count(mask & ~valid & match & (truth != 59)))

    labels = np.arange(60)
    prec, recall, f1, support = precision_recall_fscore_support(
        truth, pred, labels=labels, zero_division=0)
    return dict(**rates(np.ones(len(rows), bool)), writers=len(set(authors)),
                writer_loss=float(np.mean([losses[authors == w].mean() for w in sorted(set(authors))])),
                top1=float(match.mean()), macro_f1=float(f1.mean()),
                confusion=confusion_matrix(truth, pred, labels=labels).tolist(),
                by_defect={d:rates(defect == d) for d in sorted(set(defect))},
                by_class={y:dict(**rates(truth == i), n=int(support[i]), precision=float(prec[i]),
                                 recall=float(recall[i]), f1=float(f1[i])) for i,y in enumerate(CLASSES)})


class Network(nn.Module):
    def __init__(self):
        super().__init__()
        self.encoder = resnet18(weights=None)
        self.encoder.fc = nn.Identity()
        self.head = nn.Linear(512,60)
        self.embedding = nn.Linear(512,64)
        self.validity = nn.Linear(512,1)

    def forward(self, image):
        features = self.encoder(image)
        return self.head(features), F.normalize(self.embedding(features),dim=1), self.validity(features)


def targets(rows):
    return (torch.tensor([CLASSES.index(r["observed"]) for r in rows]),
            torch.tensor([r["valid"] for r in rows], dtype=torch.float32))


def batch(images):
    return torch.from_numpy(capture.tensor(images))


@torch.no_grad()
def evaluate(model, rows, groups, size):
    model.eval()
    logits, structural = [], []
    for start in range(0,len(rows),size):
        y, _, v = model(batch([g[0] for g in groups[start:start+size]]))
        logits.append(y)
        structural.append(v.flatten())
    y, v = torch.cat(logits), torch.cat(structural)
    label, valid = targets(rows)
    losses = F.cross_entropy(y,label,reduction="none") + F.binary_cross_entropy_with_logits(
        v, valid, reduction="none")
    confidence, prediction = y.softmax(1).max(1)
    metrics = summary(rows, prediction.numpy(), confidence.numpy(), v.sigmoid().numpy(), losses.numpy())
    metrics["top3"] = float((y.topk(3).indices == label[:,None]).any(1).float().mean())
    return metrics


def dump(path, data):
    path.write_text(json.dumps(data, indent=2, allow_nan=False), encoding="utf-8")


def fit(model, rows, groups, cfg, out):
    """One random rendition per original per epoch. Validation always uses untouched originals."""
    train = [i for i,r in enumerate(rows) if r["split"] == "train"]
    val = [i for i,r in enumerate(rows) if r["split"] == "validation"]
    label, valid = targets(rows)
    pools = pair_pools(rows) if cfg.triplet_weight else {}
    require(pools or not cfg.triplet_weight, "No reviewed triplets available")
    optimizer = torch.optim.AdamW(model.parameters(), lr=cfg.lr)
    counts = torch.bincount(label[train], minlength=60).float()
    weights = counts.rsqrt() if cfg.balance else None
    pos = valid[train].sum()
    pos_weight = (len(train)-pos)/pos if cfg.balance else None
    rng = random.Random(cfg.seed)
    history, scores = [], []
    for epoch in range(1,cfg.epochs+1):
        model.train()
        rng.shuffle(train)
        totals = np.zeros(4)
        for start in range(0,len(train),cfg.batch):
            ids = train[start:start+cfg.batch]
            anchors = [i for i,j in enumerate(ids) if j in pools]
            pairs = [rng.choice(p) for i in anchors for p in pools[ids[i]]]
            optimizer.zero_grad(set_to_none=True)
            y,z,v = model(batch([rng.choice(groups[j]) for j in ids+pairs]))
            n = len(ids)
            classification = F.cross_entropy(y[:n], label[ids], weight=weights)
            validity = F.binary_cross_entropy_with_logits(v[:n,0],valid[ids],pos_weight=pos_weight)
            metric = F.triplet_margin_loss(z[anchors], z[n::2], z[n+1::2], margin=.2) if anchors else z.new_zeros(())
            loss = classification + validity + cfg.triplet_weight*metric
            require(torch.isfinite(loss).item(), "Training diverged")
            loss.backward()
            optimizer.step()
            totals += [classification.item()*n, validity.item()*n, metric.item()*len(anchors), len(anchors)]
        report = evaluate(model, [rows[i] for i in val], [groups[i] for i in val], cfg.batch)
        scores.append(report["writer_loss"])
        history.append(dict(epoch=epoch, training_ocr=totals[0]/len(train),
                            training_validity=totals[1]/len(train), triplets=int(totals[3]),
                            training_metric=totals[2]/max(1,totals[3]), validation=report))
        if best_epoch(scores) == epoch:
            torch.save(model.state_dict(), out/"best.pt")
        dump(out/"history.json",history)
    model.load_state_dict(torch.load(out/"best.pt",map_location="cpu",weights_only=True))
    model.eval()
    return best_epoch(scores)


def parity(expected, actual):
    require(len(expected) == len(actual) == 3, "Output count")
    for outputs in (expected,actual):
        for x,shape in zip(outputs,LABELS["output_shapes"], strict=True):
            require(x.dtype == np.float32 and list(x.shape) == shape and np.isfinite(x).all(),
                    "Output shape, precision or finiteness")
        require(abs(np.linalg.norm(outputs[1])-1)<1e-4, "Invalid embedding")
    errors = [float(np.max(np.abs(a-b))) for a,b in zip(expected,actual,strict=True)]

    def decision(outputs):
        y,_,v = outputs
        return int(y.argmax()), bool(torch.from_numpy(y).softmax(1).max() >= .80), bool(v.item() >= 0)

    require(max(errors) <= 1e-4 and decision(expected) == decision(actual), "Numerical or decision mismatch")
    return errors


@torch.no_grad()
def convert(model, validation, out):
    import onnx
    import onnxruntime as ort

    path = out/"candidate.onnx"
    names = LABELS["pytorch_output_order"]
    require(len(validation)>0, "No parity cases")
    model.eval()
    torch.onnx.export(model, batch(validation[:1]), str(path), dynamo=False, opset_version=17,
                      input_names=["image"], output_names=names)
    onnx.checker.check_model(str(path))
    session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    require([x.name for x in session.get_outputs()] == names and len(session.get_inputs()) == 1 and
            session.get_inputs()[0].shape == [1,3,160,160], "ONNX contract mismatch")
    errors = []
    for ink in validation:
        x = batch([ink])
        errors.append(parity([t.numpy() for t in model(x)], session.run(names, {"image":x.numpy()})))
    return dict(onnx=onnx.__version__, runtime=ort.__version__, sha256=sha(path.read_bytes()),
                bytes=path.stat().st_size, cases=len(errors), output_names=names,
                max_abs_error=np.max(errors,axis=0).tolist())


@torch.no_grad()
def bank(model, rows, groups, out, size):
    train = [i for i,r in enumerate(rows) if r["split"]=="train" and r["valid"]]
    z = np.zeros((len(rows),64),np.float32)
    for start in range(0,len(train),size):
        ids = train[start:start+size]
        z[ids] = model(batch([groups[i][0] for i in ids]))[1].numpy()
    indices = [i for y in KNOWN for i in references(rows,z,y)]
    np.savez_compressed(out/"bank.npz", embedding=z[indices], ink=[groups[i][0] for i in indices],
                        sample=[rows[i]["sample_id"] for i in indices])


def run(manifest, reserved, out, config):
    path = Path(manifest)
    rows = preflight(path)
    from ml.review.review import WORK
    mapping = json.loads((WORK/"writers.json").read_bytes())
    check_reserved([dict(writer_id=w) for w in mapping.values()], reserved)
    require(config.epochs >= 1 and config.batch >= 2 and config.lr > 0
            and config.triplet_weight >= 0, "Invalid experiment configuration")
    out = Path(out).resolve()
    require(out.is_relative_to((ROOT/"tmp/baya-v7").resolve()) and not out.exists(),
            "Use a new private directory under tmp/baya-v7")
    torch.set_num_threads(2)
    torch.use_deterministic_algorithms(True)
    torch.manual_seed(config.seed)
    random.seed(config.seed)
    np.random.seed(config.seed)
    groups = capture.prepare(rows,config.seed,config.augment)
    out.mkdir(parents=True,exist_ok=False)
    sources = [Path(__file__), LABEL_PATH, Path(capture.__file__), Path(__file__).with_name("render.mjs"),
               Path(__file__).with_name("review.py"), ROOT/"ml/review/review.py",
               ROOT/"apps/mobile/ml/writingRecognition.ts", ROOT/"apps/mobile/ml/bayaPreprocessing.ts"]
    import hashlib
    digest = hashlib.sha256()
    for group in groups:
        digest.update(bytes([len(group)]))
        for ink in group:
            digest.update(ink.tobytes())
    metadata = dict(contract="baya-v7-research-onnx-1", deployable=False, config=asdict(config),
                    ink_sha256=digest.hexdigest(),
                    classes=CLASSES, split_counts=dict(Counter(r["split"] for r in rows)),
                    derivatives=sum(len(g)-1 for g in groups), manifest_sha256=sha(path.read_bytes()),
                    reserved_sha256=sha(json.dumps(sorted(reserved)).encode()),
                    versions=dict(python=sys.version, torch=torch.__version__, sklearn=sklearn.__version__,
                                  numpy=np.__version__),
                    sources={str(p.relative_to(ROOT)):sha(p.read_bytes()) for p in sources})
    dump(out/"config.json",metadata)
    model = Network()
    epoch = fit(model,rows,groups,config,out)
    if config.triplet_weight:
        bank(model,rows,groups,out,config.batch)
    parity_check = convert(model,[g[0] for r,g in zip(rows,groups,strict=True)
                                  if r["split"]=="validation"],out)
    result = dict(selected_epoch=epoch, parity=parity_check, deployable=False,
                  hashes={p.name:sha(p.read_bytes()) for p in sorted(out.iterdir())})
    dump(out/"result.json", result)
    return result
