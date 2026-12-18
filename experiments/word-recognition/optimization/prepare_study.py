import argparse
import json
from pathlib import Path

from PIL import Image
from source_audit import gray, thin


def prepare(args):
    args.out.mkdir(parents=True,exist_ok=True)
    cases=[]
    for name,folder in [('mixed',args.mixed),('capture',args.capture)]:
        manifest=json.loads((folder/'manifest.json').read_text())
        for split,n in [('train',34),('test',85)]:
            for row in [r for r in manifest if r['split']==split][:n]:
                for pos,u in enumerate(row['units']):
                    key=f"{name}-{split}-{row['image'][:-4]}-{pos}"
                    with Image.open(folder/u['oracle']) as im:
                        Image.fromarray(thin(gray(im))).save(args.out/(key+'-P5.png'))
                        im.save(args.out/(key+'.png'))
                    cases.append(dict(id=key,source=name,label=u['label'],split=split,cases=['P5','P0'] if split=='train' else ['P5'],parity=None))
    (args.out/'characters.json').write_text(json.dumps(cases))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ['mixed','capture','out']:p.add_argument(k,type=Path)
    prepare(p.parse_args())
