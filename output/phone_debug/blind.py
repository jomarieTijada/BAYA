"""Private review sheet for the validity-only cases and same-target controls."""
exec(open('replay.py').read().split("with open('replay")[0])
from collections import Counter
import random,io,base64
out=pathlib.Path('recheck')
rows=[]
for a in csv.DictReader((out/'remaining.csv').open()):
 if a['checks']=='validity': rows.append((a['target'],'validity','P'+a['id'],pathlib.Path('rasters/'+a['id']+'.png').read_bytes()))
assert len(rows)==25
targets=set(r[0] for r in rows)
for a in csv.DictReader((out/'phone.csv').open()):
 if a['target'] in targets and a['accepted']=='True':
  rows.append((a['target'],'pass','P'+a['id'],pathlib.Path('rasters/'+a['id']+'.png').read_bytes()))
counts=Counter()
controls=list(csv.DictReader((out/'controls.csv').open()))
for i,line in enumerate((out/'cases.jsonl').open()):
 a=json.loads(line); t=a['target'];k=a['kind']
 assert a['split'] in ('validation','synthetic','reference','raster')
 if t not in targets or a['split']!='validation' or counts[t,k]>=2:continue
 c=rt.capture(B,paths=a['paths'],w=a['w'],h=a['h'],target=t)
 if not c['usable']:continue
 assert hashlib.sha256(c['ink'].tobytes()).hexdigest()==controls[i]['mask']
 b=io.BytesIO();Image.fromarray(255-c['ink']).save(b,format='PNG')
 rows.append((t,k,'D'+str(i),b.getvalue()));counts[t,k]+=1
assert len(rows)==61
random.Random(722).shuffle(rows)
with (out/'review-key.csv').open('w',newline='') as f:
 w=csv.writer(f);w.writerow(['number','target','source','id'])
 for i,(t,k,j,_) in enumerate(rows,1):w.writerow([i,t,k,j])
with (out/'blind.html').open('w',encoding='utf8') as f:
 print("""<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Baybayin handwriting review</title><style>body{font:17px system-ui;color:#132d30;background:#eef4ef;max-width:920px;margin:auto;padding:16px}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(245px,1fr));gap:12px}article{padding:18px;background:white;border-radius:10px;break-inside:avoid}img,select,input{display:block;margin:auto}select,input,button{box-sizing:border-box;font:inherit;width:100%;padding:8px;margin-top:8px}button{background:#124940;color:white;cursor:pointer;position:sticky;bottom:0}</style>
<h1>Baybayin handwriting review</h1><p>Judge each drawing against the requested character. Allow legitimate handwriting variations. Mark uncertain if a decision requires more context. Include a short reason. Entries stay in this page until you close or refresh. Download your ratings before leaving.</p><main>""",file=f)
 for i,(t,k,j,b) in enumerate(rows,1):
  print(f'<article><b>{i:02} · {t.upper().replace("_","/")}</b><img alt="Drawing {i}" src="data:image/png;base64,{base64.b64encode(b).decode()}"><select aria-label="Rating {i}"><option>Unrated<option>Correct<option>Incorrect<option>Uncertain</select><input aria-label="Reason {i}" placeholder="Reason"></article>',file=f)
 print("""</main><button>Download ratings</button><script>document.querySelector('button').onclick=()=>{
 const rows=Array.from(document.querySelectorAll('article'),(a,i)=>({number:i+1,rating:a.querySelector('select').value,reason:a.querySelector('input').value}));
 const link=document.createElement('a');link.download='ratings.json';link.href=URL.createObjectURL(new Blob([JSON.stringify(rows)],{type:'application/json'}));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000)}</script>""",file=f)
