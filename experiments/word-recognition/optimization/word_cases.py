"""Create paired image/prompt cases. Recognition receives pixels and optional strokes only."""
import argparse
import json
import random
import shutil
from collections import defaultdict
from pathlib import Path

from PIL import Image
from source_audit import vocabulary

TARGETS=dict(vocabulary())


def cases(mixed,capture,out):
    out.mkdir(exist_ok=True,parents=True)
    result=[]
    for source,folder in [('mixed',mixed),('capture',capture)]:
        data=json.loads((folder/'manifest.json').read_text())
        test=[r for r in data if r['split']=='test']
        for partition,subset in [('development',[r for r in data if r['split']=='train'][:34]),('regression',test[:85]),('additional',test[85:119])]:
            for r in subset:
                name=source+'-'+r['image']
                shutil.copyfile(folder/r['image'],out/name)
                result.append(dict(image=name,source=source,partition=partition,scenario='correct',written=r['tokens'],
                                   word=r['word'],prompt=r['tokens'],boxes=[u['box'] for u in r['units']],strokes=r.get('strokes',[])))
        bank=defaultdict(list)
        for r in test:
            for unit in r['units']:bank[unit['label']].append(folder/unit['oracle'])
        cases=[
            ('substitution','bata',['ba','la']),('omission','bata',['ba']),
            ('insertion','bata',['ba','na','ta']),('reordering','bata',['ta','ba']),
            ('wrong-base','bata',['pa','ta']),('wrong-modifier','ibon',['e_i','be_bi','n']),
            ('missing-modifier','ibon',['e_i','ba','n']),('extra-modifier','bata',['be_bi','ta']),
            ('different-valid-word','bata',['ma','ta']),('empty','bata',[]),
            ('ambiguous-ink','bata',['ba','ta','unassigned-mark']),('unsupported-form','bata',['ra','ta'])]
        bank['ra']=[Path(__file__).resolve().parents[3] / 'apps/mobile/assets/illustrations/baybayin/guides-1024/ra.png']
        for index,(scenario,target,written) in enumerate(cases):
            for variant in range(6 if written else 1):
                rng=random.Random(8301+index*6+variant)
                pixels=Image.new('L',(110*max(1,len(written)),110),255)
                x=8
                for label in written:
                    if label=='unassigned-mark':
                        pixels.putpixel((x+5,15),0);continue
                    g=Image.open(rng.choice(bank[label])).convert('RGBA')
                    grey=Image.new('L',g.size,255);grey.paste(g.convert('L'),mask=g.getchannel('A'))
                    box=grey.point(lambda v:255 if v<225 else 0).getbbox()
                    grey=grey.crop(box);grey.thumbnail((75,75))
                    y=(110-grey.height)//2
                    pixels.paste(grey,(x,y));x+=grey.width+rng.randint(6,17)
                name=f'{source}-{scenario}-{variant}.png';pixels.save(out/name)
                result.append(dict(image=name,source=source,partition='control',scenario=scenario,written=written,
                                   prompt=TARGETS[target],word=target,strokes=[]))
    (out/'words.json').write_text(json.dumps(result))
    print(len(result),'word cases')


if __name__=='__main__':
    p=argparse.ArgumentParser()
    for name in ['mixed','capture','out']:p.add_argument(name,type=Path)
    a=p.parse_args();cases(a.mixed,a.capture,a.out)
