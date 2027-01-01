"""Additional, non-notebook browser controls. Retain all generated examples."""
import json
from collections import defaultdict
from pathlib import Path

def exercise(page, tmp):
    labels=json.loads(Path('apps/mobile/model-bundles/v7a-standard/labels.json').read_bytes())
    mapping=labels['base_modifier_mapping']
    groups=defaultdict(dict)
    trials=defaultdict(list)
    for row in map(json.loads,open(tmp/'cases.jsonl')):
        if 'paths' not in row or row['split']!='validation':continue
        y=row['y']
        base,mark=mapping[labels['classes'][y]]
        x0,y0,x1,y1=row['bbox']
        extent=max(x1-x0,y1-y0)
        for name,w,h,size,cx,cy in [('portraitSmall',390,844,.18,.24,.34),('landscapeLarge',844,390,.90,.47,.50),
                                    ('reversed',512,512,.62,.5,.5),('density3',1170,2532,.63,.5,.5)]:
            scale=size*min(w,h)/extent
            lines=[[[cx+(x-(x0+x1)/2)*scale/w,cy+(v-(y0+y1)/2)*scale/h] for x,v in line] for line in row['physical']]
            if name=='reversed':lines=[line[::-1] for line in lines[::-1]]
            sample=dict(w=w,h=h,paths=lines,y=y)
            trials[name].append(sample)
            if name=='density3':groups[base][mark]=sample
    assert len(trials['reversed'])==59
    for family in groups.values():
        if 'none' not in family:continue
        for mark in ('virama','below','above'):
            plain,marked=family['none'],family[mark]
            trials['missing_'+mark].append(dict(plain,y=marked['y']))
            trials['extra_'+mark].append(dict(marked,y=plain['y']))
            if mark=='virama':
                # One horizontal dash below the unmarked body. No crossing arm.
                paths=plain['paths']+[[[.45,.69],[.55,.69]]]
                trials['dash_for_cross'].append(dict(plain,paths=paths,y=marked['y']))
            else:
                opposite=family['below' if mark=='above' else 'above']
                trials['opposite_kudlit'].append(dict(opposite,y=marked['y']))
                trials['stationary_tap'].append(dict(plain,paths=plain['paths']+[[[.50,.32 if mark=='above' else .68]]],y=marked['y']))
    report={}
    for name,batch in trials.items():
        answers=[page.evaluate('row=>sample(row)',row) for row in batch]
        report[name]={'n':len(batch),'accepted':sum(r['accepted'] for r in answers)}
        print(name,report[name])
    dest=Path('docs/verification/v7a-standard')
    dest.mkdir(exist_ok=True,parents=True)
    (dest/'additional-controls.json').write_bytes((json.dumps(report,indent=2)+'\n').encode())
