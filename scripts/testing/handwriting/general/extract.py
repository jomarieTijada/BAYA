"""Turn the private browser cache into same-reference features for analysis."""
import hashlib, json, sys
from pathlib import Path
from geometry import features
from cases import MARKS


def variant_of(row):
    # A disconnected band of an unmodified vowel is never a mark.
    if row['variant'] in ('duplicate','misplaced','wrong-mark') and MARKS[row['target']][1] not in ('above','below','virama'):
        return 'ambiguous-band'
    return row['variant']


def records(directory,split):
    for folder in [directory, directory/'supplement']:
        source=folder/'cases.jsonl'
        digest=hashlib.sha256(source.read_bytes()).hexdigest()
        with (folder/'ocr_snn_ssim_local.jsonl').open() as modern, (folder/'v4.jsonl').open() as old, source.open() as lines:
            for f,expected in [(modern,'v5-hybrid-c70c19bbb2a96594'),(old,'v4-a227ad6ae589926f')]:
                header=json.loads(next(f))
                assert header['bundle']==expected and header['hash']==digest
            for line in lines:
                case=json.loads(line)
                if split=='validation' and case['split']!='validation':
                    break
                current,legacy=json.loads(next(modern)),json.loads(next(old))
                assert all(current[k]==legacy[k]==case[k] for k in ['source','variant','target','split'])
                if current['split']!=split:
                    continue
                current['variant']=variant_of(current)
                if current.get('refs'):
                    current['geometry']=features(current,case['lines'])
                del current['mask']
                current['v4']=legacy
                yield current


if __name__=='__main__':
    root,split=Path(sys.argv[1]),sys.argv[2]
    assert split in {'validation','test','regression'}
    out=root/(split+'.json')
    if out.exists():
        raise FileExistsError(out)
    results=list(records(root,split))
    assert results
    out.write_text(json.dumps(results,separators=(',',':')))
    print(split,len(results))
