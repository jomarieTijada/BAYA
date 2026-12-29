import os,sys,random,json,math,hashlib,time,zipfile,io,shutil,gc,platform,datetime
from collections import Counter,defaultdict
from pathlib import Path
import numpy as np
import pandas as pd
from PIL import Image
import matplotlib.pyplot as plt
import torch,torchvision
import torch.nn.functional as F
from torch.utils.data import DataLoader,Dataset
from tqdm.auto import tqdm
import sklearn,cv2,onnxruntime
from sklearn.metrics import precision_recall_fscore_support,confusion_matrix
from ai_edge_litert.interpreter import Interpreter

def dump(path,value):
    def cast(x):
        if isinstance(x,np.ndarray):return x.tolist()
        if isinstance(x,np.generic):return x.item()
        raise TypeError(type(x))
    path.write_text(json.dumps(value,indent=2,allow_nan=False,default=cast),encoding="utf-8")

def filehash(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest() if hasattr(hashlib,'file_digest') else hashlib.sha256(f.read()).hexdigest()

def fingerprint(data):
    return hashlib.sha256(json.dumps(data,sort_keys=True,allow_nan=False).encode()).hexdigest()

def seed_all(seed):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)
    torch.backends.cudnn.benchmark=False
    torch.backends.cudnn.deterministic=True
    torch.use_deterministic_algorithms(True,warn_only=True)

def rng_for(*parts):
    return np.random.default_rng(int(fingerprint([SEED,*parts])[:16],16))

def figure(path):
    plt.savefig(path,dpi=130 if SMOKE else 320,bbox_inches='tight',facecolor='white')
    plt.close()

def batch_tensor(images):
    x=torch.from_numpy(np.stack(images)).float().unsqueeze(1)
    return ((1-x/255)-torch.tensor([.485,.456,.406])[None,:,None,None])/torch.tensor([.229,.224,.225])[None,:,None,None]

def setup():
    seed_all(SEED)
    torch.set_num_threads(max(1,min(4,os.cpu_count() or 1)))
    cv2.setNumThreads(1)
    if MODE not in ('experimental','reviewed') or SEED<0 or EPOCHS<1 or MICRO<4 or MICRO%2 or 32%MICRO:
        raise ValueError("Choose a valid mode and even microbatch dividing 32")
    for p in (MODEL,REPORT,PRIVATE,FIG):
        p.mkdir(exist_ok=True,parents=True)
    if (MODEL/'RELEASE_STATUS.json').exists():
        raise FileExistsError("Completed run. Choose a fresh run name.")
    print("Candidate",VARIANT,"smoke" if SMOKE else "full",DEVICE,ROOT)
    print(torch.__version__,torchvision.__version__,torch.cuda.get_device_name(0) if torch.cuda.is_available() else platform.processor())
    print("Versions",sys.version.split()[0],np.__version__,sklearn.__version__,onnxruntime.__version__)
    print("Backbone sanity",torchvision.ops.nms(torch.tensor([[0.,0.,2.,2.]]),torch.tensor([1.]),.5).tolist())
