/* Compare group geometry before any model calls or target-based selection. */
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),{PNG}=require('pngjs');
const modulePath=path.resolve('apps/mobile/application/wordRecognition/segmentation.ts');
const compiled=ts.transpileModule(fs.readFileSync(modulePath,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const local={exports:{}};
new Function('exports','module',compiled)(local.exports,local);
const {segment}=local.exports;

// Export actual component IDs and classifier crops for scientific diagnostic panels.
if(process.argv[2]==='--panel'){
  const [input,output]=process.argv.slice(3);
  const image=PNG.sync.read(fs.readFileSync(input));
  const s=segment(image,'refined');
  fs.mkdirSync(output,{recursive:true});
  const labels=new PNG({width:image.width,height:image.height});
  s.labels.forEach((id,i)=>{labels.data.writeUInt16BE(id,i*4);labels.data[i*4+3]=255;});
  fs.writeFileSync(path.join(output,'ids.png'),PNG.sync.write(labels));
  s.groups.forEach((g,i)=>{
    const crop=local.exports.cropGroup(image,s,i);
    fs.writeFileSync(path.join(output,'crop-'+i+'.png'),PNG.sync.write({...crop,data:Buffer.from(crop.data)}));
  });
  fs.writeFileSync(path.join(output,'segments.json'),JSON.stringify({components:s.components,groups:s.groups}));
  process.exit(0);
}

function iou(b,truth){
  const [x,y,r,t]=truth;
  const inter=Math.max(0,Math.min(r,b.right+1)-Math.max(x,b.left))*Math.max(0,Math.min(t,b.bottom+1)-Math.max(y,b.top));
  return inter/((r-x)*(t-y)+(b.right-b.left+1)*(b.bottom-b.top+1)-inter);
}
function adaptive(groups,image){
  const h=image.height, w=image.width;
  // At most one split per wide group; both sides must contain substantial ink.
  return groups.flatMap(g=>{
    const b=g.box,W=b.right-b.left+1,H=b.bottom-b.top+1;
    if(W<1.7*H)return [b];
    const projection=Array(W).fill(0);
    for(let x=b.left;x<=b.right;x++)for(let y=b.top;y<=b.bottom;y++)
      if(image.data[(y*w+x)*4]<225)projection[x-b.left]++;
    const lo=Math.ceil(W*.3),hi=Math.floor(W*.7);
    let k=lo;for(let x=lo+1;x<hi;x++)if(projection[x]<projection[k])k=x;
    if(projection[k]>Math.max(1,.05*H))return [b];
    return [{...b,right:b.left+k-1},{...b,left:b.left+k}];
  });
}
function graph(groups){
  // Explicit mark candidates outside the body span may be associated only with one owner.
  const largest=Math.max(...groups.map(g=>g.body.area));
  const bodies=groups.filter(g=>g.body.area>=largest*.12).map(g=>({...g.box}));
  for(const g of groups.filter(g=>g.body.area<largest*.12)){
    const b=g.box, owners=bodies.filter(q=>{
      const width=q.right-q.left+1,height=q.bottom-q.top+1;
      return (b.bottom<q.top||b.top>q.bottom) && g.body.cx>=q.left-.22*width && g.body.cx<=q.right+.22*width
        && Math.max(q.top-b.bottom,b.top-q.bottom)<.6*height;
    });
    if(owners.length!==1){bodies.push({...b});continue;}
    const q=owners[0];q.left=Math.min(q.left,b.left);q.top=Math.min(q.top,b.top);q.right=Math.max(q.right,b.right);q.bottom=Math.max(q.bottom,b.bottom);
  }
  return bodies.sort((a,b)=>a.left-b.left);
}
const out=path.resolve('docs/verification/word-optimization');fs.mkdirSync(out,{recursive:true});
for(const folder of process.argv.slice(2)){
 const rows=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json')));
 const results=[];
 for(const row of rows.filter(r=>r.split==='train').slice(0,170)){
   const image=PNG.sync.read(fs.readFileSync(path.join(folder,row.image)));
   for(const mode of ['centroid','projection','adaptive','graph','hybrid','refined']){
     const s=segment(image,mode==='adaptive'?'projection':mode==='graph'?'refined':mode,row.strokes);
     const boxes=mode==='adaptive'?adaptive(s.groups,image):mode==='graph'?graph(s.groups):s.groups.map(g=>g.box);
     const truth=row.units.map(u=>u.box),matches=boxes.map((b,i)=>truth[i]?iou(b,truth[i]):0);
     results.push({image:row.image,mode,reference:truth.length,predicted:boxes.length,ordered:boxes.length===truth.length&&matches.every(v=>v>=.5),
       matched:matches.filter(v=>v>=.5).length,iou:matches});
   }
 }
 fs.writeFileSync(path.join(out,'geometry-'+path.basename(folder)+'.json'),JSON.stringify(results));
 console.log(path.basename(folder),Object.fromEntries([...new Set(results.map(r=>r.mode))].map(mode=>[mode,results.filter(r=>r.mode===mode&&r.ordered).length])));
}
