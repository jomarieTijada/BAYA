import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { openTestBrowser } from '../../scripts/testing/device-browser.mjs';
import assert from 'node:assert/strict';
// Only use this test with a dedicated QA export and an empty browser origin.
const root = path.resolve(
  process.env.BAYA_WEB_OUTPUT_DIR || path.join(process.env.TEMP, 'baya-word-mobile-v4-1213')
);
if (!fs.existsSync(path.join(root, 'index.html'))) throw Error('Build a dedicated word preview export first');
let offline = false;
const server = http.createServer((req, res) => {
  if (offline) return res.writeHead(503).end();
  const name = new URL(req.url, 'http://localhost').pathname;
  const file = path.resolve(root, path.extname(name) ? '.' + name : 'index.html');
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader(
    'Content-Type',
    {
      '.html': 'text/html',
      '.js': 'text/javascript',
      '.wasm': 'application/wasm',
      '.png': 'image/png',
      '.json': 'application/json',
      '.ttf': 'font/ttf',
    }[path.extname(file)] || 'application/octet-stream'
  );
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const b = await openTestBrowser(port);
const ws = new WebSocket(b.target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.id === id) msg.error ? reject(Error(msg.error.message)) : resolve(msg.result);
    };
    ws.send(JSON.stringify({ id: ++id, method, params }));
  });
const ev = async (expression) => {
  const v = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (v.exceptionDetails) throw Error(JSON.stringify(v.exceptionDetails));
  return v.result.value;
};
const wait = async (expr) => {
  for (let n = 0; n < 160; n++) {
    if (await ev(expr)) return;
    await delay(200);
  }
  throw Error('Timed out: ' + expr + ' ' + (await ev('document.body.innerText.slice(-400)')));
};
const resize = async (width, height) => {
  if (b.physical) return;
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
  await delay(400);
};
const click = async (label) => {
  const btn =
    '[...document.querySelectorAll("[role=button]")].find(b=>b.getAttribute("aria-label")===' +
    JSON.stringify(label) +
    '&&b.getClientRects().length&&b.getAttribute("aria-disabled")!=="true")';
  await wait('!!' + btn);
  await ev(btn + '.click()');
  await delay(250);
};
const layout = () =>
  ev(
    `({language:document.documentElement.lang,width:innerWidth,height:innerHeight,scrollWidth:document.querySelector('[data-testid=word-practice]')?.scrollWidth,fields:[...document.querySelectorAll('[data-testid=writing-canvas]')].map(e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]}),text:document.body.innerText.slice(-320)})`
  );
try {
  await send('Page.enable');
  await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await resize(568, 320);
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `sessionStorage.setItem('baya.browser.continue','1');window.ids={};let definition;Object.defineProperty(window,'__d',{configurable:true,get(){return definition},set(value){definition=function(factory,id,...args){const s=String(factory);
if(s.includes('Topic is locked until earlier approved topics are completed'))ids.learner=id;
if(s.includes('baya.lastEntry'))ids.entry=id;
if(s.includes('useImperativeApiEmitter')&&s.includes('routingQueue'))ids.router=id;
if(s.includes('resetReadyDatabase')&&s.includes('getReadyDatabase'))ids.db=id;
return value(factory,id,...args)}}});`,
  });
  const nav = async () => {
    await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/learner/setup' });
    await delay(800);
    await wait('window.ids?.learner && ids.db && ids.entry && ids.router');
    await wait('document.body.innerText.length>20');
    await delay(600);
  };
  const downloads = !b.physical && fs.mkdtempSync(path.join(process.env.TEMP, 'baya-word-download-'));
  if (downloads) await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  const saveCheck = async () => {
    if (!downloads) return;
    await click('Save JSON');
    for (let i = 0; i < 50; i++) {
      const file = fs.readdirSync(downloads).find((f) => f.endsWith('.json'));
      if (file) {
        const data = JSON.parse(fs.readFileSync(path.join(downloads, file), 'utf8'));
        fs.unlinkSync(path.join(downloads, file));
        return data;
      }
      await delay(100);
    }
    throw Error('Diagnostic download missing');
  };
  await nav();
  await ev(
    `(async()=>{const p=await __r(ids.learner).localLearnerService.saveProfile('Word QA');await __r(ids.entry).rememberEntry('learner',p.profile_id);__r(ids.router).router.push('/learner/lessons')})()`
  );
  await click('Words');
  const entry = 'document.querySelector("[data-testid=practice-guided]")';
  await wait('!!' + entry);
  await delay(500);
  const point = await ev(
    `(()=>{const el=${entry};el.scrollIntoView({block:'center'});const b=el.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`
  );
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait('document.querySelector("[data-testid=writing-canvas]")!==null');
  await delay(400);
  await resize(320, 568);

  const report = [await layout()];
  const checkLayout = async () => {
    const r = await layout();
    assert(r.fields.length && r.fields.every(([x, , w]) => x >= 0 && x + w <= r.width + 1));
    assert(r.scrollWidth <= r.width + 1);
    report.push(r);
  };
  const draw = async (i, strokes, geometry) => {
    const [x, y, w, h] = await ev(
      `(()=>{const c=document.querySelectorAll('[data-testid=writing-canvas]')[${i}];c.scrollIntoView({block:'center'});const b=c.getBoundingClientRect();return [b.x,b.y,b.width,b.height]})()`
    );
    const k = Math.min(w / geometry.width, h / geometry.height);
    for (const stroke of strokes) {
      for (const [j, p] of stroke.entries()) {
        const px = x + w / 2 + (p.x - 0.5) * geometry.width * k,
          py = y + h / 2 + (p.y - 0.5) * geometry.height * k;
        await send('Input.dispatchTouchEvent', {
          type: j ? 'touchMove' : 'touchStart',
          touchPoints: [{ x: px, y: py }],
        });
        if (j === stroke.length - 1)
          await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      const [, top] = (await layout()).fields[i];
      assert(Math.abs(top - y) < 1, 'Canvas moved during stroke: ' + y + ' -> ' + top);
    }
    await delay(180);
  };
  const count = () =>
    ev(
      "__r(ids.db).getReadyDatabase().then(db=>db.getFirstAsync('SELECT count(*) AS n FROM word_practice_attempts')).then(r=>r.n)"
    );
  const last = () =>
    ev(
      "__r(ids.db).getReadyDatabase().then(db=>db.getFirstAsync('SELECT evidence FROM word_practice_attempts ORDER BY rowid DESC LIMIT 1')).then(r=>JSON.parse(r.evidence).assessment.status)"
    );
  const samples = JSON.parse(
    fs.readFileSync(path.join(process.env.TEMP, 'baya-word-paired-596', 'manifest.json'))
  );
  const capture = samples[12];
  const geometry = { width: capture.units.at(-1).box[2] + 8, height: 110 };
  const parts = capture.units.map((u) => ({
    lines: capture.strokes
      .filter((line) =>
        line.every((p) => p.x * geometry.width >= u.box[0] && p.x * geometry.width <= u.box[2])
      )
      .map((line) =>
        line.map((p) => ({ x: 0.5 + (p.x * geometry.width - (u.box[0] + u.box[2]) / 2) / 90, y: p.y }))
      ),
    geometry: { width: 90, height: 110 },
  }));

  await draw(1, parts[1].lines, parts[1].geometry);
  await click('Check my word');
  await wait('document.body.innerText.includes("Check box")');
  assert.equal(await count(), 1);
  await checkLayout();
  assert(!(await ev('document.body.innerText.includes("Raw tokens")')));
  await click('Test diagnostics');
  await checkLayout();
  const failed = await saveCheck();
  if (downloads) {
    assert.equal(failed.assessment.status, 'uncertain');
    assert.equal(failed.segments[0].reason, 'blank');
    assert.equal(failed.segments[1].token, 'ta');
    assert.deepEqual(failed.validatedTokens,[null,'ta']);
    assert.deepEqual(failed.reliableTokens,[]);
    assert(failed.segments[1].shape.snn > 0);
    assert.equal(failed.input.fields[1].strokes[0][0].t, 0);
    assert(!JSON.stringify(failed).includes('Word QA'));
  }
  await draw(0, parts[0].lines, parts[0].geometry);
  await click('Check my word');
  await wait('!document.body.innerText.includes("Checking")');
  assert.equal(await count(), 2);
  const guided = await last();
  console.log('guided', guided);
  await checkLayout();
  await click('Whole word');
  await resize(390, 844);
  await draw(0, capture.strokes, geometry);
  await click('Check my word');
  await wait('!document.body.innerText.includes("Checking")');
  assert.equal(await count(), 3);
  const whole = await last();
  console.log('continuous', whole);
  await checkLayout();
  await click('Write freely');
  await resize(844, 390);
  // The model is warm. Deny every request to the app host during the free-writing read.
  offline = true;
  await draw(0, capture.strokes, geometry);
  await click('Read my writing');
  await wait('!document.body.innerText.includes("Checking")');
  assert.equal(await count(), 3);
  await checkLayout();
  const freeOffline = (await layout()).text.includes('bata');
  await click('Test diagnostics');
  await checkLayout();
  const free = await saveCheck();
  if (downloads) {
    assert.equal(free.mode, 'open');
    assert.equal(free.assessment, null);
    assert.equal(free.prompt, null);
    assert.deepEqual(free.rawTokens, ['ba', 'ta']);
    assert.deepEqual(free.reliableTokens,free.rawTokens);
    assert(free.segments.every(s=>s.topK.length===3 && s.box));
  }
  offline = false;
  await click('Character boxes');
  await click('Next word');
  await resize(320, 568);
  assert.equal((await layout()).fields.length, 5);
  await checkLayout();
  // Restart the local app in Filipino. Re-enter the same isolated QA profile.
  await ev(
    `(async()=>{const db=await __r(ids.db).getReadyDatabase();await db.runAsync("INSERT INTO local_app_state (state_key,state_value) VALUES ('interface_language','tl') ON CONFLICT(state_key) DO UPDATE SET state_value='tl'")})()`
  );
  await nav();
  await ev(
    `(async()=>{const p=await __r(ids.learner).localLearnerService.getActiveLearner();await __r(ids.entry).rememberEntry('learner',p.profile_id);__r(ids.router).router.push('/learner/word-practice')})()`
  );
  await wait('document.querySelector("[data-testid=writing-canvas]")!==null');
  await delay(400);
  assert.equal(await count(), 3);
  assert.equal((await layout()).fields.length, 1);
  await checkLayout();
  await click('Mga kahon');
  await draw(1, parts[1].lines, parts[1].geometry);
  await click('Suriin ang salita');
  await wait('document.body.innerText.includes("Idagdag ang kulang")');
  await checkLayout();
  await click('Susunod na salita');
  await click('Buong salita');
  const longWord = samples.find((x) => x.word === 'kaibigan' && x.split === 'train');
  const longGeometry = { width: longWord.units.at(-1).box[2] + 8, height: 110 };
  await draw(0, longWord.strokes, longGeometry);
  await click('Suriin ang salita');
  await wait('!document.body.innerText.includes("Sinusuri")');
  await checkLayout();
  const longAttempt = await ev(
    "__r(ids.db).getReadyDatabase().then(db=>db.getFirstAsync('SELECT evidence FROM word_practice_attempts ORDER BY rowid DESC LIMIT 1')).then(row=>{const d=JSON.parse(row.evidence);return {assessment:d.assessment.status,strokes:d.result.sourceCount,tokens:d.result.tokens,reasons:d.result.reasons}})"
  );
  console.log('small screen', longAttempt);
  assert.equal(longAttempt.strokes, longWord.strokes.length);
  assert.equal(await count(), 5);
  await click('Pagsusuri sa pagsubok');
  await checkLayout();
  if (!b.physical) {
    assert.equal(guided, 'correct');
    assert.equal(whole, 'correct');
    assert(freeOffline);
  }
  const summary = {
    physical: b.physical,
    guided,
    whole,
    freeOffline,
    longAttempt,
    downloadsVerified: !!downloads,
    attempts: await count(),
    layouts: report,
  };
  console.log(JSON.stringify(summary));
  if (process.env.BAYA_PHONE_REPORT)
    fs.writeFileSync(process.env.BAYA_PHONE_REPORT, JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
} catch (e) {
  console.log(await ev('JSON.stringify(window.ids)'));
  throw e;
} finally {
  ws.close();
  await b.close();
  server.close();
}
