// Development-only. See docs/word-recognition/BAYA_V4_IMPLEMENTATION.md for inputs.
import { parity } from './v4-parity.mjs';
import { auditNa, variationChecks } from './v4-variation.mjs';
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { openTestBrowser } from '../../scripts/testing/device-browser.mjs';
const publicRoot = path.resolve('apps/mobile/public');
const api = (
  await build({
    stdin: {
      contents: `export * from './apps/mobile/application/wordRecognition/service';
export * from './apps/mobile/application/wordRecognition/segmentation';
export * from './apps/mobile/application/wordRecognition/alignment';
export * from './apps/mobile/application/wordRecognition/language';
export * from './apps/mobile/ml/writingRecognition';
export {BAYA_MODEL_CONFIG} from './apps/mobile/ml/bayaModelConfig';
export {quizFrame} from './apps/mobile/application/characterActivities/quizWriting';
export {preprocessing as captureConfig} from './apps/mobile/ml/bayaBundle';
export * from './apps/mobile/ml/bayaPreprocessing';
export * from './apps/mobile/content/writingCanvasValidation';
export * from './apps/mobile/content/writingEngine';
export {getBayaModel,disposeBayaModel,runV4Inference} from './apps/mobile/ml/bayaModel';`,
      resolveDir: process.cwd(),
    },
    resolveExtensions: ['.web.ts', '.ts', '.js', '.json'],
    bundle: true,
    write: false,
    format: 'esm',
    loader: { '.png': 'empty' },
    platform: 'browser',
    target: 'es2022',
    define: { __DEV__: 'false' },
  })
).outputFiles[0].contents;
const roots = ['baya-word-paired-596', 'baya-synthetic-596'].map((p) => path.join(process.env.TEMP, p));
const rows = roots.map((d) =>
  JSON.parse(fs.readFileSync(path.join(d, 'manifest.json')))
    .filter((r) => r.split === 'train')
    .slice(0, 170)
);
const extended = process.env.BAYA_WORD_VARIATION === '1';
const seen = new Set(rows[0].flatMap((r) => r.units.map((u) => u.sha256)));
const fresh = extended
  ? JSON.parse(fs.readFileSync(path.join(roots[0], 'manifest.json')))
      .filter((r) => r.split === 'train')
      .slice(170)
      .filter((r) => r.units.every((u) => !seen.has(u.sha256)))
  : [];
const guided = JSON.parse(
  execFileSync(
    'python',
    [
      '-c',
      `
import io,zipfile,json,hashlib,os,pathlib,sys
p=pathlib.Path(os.environ['TEMP'])/'baya-word-paired-596'/'manifest.json'
want={u['sha256'] for i,r in enumerate(json.loads(p.read_text())) if i%4==0 and i<68 and r['split']=='train' for u in r['units']}
want.update(json.load(sys.stdin))
result={}
with zipfile.ZipFile(pathlib.Path.home()/'Downloads'/'BAYA_DATASET.zip') as z:
 for n in z.namelist():
  if not n.endswith('.zip'): continue
  with zipfile.ZipFile(io.BytesIO(z.read(n))) as a:
   for row in json.loads(a.read('attempts.json')):
    key=hashlib.sha256(a.read('images/attempt_'+row['attemptId']+'.png')).hexdigest()
    if key not in want: continue
    w,h=row['canvasWidth'],row['canvasHeight']
    result[key]=dict(geometry=dict(width=w,height=h),strokes=[[dict(x=p['x']/w,y=p['y']/h) for p in s['points']] for s in row['strokes'] if s['points']])
assert set(result)==want
print(json.dumps(result))
`,
    ],
    { maxBuffer: 8000000, input: JSON.stringify(fresh.flatMap((r) => r.units.map((u) => u.sha256))) }
  )
);
let offline = false,
  preparing = false;
const server = http.createServer((req, res) => {
  let u = req.url;
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  if (offline) return res.writeHead(503).end();
  if (preparing) {
    const root = path.resolve(process.env.BAYA_WEB_OUTPUT_DIR || 'apps/mobile/dist');
    const file = path.resolve(root, u === '/' ? 'index.html' : '.' + u);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
    res.setHeader(
      'Content-Type',
      { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.png': 'image/png' }[
        path.extname(file)
      ] || 'application/octet-stream'
    );
    return fs.createReadStream(file).pipe(res);
  }
  if (u === '/') return res.end('<!doctype html><title>BAYA local test</title>');
  if (u === '/api.js') {
    res.setHeader('Content-Type', 'text/javascript');
    return res.end(api);
  }
  if (u === '/dev') return res.end(JSON.stringify({ rows, guided, fresh }));
  const file = /^\/[01]\/word-\d+\.png$/.test(u)
    ? path.join(roots[+u[1]], path.basename(u))
    : path.resolve(publicRoot, '.' + u);
  if (![...roots, publicRoot].some((d) => file.startsWith(d + path.sep)) || !fs.existsSync(file))
    return res.writeHead(404).end();
  res.setHeader(
    'Content-Type',
    { '.js': 'text/javascript', '.wasm': 'application/wasm', '.png': 'image/png' }[path.extname(file)] ||
      'application/octet-stream'
  );
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const b = await openTestBrowser(port);
const ws = new WebSocket(b.target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const rpc = (method, params) =>
  new Promise((r) => {
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id === id) r(m.result);
    };
    ws.send(JSON.stringify({ id: ++id, method, params }));
  });
const measurements = [];
async function run(fn) {
  const v = await rpc('Runtime.evaluate', {
    expression: '(' + fn.toString() + ')()',
    awaitPromise: true,
    returnByValue: true,
  });
  if (v.exceptionDetails) throw Error(JSON.stringify(v.exceptionDetails));
  if (fn === parity) {
    const {sheet, ...report} = v.result.value;
    const dir = process.env.BAYA_PARITY_DIR;
    fs.mkdirSync(dir, {recursive:true});
    fs.writeFileSync(path.join(dir,'inputs.png'),Buffer.from(sheet.split(',')[1],'base64'), {flag:'wx'});
    fs.writeFileSync(path.join(dir,'parity.json'),JSON.stringify(report,null,2), {flag:'wx'});
    console.log(report.summary);
    return;
  }
  measurements.push(v.result.value);
  console.log(JSON.stringify(v.result.value));
}
try {
  await rpc('Page.navigate', { url: 'http://127.0.0.1:' + port });
  await new Promise((r) => setTimeout(r, 500));
  await run(async () => {
    Object.assign(window, await fetch('/dev').then((r) => r.json()), { api: await import('/api.js') });
    window.picture = async (idx, name) => {
      const img = await createImageBitmap(await (await fetch('/' + idx + '/' + name)).blob());
      const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d');
      ctx.drawImage(img, 0, 0);
      img.close();
      return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
    };
    return { sourceFields: Object.keys(guided).length };
  });
  await run(async () => {
    const stats = {};
    let tap = 0,
      rep = 0,
      invalid = 0,
      diff = 0;
    window.filterPoints = (lines) =>
      lines.reduce((all, s) => s.slice(1).reduce(api.appendTouchPoint, [...all, [s[0]]]), []);
    for (const [i, set] of rows.entries())
      for (const row of set) {
        const im = await picture(i, row.image);
        const strokes = row.strokes || [],
          geometry = { width: im.width, height: im.height };
        function stat(key, img, method, lines) {
          const seg = api.segment(img, method, lines),
            s = key === 'canvas' ? api.assignStrokes(img, seg, lines) : seg,
            truth = row.units.map((u) => u.box);
          const ok =
            s.groups.length === truth.length &&
            s.groups.every(({ box: b }, j) => {
              let [x, y, r, t] = truth[j],
                inter =
                  Math.max(0, Math.min(r, b.right + 1) - Math.max(x, b.left)) *
                  Math.max(0, Math.min(t, b.bottom + 1) - Math.max(y, b.top));
              return (
                inter / ((r - x) * (t - y) + (b.right - b.left + 1) * (b.bottom - b.top + 1) - inter) >= 0.5
              );
            });
          const a = (stats[key] ??= { ok: 0, wrongCount: 0, flag: 0, silentMiss: 0, examples: [] });
          a.ok += +ok;
          a.wrongCount += +(s.groups.length !== truth.length);
          a.flag += +(s.reasons.length > 0);
          a.silentMiss += +(!ok && !s.reasons.length);
          if (!ok && !s.reasons.length && a.examples.length < 3)
            a.examples.push([row.image, row.word, truth.length, s.groups.length]);
          return JSON.stringify([s.groups, s.reasons]);
        }
        const refined = stat(i + 'png', im, 'refined', strokes);
        stat(i + 'hybrid', im, 'hybrid', strokes);
        if (!i) {
          diff += +(refined !== stat('noStroke', im, 'refined', []));
          const compact = filterPoints(strokes);
          invalid += +!api.validWritingCanvas(compact, geometry);
          for (const s of strokes)
            if (s.every((p) => p.x === s[0].x && p.y === s[0].y)) {
              tap++;
              if (s.length > 1) rep++;
            }
          stat('raw', api.rasterWord({ strokes, geometry }), 'refined', strokes);
          stat('canvas', api.rasterWord({ strokes: compact, geometry }), 'refined', compact);
        }
      }
    const ink = (strokes) => {
      const geometry = { width: 110, height: 110 };
      return [api.rasterWord({ strokes, geometry }).data, api.captureWritingRgba(strokes, geometry)].map(
        (d) => d.filter((v, i) => i % 4 === 0 && v < 225).length
      );
    };
    const p = { x: 0.5, y: 0.5 };
    return { stats, diff, tap, rep, invalid, one: ink([[p]]), two: ink([[p, p]]) };
  });
  await run(async () => {
    const result = {};
    let backend;
    for (const [i, row] of rows[0].slice(0, 34).entries()) {
      if (i % 2) continue;
      const image = await picture(0, row.image),
        geometry = { width: image.width, height: image.height };
      const fields = row.units.map((u) => ({
        ...guided[u.sha256],
        strokes: filterPoints(guided[u.sha256].strokes),
      }));
      for (const mode of ['guided', 'png', 'canvas']) {
        const r =
          mode === 'guided'
            ? await api.recognizeWord({ mode: 'guided', fields })
            : mode === 'png'
              ? await api.recognizeSegmentedImage(image, 'refined')
              : await api.recognizeWord({
                  mode: 'freehand',
                  field: { strokes: filterPoints(row.strokes), geometry },
                });
        backend ??= (await api.getBayaModel()).backend;
        if (mode === 'canvas' && row.word.toLowerCase() === 'nanay') window.firstNa = r.raw[0]?.shape;
        const a = (result[mode] ??= {
          exact: 0,
          edits: 0,
          total: 0,
          candidates: 0,
          correct: 0,
          uncertain: 0,
          wrong: 0,
          technical: 0,
          failShape: 0,
          n: 0,
          ms: [],
          examples: [],
        });
        const dist = api.align(row.tokens, r.raw.map(p => p.primary.label)).distance;
        a.exact += +(dist === 0);
        a.edits += dist;
        a.total += row.tokens.length;
        a.candidates += +r.candidates.includes(row.word.toLowerCase());
        const grade = api.evaluateWord(r, [row.tokens]).status;
        a.correct += +(grade === 'correct');
        a.uncertain += +(grade === 'uncertain');
        a.wrong += +(grade === 'needs-practice');
        a.technical += +(grade === 'technical-error');
        a.failShape += r.raw.filter((x) => !x.shape?.passed).length;
        a.n += r.raw.length;
        a.ms.push(Math.round(r.processingTimeMs));
        if (grade !== 'correct' && a.examples.length < 4)
          a.examples.push([
            row.image,
            row.word,
            r.tokens,
            grade,
            r.reasons,
            r.segments.map((s) => s.reason),
            r.raw.map((p) => (!p.shape ? p.primary.label : p.shape.passed ? 'pass' : [p.shape.reason, +p.shape.fusion.toFixed(4)])),
          ]);
      }
    }
    // Separate diagnostic pass. Time just the warmed shared model on the original inputs.
    const inferenceMs = [];
    for (const field of Object.values(guided)) {
      const { imageData } = api.prepareBayaInputs(filterPoints(field.strokes), field.geometry);
      const start = performance.now();
      await api.runV4Inference(imageData);
      inferenceMs.push(Math.round(performance.now() - start));
    }
    return { backend, result, inferenceMs, firstNa: window.firstNa };
  });
  await run(async () => {
    const problems = [];
    for (const name of ['word-00180.png', 'word-00304.png', 'word-00325.png']) {
      const row = rows[0].find((r) => r.image === name);
      const im = await picture(0, name);
      const r = await api.recognizeWord({
        mode: 'freehand',
        field: { geometry: { width: im.width, height: im.height }, strokes: filterPoints(row.strokes) },
      });
      problems.push({
        name,
        expected: row.tokens,
        groups: r.segments.length,
        decision: api.evaluateWord(r, [row.tokens]).status,
        ids: r.raw.map(p => p.primary.label), reliable: r.tokens,
        reasons: [...r.reasons, ...r.segments.map((s) => s.reason)],
      });
    }
    const sample = rows[0].find((r, i) => i % 2 === 0 && r.word.toLowerCase() === 'bata');
    const ibon = rows[0].find((r, i) => i % 2 === 0 && r.word.toLowerCase() === 'ibon');
    const mata = rows[0].find((r, i) => i % 2 === 0 && r.word.toLowerCase() === 'mata');
    const originals = (r) =>
      r.units.map((u) => ({ ...guided[u.sha256], strokes: filterPoints(guided[u.sha256].strokes) }));
    const [ba, ta] = originals(sample);
    const im = await picture(0, sample.image);
    window.offlineCases = [
      { mode: 'guided', fields: [ba, ta] },
      {
        mode: 'freehand',
        field: { geometry: { width: im.width, height: im.height }, strokes: filterPoints(sample.strokes) },
      },
    ];
    const [vowel, bu, n] = originals(ibon);
    const [ma] = originals(mata);
    function add(f, line) {
      return { ...f, strokes: [...f.strokes, line] };
    }
    const end = ba.strokes.flat().reduce((a, b) => (a.x > b.x ? a : b));
    const body = bu.strokes.filter((s) => s.length > 1);
    const tests = [
      ['missing', [ba], sample.tokens],
      ['extra', [ba, ta, ta], sample.tokens],
      ['order', [ta, ba], sample.tokens],
      ['wrong', [ma, ta], sample.tokens],
      ['branch', [add(ba, [end, { x: 0.98, y: 0.05 }]), ta], sample.tokens],
      [
        'stray',
        [
          add(ba, [
            { x: 0.05, y: 0.05 },
            { x: 0.2, y: 0.08 },
          ]),
          ta,
        ],
        sample.tokens,
      ],
      ['no-kudlit', [vowel, { ...bu, strokes: body }, n], ibon.tokens],
      [
        'upper-kudlit',
        [
          vowel,
          add({ ...bu, strokes: body }, [
            { x: 0.5, y: 0.06 },
            { x: 0.5, y: 0.06 },
          ]),
          n,
        ],
        ibon.tokens,
      ],
    ];
    if (body.length === bu.strokes.length) throw Error('Expected stationary kudlit fixture');
    const outcomes = [];
    for (const [name, fields, expected] of tests) {
      for (const mode of ['guided', 'freehand']) {
        const combined = fields.flatMap((f, i) =>
          f.strokes.map((line) => line.map((p) => ({ x: (p.x + i) / fields.length, y: p.y })))
        );
        const result = await api.recognizeWord(
          mode === 'guided'
            ? { mode, fields }
            : { mode, field: { strokes: combined, geometry: { width: fields.length * 200, height: 200 } } }
        );
        const grade = api.evaluateWord(result, [expected]).status;
        outcomes.push({
          name,
          mode,
          grade,
          ids: result.raw.map(p => p.primary.label), reliable: result.tokens,
          reasons: [...result.reasons, ...result.segments.map((s) => s.reason).filter(Boolean)],
        });
      }
    }
    return { controls: outcomes, problems };
  });
  if (process.env.BAYA_PARITY_DIR) await run(parity);
  if (extended) {
    await run(auditNa);
    await run(variationChecks);
  }
  if (process.env.BAYA_VERIFY_OFFLINE) {
    preparing = true;
    await run(async () => {
      await navigator.serviceWorker.register('/sw.js');
      const { active } = await navigator.serviceWorker.ready;
      const channel = new MessageChannel();
      const report = new Promise((resolve) => (channel.port1.onmessage = (e) => resolve(e.data)));
      active.postMessage({ type: 'BAYA_PREPARE' }, [channel.port2]);
      const state = await report;
      if (state.phase !== 'validating' || state.verifiedFiles !== state.totalFiles)
        throw Error(JSON.stringify(state));
      return { verified: state.verifiedFiles };
    });
    offline = true;
    await run(async () => {
      const offlineChecks = [];
      for (const input of offlineCases) {
        await api.disposeBayaModel();
        const result = await api.recognizeWord(input);
        const status = api.evaluateWord(result, api.acceptedSequences('bata')).status;
        if (status !== 'correct' || !result.candidates.includes('bata'))
          throw Error(input.mode + ' failed offline: ' + status);
        offlineChecks.push({ mode: input.mode, status });
      }
      return { offlineChecks };
    });
  }
  if (process.env.BAYA_V4_REPORT)
    fs.writeFileSync(
      process.env.BAYA_V4_REPORT,
      JSON.stringify(Object.assign({}, ...measurements), null, 2) + '\n',
      { flag: 'wx' }
    );
  if (
    measurements.some((m) => m.controls?.some((c) => c.grade === 'correct' || c.grade === 'technical-error'))
  )
    throw Error('Unexpected control decision');
} finally {
  ws.close();
  await b.close();
  server.close();
}
