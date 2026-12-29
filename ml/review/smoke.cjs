// Local synthetic fixtures only. Never open the real reviewer database.
const {chromium}=require("playwright");
const {spawn}=require("node:child_process");
const {once}=require("node:events");
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),"baya-gallery-"));
const source=`
from ml.review import review as r
from PIL import Image, ImageDraw
import sys,io
r.WORK=r.Path(sys.argv[1])
(r.WORK/"images").mkdir(exist_ok=True)
rows={}
for i in range(80):
    t="da_ra" if i<54 else "de_di"
    sid=f"fixture{i}"
    png=Image.new("RGB",(180,180),"white")
    draw=ImageDraw.Draw(png)
    draw.line([(35,45),(130,50),(45,125),(140,130)],fill="black",width=7)
    output=r.WORK/"images"/(sid+".png")
    png.save(output)
    rows[sid]=dict(sample_id=sid,target=t,group="retry" if i%3==0 else "pass",image_sha256=r.sha(output.read_bytes()),
         image_path="images/"+sid+".png",strokes=[[[.1,.2],[.3,.4]]],width=180,height=180,
         session_id="synthetic",participant_id="fixture",split="diagnostic",flags=[])
r.serve(rows,"TEST-only",0,sys.argv[2])
`;
async function launch(mode){
  const child=spawn("python",["-c",source,fixture,mode],{windowsHide:true});
  child.stderr.on("data",b=>process.stderr.write(b));
  const url=await new Promise((resolve,reject)=>{
    child.stdout.once("data",b=>resolve(b.toString().trim()));
    child.once("exit",()=>reject(Error("Fixture server failed")));
  });
  return {url,async stop(){if(child.exitCode===null){const done=once(child,"exit");child.kill();await done;}}};
}
(async()=>{
  let server,browser;
  try{
    server=await launch("curator");
    browser=await chromium.launch({headless:true,channel:"chrome"});
    const page=await browser.newPage({viewport:{width:1320,height:900}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(6000);
    const key=k=>page.keyboard.press(k);
    const data=async()=>await (await page.request.get(server.url+"gallery")).json();
    const active=()=>page.locator(".card.active").getAttribute("data-id");
    const saved=()=>page.waitForFunction(()=>document.querySelector("#save").textContent==="Saved");
    await page.goto(server.url);
    await page.waitForSelector(".card.active");
    assert.equal(await page.locator(".card").count(),24);
    assert.equal(await page.locator("#heading").textContent(),"DA/RA");
    assert.equal(await page.locator("#guide").evaluate(x=>x.naturalWidth>0),true);
    const first=await active();
    await key("a");await key("d");await key("s");await saved();
    assert.equal(Object.keys((await data()).changes).length,3);
    await key("z");await saved();
    assert.equal(Object.keys((await data()).changes).length,2);
    const cursor=await active();
    await page.reload();await page.waitForSelector(".card.active");
    assert.equal(await active(),cursor);
    await key("ArrowDown");assert.notEqual(await active(),cursor);
    await key("ArrowUp");assert.equal(await active(),cursor);
    await page.locator(".card .drawing").nth(4).click();
    await page.locator(".card .drawing").nth(6).click();
    await page.locator("#bulk [data-mark=reject]").click();await saved();
    assert.equal(Object.keys((await data()).changes).length,4);
    await key("z");await saved();
    assert.equal(Object.keys((await data()).changes).length,2);
    await page.selectOption("#filter","accept");
    assert.equal(await page.locator(".card").count(),1);
    assert.equal(await active(),first);
    await page.selectOption("#filter","all");
    await page.click("#next");
    assert.equal(await page.locator(".card").count(),24);
    await page.selectOption("#target","de_di");
    assert.equal(await page.locator("#heading").textContent(),"DE/DI/RE/RI");
    await page.setViewportSize({width:375,height:720});
    await page.evaluate(()=>Promise.all(Array.from(document.images,img=>img.src?img.decode():null)));
    assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
    await page.locator(".card [data-mark=reject]").first().click();await saved();
    await page.locator(".card .details").first().click();
    await page.locator("#defect").selectOption("break");await page.click("#apply");await saved();
    assert(Object.values((await data()).changes).some(x=>x.defect==="break"));
    await page.selectOption("#filter","reject");
    assert.equal(await page.locator(".card").count(),1);
    await page.selectOption("#filter","open");
    assert.equal(await page.locator(".card").count(),24);
    await key("s");await saved();
    await page.selectOption("#filter","uncertain");
    assert.equal(await page.locator(".card").count(),1);
    await page.selectOption("#filter","priority");
    assert.equal(await page.locator(".card").count(),22);
    await page.selectOption("#filter","all");
    await page.click("#next");await key("z");await saved();
    assert.equal(Object.keys((await data()).changes).length,3);
    assert.equal((await page.request.post(server.url+"action",{data:{}})).status(),403);
    await server.stop();
    server=await launch("expert");
    const info=await data();
    assert.equal(Object.keys(info.changes).length,0);
    assert(info.cards.every(c=>!("target" in c)&&!("reason" in c)));
    assert.equal((await page.request.get(server.url+"guide/da_ra")).status(),404);
    await page.goto(server.url);
    await page.click("#attest");
    await page.waitForSelector(".card.active");
    assert(!await page.locator("#target").isVisible());
    assert(!await page.locator("#guide").isVisible());
    await key("a");await saved();
    assert.deepEqual(Object.values((await data()).changes),[{decision:"accept"}]);
    await page.locator(".card .details").first().click();
    await page.selectOption("#observed","de_di");await page.click("#apply");await saved();
    assert.equal(Object.values((await data()).changes)[0].observed,"de_di");
    assert.deepEqual(errors,[]);
    console.log("Gallery smoke passed on desktop and phone, including save, undo, grouping and blind review");
  } finally {
    await browser?.close();await server?.stop();
    for(const name of fs.readdirSync(path.join(fixture,"images")))fs.unlinkSync(path.join(fixture,"images",name));
    fs.rmdirSync(path.join(fixture,"images"));
    for(const name of fs.readdirSync(fixture))fs.unlinkSync(path.join(fixture,name));
    fs.rmdirSync(fixture);
  }
})().catch(e=>{console.error(e);process.exitCode=1});
