"""Run with v7a/replay.py v8 --stress after generating private V8 cases."""
from pathlib import Path
import json


def exercise(page, config):
    originals=[c for c in map(json.loads,Path('tmp/v8-check/cases.jsonl').open())
               if c['split']=='validation' and c['kind']=='primary']
    assert len(originals)==59
    result=page.evaluate("""async rows=>{
      let inputs=0,accepted=0,blank=0;
      for(const c of rows){
        const geometry={width:c.w,height:c.h};
        const lines=c.paths.map(l=>l.map(([x,y])=>({x,y})));
        const {ink}=app.prepareBayaInputs(lines,geometry);
        const points=lines.flat(),xs=points.map(p=>p.x*c.w),ys=points.map(p=>p.y*c.h);
        const x0=(Math.max(...xs)+Math.min(...xs))/2,y0=(Math.max(...ys)+Math.min(...ys))/2;
        const span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
        for(const [w,h,size,cx,cy] of [[390,844,.25,.3,.4],[844,390,.87,.5,.5],[1170,2532,.55,.55,.6]]){
          const scale=size*Math.min(w,h)/span;
          const shifted=lines.map(l=>l.map(p=>({x:cx+(p.x*c.w-x0)*scale/w,y:cy+(p.y*c.h-y0)*scale/h})));
          const prep=app.prepareBayaInputs(shifted,{width:w,height:h});
          if(!ink.every((v,i)=>v===prep.ink[i]))throw Error('Projection changed '+c.target);
          inputs++;
        }
        const ranked=await app.recognizeWriting(lines,geometry,3,{expectedCharacter:c.target});
        const decision=app.assessRecognition(ranked,c.target);
        if(decision.status==='recognized' && decision.accepted)accepted++;
      }
      for(const lines of [[],[[{x:.5,y:.5}]],[[{x:.2,y:.2},{x:.5,y:NaN},{x:.6,y:.7}]]]){
        const r=await app.assessPracticeWriting(lines,{width:300,height:300},'a');
        if(r.attempt || r.decision.accepted)throw Error('Invalid credit');
        blank++;
      }
      return {inputs,accepted,blank};
    }""",originals)
    print(result)
    assert result['inputs']==177 and result['blank']==3
    sample=next(c for c in originals if c['target']=='ba')
    failures=[]
    for path in [config['modelUrl'], '/assets/models/baybayin/v8/reference_templates/ba/03.png']:
        for status in [404,200]:
            page.reload()
            page.wait_for_function('typeof app!=="undefined"')
            hit=[]
            def fault(route):
                hit.append(status)
                route.fulfill(status=status,body='not the requested asset')
            page.route('**'+path,fault)
            reason=page.evaluate("""async c=>{
              const lines=c.paths.map(l=>l.map(([x,y])=>({x,y})));
              try {
                await app.assessPracticeWriting(lines,{width:c.w,height:c.h},c.target);
                return null;
              }catch(e){return e.code||e.message;}
            }""",sample)
            page.unroute('**'+path,fault)
            assert hit and reason,(path,status,reason)
            failures.append(dict(asset=path,status=status,reason=reason))
    print(failures)
    dest=Path('docs/verification/v8/integration/controls.json')
    dest.write_text(json.dumps(dict(**result,failures=failures),indent=2)+'\n')
