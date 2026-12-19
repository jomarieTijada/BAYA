"""Unscored screenshot probes and controlled mark edits for every modified label."""
from cases import MARKS, KNOWN
import json, sys
from pathlib import Path

# Approximate visible centrelines in the supplied screenshots, no device identifiers.
SKETCHES = [
 ('da_ra', 'angular', [
  [(867,405),(880,416),(907,429),(937,431),(1007,422),(1061,420),(1080,422),(1096,432),(1098,441),(1081,470),(1120,479),(1132,484),(1136,494)],
  [(930,410),(911,448),(890,501),(881,544),(863,629),(864,638),(879,635),(921,616),(965,603),(1005,598),(1044,598),(1082,605),(1119,615)]]),
 ('a', 'uneven-bars', [
  [(846,388),(870,381),(892,380),(907,384),(920,396),(922,411),(913,451),(889,516),(878,566),(877,598),(880,618),(894,633),(919,639),(944,638),(962,633),(981,615),(993,588),(1002,548),(1011,486),(1027,432),(1046,401),(1074,382),(1104,378),(1129,365)],
  [(867,447),(897,436),(903,452),(924,447),(953,452),(974,452)],
  [(854,502),(884,495),(913,499),(930,513)]]),
 ('ba', 'lobes', [
  [(984,372),(963,372),(943,379),(913,405),(879,448),(852,494),(838,527),(835,558),(838,579),(851,588),(870,588),(901,581),(928,567),(928,591),(935,616),(948,631),(973,638),(1004,637),(1029,626),(1043,606),(1052,578),(1053,545),(1062,560),(1084,563),(1105,557),(1126,539),(1136,516),(1136,505)],
  [(1001,381),(1015,372),(1040,367),(1069,368),(1094,375),(1123,395),(1144,414),(1156,434),(1166,436),(1174,453),(1176,474),(1169,493),(1156,508),(1141,512)]]),
 ('a', 'tall-sweep', [
  [(834,399),(858,400),(883,409),(895,421),(902,445),(897,481),(874,547),(872,570),(881,594),(900,615),(919,624),(940,621),(964,609),(984,589),(1006,559),(1022,507),(1034,397),(1042,362),(1061,334),(1083,312),(1107,297),(1128,295),(1143,304),(1149,327)],
  [(876,450),(903,445),(934,451)],[(872,488),(896,497),(928,503)]])
]


def supplement(rows):
    bases={base:label for label,(base,role) in MARKS.items() if role=='none'}
    for split in ('validation','test'):
        originals={r['target']:r for r in rows if r['split']==split and r['variant']=='original'}
        for label in KNOWN:
            base,role=MARKS[label]
            if base not in bases or role=='none':
                continue
            source=originals[bases[base]]
            points=sum(source['lines'],[])
            xs,ys=zip(*points)
            scale=.46/max(max(xs)-min(xs),max(ys)-min(ys))
            cx,cy=(min(xs)+max(xs))/2,(min(ys)+max(ys))/2
            body=[[(.5+scale*(x-cx),.5+scale*(y-cy)) for x,y in l] for l in source['lines']]
            def sign(x,y):
                return [[(x-.044,y),(x+.044,y)],[(x,y-.044),(x,y+.044)]] if role=='virama' else [[(x,y)]]
            y=.16 if role=='above' else .84
            for variant,mark in [('paired-mark',sign(.5,y)),('paired-duplicate',sign(.4,y)+sign(.6,y)),
                                 ('paired-shift',sign(.5,1-y)),('paired-omission',[])]:
                yield dict(split=split,source=source['source'],target=label,variant=variant,lines=body+mark)
    for label,name,lines in SKETCHES:
        # Preserve aspect ratio by padding the shorter axis with whitespace.
        yield dict(split='regression',source=name,target=label,variant='screenshot',
                   lines=[[((x-498)/962,(y-262)/962) for x,y in l] for l in lines])


if __name__=='__main__':
    folder=Path(sys.argv[1])
    extra=folder/'supplement'
    extra.mkdir(exist_ok=True)
    with (folder/'cases.jsonl').open() as source, (extra/'cases.jsonl').open('x') as output:
        for row in supplement(list(map(json.loads,source))):
            print(json.dumps(row,separators=(',',':')),file=output)

    direct=folder/'direct'
    direct.mkdir(exist_ok=True)
    with (direct/'cases.jsonl').open('x') as output:
        for directory in (folder,extra):
            with (directory/'cases.jsonl').open() as source:
                for line in source:
                    if json.loads(line)['split']!='validation':
                        output.write(line)
