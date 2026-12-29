// Whole-path transforms only. These are diagnostic controls, never reviewed labels.
export function variants(source) {
  const xs=source.flat().map(p=>p[0]), ys=source.flat().map(p=>p[1]);
  const cx=(Math.max(...xs)+Math.min(...xs))/2, cy=(Math.max(...ys)+Math.min(...ys))/2;
  const size=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
  if(!size) throw Error('No drawable extent');
  const result=[];
  function add(variant, {width=512,height=512,scale=.6,left=.5,top=.5,pen,transform=(x,y)=>[x,y]}={}) {
    const d=scale*Math.min(width,height)/size;
    const lines=source.map(line=>line.map(([u,v])=>{
      const [x,y]=transform(u-cx,v-cy);
      return [left+x*d/width,top+y*d/height];
    }));
    if(lines.flat(2).some(v=>!Number.isFinite(v)||v<0||v>1))throw Error('Clipped '+variant);
    result.push({variant,lines,width,height,pen});
  }
  add('medium');
  add('small',{scale:.15});
  add('large',{scale:.88});
  add('corner',{left:.33,top:.67});
  add('landscape',{width:780,height:360});
  add('portrait',{width:360,height:780});
  add('tablet',{width:1024,height:768});
  for(const [variant,pen] of [['thin',5.4],['thick',9],['supersample',14.4]]) add(variant,{pen});
  for(const ratio of [.85,1.15])add(ratio<1?'narrow':'wide',{transform:(x,y)=>[x*ratio,y]});
  const c=Math.cos(Math.PI/24),s=Math.sin(Math.PI/24);
  add('rotate',{transform:(x,y)=>[x*c-y*s,y*c+x*s]});
  add('slant',{transform:(x,y)=>[x-.12*y,y]});
  add('curve',{transform:(x,y)=>[x,y+.012*size*Math.sin(8*x/size)]});
  add('resample');
  const sample=result.at(-1);
  sample.lines=sample.lines.map(l=>l.filter((_,i)=>i%2===0||i===l.length-1));
  const i=source.findIndex(l=>l.length>=3);
  if(i>=0){
    add('lift');
    const lines=result.at(-1).lines, line=lines[i], k=Math.floor(line.length/2);
    lines.splice(i,1,line.slice(0,k+1),line.slice(k));
    add('retrace-part');
    const paths=result.at(-1).lines;
    paths.push(paths[i].slice(k,k+4).reverse());
  }
  return result;
}
