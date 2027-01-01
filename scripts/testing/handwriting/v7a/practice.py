"""Drive the exported writing screen in a fresh test origin only."""
import re
import time

def practice(page,url,cases,emulate=False,audit=False):
    page.set_default_timeout(30000)
    # Follow the repository's isolated setup fixture. This creates a local test
    # profile only, bypassing cloud account creation and preserving personal data.
    page.add_init_script("""let definition;
      Object.defineProperty(window,'__d',{configurable:true,get(){return definition},set(value){
        definition=function(factory,id,...args){
          if(String(factory).includes('active_learner_profile_id'))window.learnerFixture=id;
          if(String(factory).includes('baya.lastEntry'))window.entryFixture=id;
          if(String(factory).includes('dismissAll')&&String(factory).includes('canGoBack'))(window.routerFixtures??=[]).push(id);
          if(String(factory).includes('version-baya-modules-1-to-3-v1')&&String(factory).includes('module-kudlit'))window.curriculumFixture=id;
          return value(factory,id,...args);
        }
      }});""")
    if audit:
        page.on('dialog',lambda d:d.accept())
    page.goto(url+'learner/setup'+('?bayaAudit=1' if audit else ''))
    page.wait_for_function("window.learnerFixture!==undefined")

    canvas=page.locator('[data-testid=writing-canvas]')
    page.wait_for_timeout(2800)
    print('Before writing',page.url,page.locator('body').inner_text()[:380])
    welcome=page.get_by_role('button',name="Continue in browser")
    if welcome.is_visible():welcome.click()
    page.wait_for_timeout(1800)
    page.evaluate("""async()=>{
        const local=__r(window.learnerFixture).localLearnerService;
        await local.saveProfile('BAYA local test');
        // In-memory prerequisites for this disposable, offline QA profile.
        const test=await local.getActiveLearner();
        local.getActiveLearner=async()=>({...test,auth_user_id:'local-fixture'});
        const prerequisites=__r(window.curriculumFixture).approvedCurriculum.filter(m=>m.id!=='module-3');
        local.getCompletedTopicIds=async()=>new Set(prerequisites.flatMap(m=>m.topics.map(t=>t.id)));
        await __r(window.entryFixture).rememberEntry('learner',(await local.getActiveLearner()).profile_id);
        const router=window.routerFixtures.map(i=>__r(i).router).find(r=>r?.push);
        window.qaRouter=router;
        router.replace('/learner/home');
    }""")
    page.wait_for_timeout(2500)
    page.evaluate("qaRouter.push('/learner/activities/topic-3-1')")
    page.wait_for_timeout(2400)
    print('After launch',page.url,page.locator('body').inner_text()[:450])
    canvas.wait_for()
    page.wait_for_timeout(1100)
    print('canvas',page.locator('body').inner_text()[:280],page.get_by_role('button').evaluate_all('els=>els.map(e=>e.ariaLabel)'))
    device=page.context.new_cdp_session(page) if emulate else None
    def submit(sample,kind):
        bounds=canvas.bounding_box()
        points=[p for line in sample['strokes'] for p in line]
        x=[p['x']*sample['geometry']['width'] for p in points]
        y=[p['y']*sample['geometry']['height'] for p in points]
        scale=min(bounds['width']*.66/(max(x)-min(x)),bounds['height']*.66/(max(y)-min(y)))
        j=0
        for line in sample['strokes']:
            for i,p in enumerate(line):
                px=bounds['x']+bounds['width']/2+(x[j]-(min(x)+max(x))/2)*scale
                py=bounds['y']+bounds['height']/2+(y[j]-(min(y)+max(y))/2)*scale
                if not device:
                    page.mouse.move(px,py)
                    if i==0:page.mouse.down()
                elif kind=='touch':
                    device.send('Input.dispatchTouchEvent',dict(type='touchMove' if i else 'touchStart',
                        touchPoints=[dict(x=px,y=py,id=1)]))
                else:
                    device.send('Input.dispatchMouseEvent',dict(type='mouseMoved' if i else 'mousePressed',
                        pointerType='pen',x=px,y=py,button='left',buttons=1,force=.55,clickCount=1))
                j+=1
            if not device:page.mouse.up()
            elif kind=='touch':device.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
            else:device.send('Input.dispatchMouseEvent',dict(type='mouseReleased',pointerType='pen',
                x=px,y=py,button='left',buttons=0,clickCount=1))
        page.wait_for_timeout(250)
        button=page.get_by_role('button',name=re.compile('Check your writing|Suriin ang isinulat',re.I))
        button.wait_for()
        button.evaluate("""el=>{
          el.addEventListener('click',()=>{
            const start=performance.now();
            const updates=new MutationObserver(()=>{
              if(!document.querySelector('[data-testid=baya-predicted-class]') &&
                ![...document.querySelectorAll('[role=button]')].some(e=>/Retry writing|Ulitin ang pagsulat/i.test(e.ariaLabel||'')))return;
              window.feedbackMs=performance.now()-start;
              updates.disconnect();
            });
            updates.observe(document.body,{subtree:true,childList:true,attributes:true});
          },{once:true});
        }""")
        start=time.perf_counter()
        button.click()
        page.wait_for_function("""()=>!!document.querySelector('[data-testid=baya-predicted-class]') ||
          [...document.querySelectorAll('[role=button]')].some(el=>/Retry writing|Ulitin ang pagsulat/i.test(el.ariaLabel||''))""")
        duration=(time.perf_counter()-start)*1000
        print("Feedback ms (DOM, automation)",page.evaluate('window.feedbackMs'),round(duration,1),page.locator('body').inner_text()[:300])
        return page.locator('[data-testid=baya-predicted-class]').count()
    assert submit(cases[2],'touch')==0
    page.wait_for_timeout(900)
    assert "Achievement unlocked" not in page.locator('body').inner_text()
    page.get_by_role('button',name=re.compile('Retry writing|Ulitin ang pagsulat',re.I)).click()
    page.wait_for_timeout(300)
    assert submit(cases[0],'pen')==1
    assert page.locator('[data-testid=baya-predicted-class]').inner_text().strip()=='A'
    print('Retry and correction passed')
    if audit:
        import json
        rows=page.evaluate("JSON.parse(sessionStorage.getItem('baya.v8.audit'))")
        assert len(rows)==2 and rows[0]['subtype']=='wrong-character' and rows[1]['subtype']=='accepted'
        assert all(r['guided'] and r['paths'] and r['foreground']>10 for r in rows)
        pen=canvas.locator('svg path[stroke-width]').last
        assert float(pen.get_attribute('stroke-width')) in (13,17)
        assert not canvas.locator('[data-testid=practice-proportion],[data-testid=practice-placement]').count()
        with page.expect_download() as event:
            page.goto(url+'?bayaAudit=export',wait_until='domcontentloaded')
        assert json.loads(event.value.path().read_bytes())==rows
        page.goto(url+'?bayaAudit=0',wait_until='domcontentloaded')
        page.wait_for_function("sessionStorage.getItem('baya.v8.audit')===null")
        print('Private capture, original practice pen, export and clear passed')
