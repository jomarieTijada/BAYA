/**
 * Replays the real phone drawings at several capture pen widths.
 * The capture rasterizer stamps a disk of radius pen/2 on each stroke point, so
 * widening the ink mask by r is the same drawing with a pen r px wider.
 * Runs the shipped model, preprocessing and validation policy.
 */
import { build } from 'esbuild';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { openTestBrowser } from '../device-browser.mjs';

const publicRoot = path.resolve('apps/mobile/public');
const fixtures = path.resolve('scripts/testing/handwriting/fixtures');
const bundle = await build({
  stdin: {
    contents: `export * from './apps/mobile/ml/writingRecognition';
export * from './apps/mobile/ml/bayaPreprocessing';
export * from './apps/mobile/ml/recognitionReliability';
export { isValidWritingResult } from './apps/mobile/content/writingMastery';
export {disposeBayaModel} from './apps/mobile/ml/bayaModel';`,
    resolveDir: process.cwd(),
  },
  resolveExtensions: ['.web.ts', '.ts', '.js', '.json'],
  bundle: true,
  write: false,
  format: 'esm',
  loader: { '.png': 'empty' },
  platform: 'browser',
  target: 'es2022',
  define: { __DEV__: 'true' },
});

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost').pathname;
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  if (url === '/')
    return res.end('<!doctype html><title>BAYA thickness replay</title>');
  if (url === '/assessment.js') {
    res.setHeader('Content-Type', 'text/javascript');
    return res.end(bundle.outputFiles[0].contents);
  }
  const file = url.startsWith('/fixture/')
    ? path.join(fixtures, path.basename(url))
    : path.resolve(publicRoot, '.' + url);
  const inside = url.startsWith('/fixture/')
    ? file.startsWith(fixtures + path.sep)
    : file.startsWith(publicRoot + path.sep);
  if (!inside || !fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader(
    'Content-Type',
    file.endsWith('.png')
      ? 'image/png'
      : file.endsWith('.js')
        ? 'text/javascript'
        : file.endsWith('.wasm')
          ? 'application/wasm'
          : 'application/octet-stream'
  );
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
let browser, ws;
try {
  const port = server.address().port;
  browser = await openTestBrowser(port);
  ws = new WebSocket(browser.target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const r = JSON.parse(e.data);
    pending.get(r.id)?.(r);
    pending.delete(r.id);
  };
  const call = (method, params) =>
    new Promise((resolve) => {
      const n = ++id;
      pending.set(n, resolve);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  await call('Page.navigate', { url: 'http://127.0.0.1:' + port });
  await delay(350);
  const evaluate = async (expression) => {
    const { result, error } = await call('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (error || result.exceptionDetails)
      throw Error(JSON.stringify(error ?? result.exceptionDetails));
    return result.result.value;
  };
  await evaluate(`(async()=>{
    const originalInfo = console.info;
    console.info = (message, ...args) => {
      if (message === '[BAYA V4] Reference comparison') window.lastComparison = JSON.parse(args[0]);
      else originalInfo.call(console, message, ...args);
    };
    window.api = await import('/assessment.js');
    window.mask = async (url) => {
      const response = await fetch(url);
      const bitmap = await createImageBitmap(await response.blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0); bitmap.close();
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const out = new Uint8Array(canvas.width * canvas.height);
      for (let i = 0; i < out.length; i++) {
        const lum = Math.round((19595 * data[4*i] + 38470 * data[4*i+1] + 7471 * data[4*i+2]) / 65536);
        out[i] = 255 - lum;
      }
      return { width: canvas.width, height: canvas.height, ink: Array.from(out) };
    };
    const stamp = (ink, size, cx, cy, r) => {
      for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
        const y = cy + dy; if (y < 0 || y >= size) continue;
        for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
          const x = cx + dx; if (x < 0 || x >= size) continue;
          const d = Math.hypot(dx, dy);
          const v = Math.round(255 * Math.min(1, Math.max(0, r + 0.5 - d)));
          const j = y * size + x;
          if (v > ink[j]) ink[j] = v;
        }
      }
    };
    // Dilate (r>0) or erode (r<0) with a disk of radius |r| px.
    window.resizeInk = (source, size, r) => {
      const ink = Uint8Array.from(source);
      if (r === 0) return ink;
      if (r > 0) {
        for (let i = 0; i < ink.length; i++) if (ink[i] >= 128)
          stamp(ink, size, i % size, Math.floor(i / size), r);
        return ink;
      }
      const inverted = Uint8Array.from(ink, (v) => 255 - v);
      const grown = Uint8Array.from(inverted);
      for (let i = 0; i < inverted.length; i++) if (inverted[i] >= 128)
        stamp(grown, size, i % size, Math.floor(i / size), -r);
      return Uint8Array.from(grown, (v) => 255 - v);
    };
    window.inkWidth = (ink, size) => {
      let area = 0, edge = 0;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const i = y * size + x; if (ink[i] < 128) continue;
        area++;
        const border = x === 0 || y === 0 || x === size - 1 || y === size - 1 ||
          ink[i-1] < 128 || ink[i+1] < 128 || ink[i-size] < 128 || ink[i+size] < 128;
        if (border) edge++;
      }
      return edge ? (2 * area) / edge : 0;
    };
    window.extentOf = (ink, size) => {
      let left = size, right = -1, top = size, bottom = -1;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
        if (ink[y * size + x] >= 128) {
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
      return Math.max(right - left + 1, bottom - top + 1);
    };
    // Adds an extra wavy line, the way a learner drawing it on the canvas would.
    window.withWavyLine = (source, size, pen, y0) => {
      const ink = Uint8Array.from(source);
      const points = [];
      for (let x = Math.round(0.06 * size); x <= Math.round(0.94 * size); x += 2)
        points.push([x, Math.round(y0 * size + 0.05 * size * Math.sin((x / size) * Math.PI * 5))]);
      for (const [x, y] of points) stamp(ink, size, x, y, pen / 2);
      return ink;
    };
    // A learner drawing a small glyph: same shape, smaller extent on the canvas.
    window.scaleGlyph = async (url, targetExtent, size) => {
      const response = await fetch(url);
      const bitmap = await createImageBitmap(await response.blob());
      const probe = new OffscreenCanvas(bitmap.width, bitmap.height);
      const probeCtx = probe.getContext('2d', { willReadFrequently: true });
      probeCtx.drawImage(bitmap, 0, 0);
      const src = probeCtx.getImageData(0, 0, bitmap.width, bitmap.height).data;
      let left = bitmap.width, right = -1, top = bitmap.height, bottom = -1;
      for (let y = 0; y < bitmap.height; y++) for (let x = 0; x < bitmap.width; x++) {
        const i = y * bitmap.width + x;
        const lum = Math.round((19595 * src[4*i] + 38470 * src[4*i+1] + 7471 * src[4*i+2]) / 65536);
        if (255 - lum < 128) continue;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
      const side = Math.max(right - left + 1, bottom - top + 1);
      const scale = targetExtent / side;
      const drawnW = Math.round((right - left + 1) * scale), drawnH = Math.round((bottom - top + 1) * scale);
      const canvas = new OffscreenCanvas(size, size);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, left, top, right - left + 1, bottom - top + 1,
        Math.round((size - drawnW) / 2), Math.round((size - drawnH) / 2), drawnW, drawnH);
      bitmap.close();
      const { data } = ctx.getImageData(0, 0, size, size);
      const ink = new Uint8Array(size * size);
      for (let i = 0; i < ink.length; i++) {
        const lum = Math.round((19595 * data[4*i] + 38470 * data[4*i+1] + 7471 * data[4*i+2]) / 65536);
        ink[i] = 255 - lum;
      }
      return Array.from(ink);
    };
    window.grade = async (ink, size, target) => {
      const rgba = new Uint8ClampedArray(size * size * 4);
      for (let i = 0; i < ink.length; i++) {
        const v = 255 - ink[i];
        rgba[4*i] = v; rgba[4*i+1] = v; rgba[4*i+2] = v; rgba[4*i+3] = 255;
      }
      const prepared = api.preprocessBayaImageWithTransform({ width: size, height: size, data: rgba });
      const [top] = await api.recognizePrepared(prepared, 3, { expectedCharacter: target });
      const bank = window.lastComparison?.references ?? [];
      const rejectedBy = window.lastComparison?.rejectedBy;
      return {
        label: top.label, probability: top.probability, passed: top.shape.passed,
        reason: top.shape.reason, fusion: top.shape.fusion, snn: top.shape.snn,
        ssim: top.shape.foregroundSSIM,
        extra_fraction: top.shape.extra_fraction, missing_fraction: top.shape.missing_fraction,
        extra_span: top.shape.extra_span, missing_span: top.shape.missing_span,
        referenceIndex: top.shape.referenceIndex,
        modelInkPixels: prepared.ink.reduce((n, v) => n + Number(v > 30), 0),
        failing: bank.filter((entry) => entry.failed.length).map((entry) => entry.failedCondition),
        rejectedByCondition: rejectedBy?.condition ?? null,
      };
    };
    // Real canvas submission through the production capture code, using the ink centreline.
    window.skeleton = (ink, size) => {
      const img = Uint8Array.from(ink, (v) => (v >= 128 ? 1 : 0));
      const at = (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? 0 : img[y * size + x]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const step of [0, 1]) {
          const remove = [];
          for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
            if (!img[y * size + x]) continue;
            const p2 = at(x, y-1), p3 = at(x+1, y-1), p4 = at(x+1, y), p5 = at(x+1, y+1);
            const p6 = at(x, y+1), p7 = at(x-1, y+1), p8 = at(x-1, y), p9 = at(x-1, y-1);
            const b = p2+p3+p4+p5+p6+p7+p8+p9;
            if (b < 2 || b > 6) continue;
            const ring = [p2,p3,p4,p5,p6,p7,p8,p9,p2];
            let a = 0;
            for (let k = 0; k < 8; k++) if (ring[k] === 0 && ring[k+1] === 1) a++;
            if (a !== 1) continue;
            if (step === 0 ? (p2*p4*p6 !== 0 || p4*p6*p8 !== 0) : (p2*p4*p8 !== 0 || p2*p6*p8 !== 0)) continue;
            remove.push(y * size + x);
          }
          if (remove.length) { changed = true; for (const i of remove) img[i] = 0; }
        }
      }
      return Array.from(img);
    };
    window.strokesFrom = (skel, size, geometry) => {
      const present = new Set();
      for (let i = 0; i < skel.length; i++) if (skel[i]) present.add(i);
      const neighbours = (i) => {
        const x = i % size, y = Math.floor(i / size), out = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const j = ny * size + nx;
          if (present.has(j)) out.push(j);
        }
        return out;
      };
      // Kept in capture pixels: this is exactly what captureWritingRgba receives.
      const toPoint = (i) => ({ x: i % size, y: Math.floor(i / size) });
      const used = new Set(), strokes = [];
      while (used.size < present.size) {
        let start = null;
        for (const i of present) if (!used.has(i) && neighbours(i).length <= 1) { start = i; break; }
        if (start === null) for (const i of present) if (!used.has(i)) { start = i; break; }
        const path = [start]; used.add(start);
        let current = start;
        for (;;) {
          const next = neighbours(current).filter((j) => !used.has(j));
          if (!next.length) break;
          current = next[0]; used.add(current); path.push(current);
        }
        strokes.push(path.map(toPoint));
      }
      return strokes;
    };
    window.canvasSubmission = async (ink, size, target, geometry) => {
      const strokes = strokesFrom(skeleton(ink, size), size, geometry)
        .map(stroke => stroke.map(({x,y}) => ({x:x/size,y:y/size})));
      const [top] = await api.recognizeWriting(strokes, geometry, 1, { expectedCharacter: target });
      return { strokes: strokes.length, label: top.label, probability: top.probability,
        passed: top.shape.passed, fusion: top.shape.fusion, snn: top.shape.snn,
        extra_fraction: top.shape.extra_fraction, missing_fraction: top.shape.missing_fraction,
        extra_span: top.shape.extra_span };
    };
    // The same centreline strokes painted the way captureWritingRgba paints them,
    // at a chosen pen width, so one drawing can be replayed at many weights.
    window.renderPen = (skel, size, pen) => {
      const canvas = new OffscreenCanvas(size, size);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = '#000'; ctx.fillStyle = '#000';
      ctx.lineWidth = pen; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const stroke of skel) {
        if (!stroke.length) continue;
        if (stroke.length === 1) {
          ctx.beginPath(); ctx.arc(stroke[0].x, stroke[0].y, pen / 2, 0, Math.PI * 2); ctx.fill();
          continue;
        }
        ctx.beginPath(); ctx.moveTo(stroke[0].x, stroke[0].y);
        for (let i = 1; i < stroke.length; i++) ctx.lineTo(stroke[i].x, stroke[i].y);
        ctx.stroke();
      }
      const { data } = ctx.getImageData(0, 0, size, size);
      const ink = new Uint8Array(size * size);
      for (let i = 0; i < ink.length; i++) {
        const lum = Math.round((19595 * data[4*i] + 38470 * data[4*i+1] + 7471 * data[4*i+2]) / 65536);
        ink[i] = 255 - lum;
      }
      return ink;
    };
    window.strokeBox = (strokes, size) => {
      let left = size, right = 0, top = size, bottom = 0;
      for (const stroke of strokes) for (const point of stroke) {
        left = Math.min(left, point.x); right = Math.max(right, point.x);
        top = Math.min(top, point.y); bottom = Math.max(bottom, point.y);
      }
      return { extent: Math.max(right - left, bottom - top), left, right, top, bottom };
    };
    window.capturePen = (extent, size) =>
      Math.min(size * 0.07, Math.max(size * (13 / 1000), extent * (8.4 * 1.34) / 160));
    window.smallCanvas = async (url, targetExtent, size, target) => {
      const ink = Uint8Array.from(await scaleGlyph(url, targetExtent, size));
      const strokes = strokesFrom(skeleton(ink, size), size, { width: 1, height: 1 });
      const box = strokeBox(strokes, size);
      const pen = capturePen(box.extent, size);
      return { extent: Math.round(box.extent), pen: Number(pen.toFixed(2)),
        ...await grade(renderPen(strokes, size, pen), size, target) };
    };
    window.wavyCanvas = async (url, size, target, gap, amplitude) => {
      const m = await mask(url);
      const ink = Uint8Array.from(m.ink);
      const strokes = strokesFrom(skeleton(ink, size), size, { width: 1, height: 1 });
      let left = size, right = 0, bottom = 0;
      for (let i = 0; i < ink.length; i++) if (ink[i] >= 128) {
        left = Math.min(left, i % size); right = Math.max(right, i % size);
        bottom = Math.max(bottom, Math.floor(i / size));
      }
      const line = [];
      const y0 = Math.min(size - 2, bottom + gap);
      for (let x = Math.max(2, left - 24); x <= Math.min(size - 2, right + 24); x += 2)
        line.push({ x, y: y0 + amplitude * Math.sin(x / 16) });
      strokes.push(line);
      const box = strokeBox(strokes, size);
      const pen = capturePen(box.extent, size);
      return { extent: Math.round(box.extent), pen: Number(pen.toFixed(2)),
        ...await grade(renderPen(strokes, size, pen), size, target) };
    };
    // A wavy line drawn across the glyph itself, inside the reference tolerance.
    window.wavyOver = async (url, size, target, amplitude, dy) => {
      const m = await mask(url);
      const ink = Uint8Array.from(m.ink);
      const strokes = strokesFrom(skeleton(ink, size), size, { width: 1, height: 1 });
      let left = size, right = 0, top = size, bottom = 0;
      for (let i = 0; i < ink.length; i++) if (ink[i] >= 128) {
        left = Math.min(left, i % size); right = Math.max(right, i % size);
        top = Math.min(top, Math.floor(i / size)); bottom = Math.max(bottom, Math.floor(i / size));
      }
      const y0 = Math.round((top + bottom) / 2) + dy;
      const line = [];
      for (let x = Math.max(2, left - 6); x <= Math.min(size - 2, right + 6); x += 2)
        line.push({ x, y: y0 + amplitude * Math.sin(x / 12) });
      strokes.push(line);
      const box = strokeBox(strokes, size);
      const pen = capturePen(box.extent, size);
      return { extent: Math.round(box.extent), pen: Number(pen.toFixed(2)),
        ...await grade(renderPen(strokes, size, pen), size, target) };
    };
    // Same drawing captured at a higher raster size: do small drawings survive?
    window.rez = async (url, targetExtent, canvasSize, target) => {
      const ink = Uint8Array.from(await scaleGlyph(url, targetExtent, canvasSize));
      const strokes = strokesFrom(skeleton(ink, canvasSize), canvasSize, { width: 1, height: 1 });
      const box = strokeBox(strokes, canvasSize);
      const pen = capturePen(box.extent, canvasSize);
      return { canvasSize, extent: Math.round(box.extent), pen: Number(pen.toFixed(2)),
        ...await grade(renderPen(strokes, canvasSize, pen), canvasSize, target) };
    };
    await api.disposeBayaModel();
  })()`);

  if (process.argv.includes('--structure')) {
    const { replayStructure } = await import('./replay-structure.mjs');
    await replayStructure(evaluate);
  } else {
    await replayWidths(evaluate);
  }
} finally {
  ws?.close();
  await browser?.close();
  server.close();
}

async function replayWidths(evaluate) {
  const geometry = { width: 352, height: 190 };
  const weights = [0.045, 0.05, 0.055, 0.06, 0.065, 0.0703];
  const reports = [];
  const cases = [
    { name: 'mobile-a-clean', file: 'mobile-a-clean.png', size: 256, target: 'a' },
    { name: 'historical-a', file: 'historical-a.png', size: 238, target: 'a' },
    { name: 'historical-e_i', file: 'historical-e_i.png', size: 238, target: 'e_i' },
    { name: 'historical-o_u', file: 'historical-o_u.png', size: 238, target: 'o_u' },
  ];
  for (const item of cases) {
    const base = await evaluate(
      `(async()=>{const m=await mask('/fixture/${item.file}');window.current=m.ink;return {width:m.width,width_px:inkWidth(Uint8Array.from(m.ink),${item.size}),extent:extentOf(Uint8Array.from(m.ink),${item.size})};})()`
    );
    const rows = [];
    // pen = weight * drawing extent, the shipped capture rule.
    for (const weight of weights) {
      const pen = weight * base.extent;
      const radius = (pen - base.width_px) / 2;
      const row = await evaluate(
        `(async()=>{const ink=resizeInk(window.current,${item.size},${radius});return grade(ink,${item.size},'${item.target}');})()`
      );
      rows.push({ weight, pen: Number(pen.toFixed(2)), modelInk: Number((weight * 119.4).toFixed(2)), ...row });
    }
    reports.push({ ...item, base: { width_px: Number(base.width_px.toFixed(2)), extent: base.extent }, rows });
  }

  // Small glyphs: extent below the 47 px where the minimum pen clamp takes over.
  const smalls = [];
  for (const targetExtent of [20, 30, 45, 60]) {
    const scaled = await evaluate(
      `(async()=>{const ink=await scaleGlyph('/fixture/historical-o_u.png',${targetExtent},256);window.small=ink;return {extent:extentOf(Uint8Array.from(ink),256),width:inkWidth(Uint8Array.from(ink),256)};})()`
    );
    for (const [label, pen] of [
      ['weight 0.0703', 0.0703 * targetExtent],
      ['weight 0.055', 0.055 * targetExtent],
      ['clamp 3.33', 3.33],
    ]) {
      const row = await evaluate(
        `(async()=>{const ink=resizeInk(Uint8Array.from(window.small),256,(${pen}-${scaled.width})/2);return grade(ink,256,'o_u');})()`
      );
      smalls.push({ targetExtent, rule: label, pen: Number(pen.toFixed(2)), extent: scaled.extent, ...row });
    }
  }

  // A with an extra wavy line: same A ink plus a wavy line, at two pen rules.
  const extra = [];
  for (const pen of [3.3, 5.5, 7.7, 11]) {
    const row = await evaluate(
      `(async()=>{const m=await mask('/fixture/mobile-a-clean.png');const base=inkWidth(Uint8Array.from(m.ink),256);
        const ink=withWavyLine(resizeInk(Uint8Array.from(m.ink),256,(${pen}-base)/2),256,${pen},0.82);
        return {extent:extentOf(ink,256),...await grade(ink,256,'a')};})()`
    );
    extra.push({ pen, ...row });
  }

  // Pen sweep on canvas-rendered centreline strokes: the real capture raster.
  const canvas = [];
  for (const item of [
    { name: 'a-clean', file: 'mobile-a-clean.png', target: 'a' },
    { name: 'historical-a', file: 'historical-a.png', target: 'a' },
    { name: 'e_i', file: 'historical-e_i.png', target: 'e_i' },
    { name: 'o_u', file: 'historical-o_u.png', target: 'o_u' },
  ]) {
    await evaluate(
      `(async()=>{const m=await mask('/fixture/${item.file}');window.skel=strokesFrom(skeleton(Uint8Array.from(m.ink),m.width),m.width,{width:1,height:1});
        window.skelSize=m.width; return window.skel.length;})()`
    );
    const rows = [];
    for (const pen of [4, 5, 6, 7, 8, 9, 10, 12, 14]) {
      const row = await evaluate(
        `(async()=>{const ink=renderPen(window.skel,window.skelSize,${pen});
          const modelInk=(()=>{return ${pen};})();
          return {pen:${pen}, extent:extentOf(ink,window.skelSize), ...await grade(ink,window.skelSize,'${item.target}')};})()`
      );
      rows.push(row);
    }
    canvas.push({ ...item, rows });
  }
  // A with a wavy line drawn across the glyph.
  const overlap = [];
  for (const y0 of [0.45, 0.62]) {
    const row = await evaluate(
      `(async()=>{const m=await mask('/fixture/mobile-a-clean.png');
        const ink=Uint8Array.from(m.ink); const extent=extentOf(ink,256);
        const pen=Math.min(256*0.07,Math.max(256*(13/1000),extent*(8.4*1.34)/160));
        return {pen:Number(pen.toFixed(2)), ...await grade(withWavyLine(ink,256,pen,${y0}),256,'a')};})()`
    );
    overlap.push({ y0, ...row });
  }

  // Small drawings and a stray line, both through canvas-rendered strokes.
  const smallCanvas = [];
  for (const targetExtent of [30, 45, 60, 80])
    for (const [name, file, target] of [
      ['e_i', 'historical-e_i.png', 'e_i'],
      ['o_u', 'historical-o_u.png', 'o_u'],
    ])
      smallCanvas.push({ name, targetExtent,
        ...(await evaluate(`smallCanvas('/fixture/${file}',${targetExtent},256,'${target}')`)) });
  const stray = [];  for (const gap of [8, 16, 30])
    stray.push({ gap,
      ...(await evaluate(`wavyCanvas('/fixture/mobile-a-clean.png',256,'a',${gap},6)`)) });
  const over = [];
  for (const [amplitude, dy] of [[4, 0], [6, -8], [6, 8]])
    over.push({ amplitude, dy,
      ...(await evaluate(`wavyOver('/fixture/mobile-a-clean.png',256,'a',${amplitude},${dy})`)) });

  // Capture-size comparison for the same physical drawing sizes.
  const resolution = [];
  for (const [canvasSize, extents] of [[256, [30, 45, 60, 80]], [512, [60, 90, 120, 160]]])
    for (const targetExtent of extents)
      for (const [name, file, target] of [
        ['e_i', 'historical-e_i.png', 'e_i'],
        ['o_u', 'historical-o_u.png', 'o_u'],
      ])
        resolution.push({ name, canvasSize, targetExtent,
          ...(await evaluate(`rez('/fixture/${file}',${targetExtent},${canvasSize},'${target}')`)) });
  const strayBig = [];
  for (const [amplitude, dy] of [[4, 0], [6, 8]])
    strayBig.push({ amplitude, dy,
      ...(await evaluate(`wavyOver('/fixture/mobile-a-clean.png',256,'a',${amplitude},${dy})`)) });

  const mobile = [];
  for (const [index, target] of ['a', 'a', 'a', 'o_u', 'ka'].entries()) {
    const row = await evaluate(`(async()=>{
      const {ink} = await mask('/fixture/mobile-variation-${index+1}.png');
      const result = await canvasSubmission(Uint8Array.from(ink), 256, '${target}', {width:256,height:256});
      const report = window.lastComparison;
      const original = result.label === '${target}' && report.references.some(ref =>
        ref.fusion >= report.minimumFusion && ref.extra_fraction <= 0.2940243257535695 &&
        ref.checks.missing_fraction && ref.checks.extra_span && ref.checks.missing_span);
      const fusionOnly = result.label === '${target}' && report.references.some(ref => ref.fusion >= 0.76);
      return { ...result, original, fusionOnly, reason: report.rejectedBy?.reason };
    })()`);
    mobile.push(row);
  }
  console.log('Screenshot redraws', JSON.stringify(mobile));

  fs.writeFileSync(
    path.resolve('tmp/replay-thickness.json'),
    JSON.stringify({ reports, smalls, extra, overlap, canvas, smallCanvas, resolution, stray, over, strayBig, geometry }, null, 2)
  );
  for (const report of reports) {
    console.log(
      '\n' + report.name + ' target=' + report.target +
        ' inkWidth=' + report.base.width_px.toFixed(2) + ' extent=' + report.base.extent
    );
    for (const row of report.rows)
      console.log(
        '  w=' + String(row.weight).padEnd(6) + ' pen=' + String(row.pen).padEnd(5) + ' modelInk=' + String(row.modelInk).padEnd(5) +
          ' => ' + row.label.padEnd(9) + ' p=' + row.probability.toFixed(4) +
          ' ' + (row.passed ? 'PASS' : 'retry:' + row.reason) +
          ' snn=' + row.snn.toFixed(4) + ' ssim=' + row.ssim.toFixed(4) +
          ' fusion=' + row.fusion.toFixed(4) +
          ' extra=' + row.extra_fraction.toFixed(4) + ' span=' + row.extra_span.toFixed(4) +
          ' miss=' + row.missing_fraction.toFixed(4) + ' mspan=' + row.missing_span.toFixed(4) +
          (row.failing[0] ? ' | ' + row.failing[0] : '')
      );
  }
  console.log('\nA + extra wavy line');
  for (const row of extra)
    console.log(
      '  pen=' + String(row.pen).padEnd(5) + ' extent=' + row.extent +
        ' => ' + row.label.padEnd(9) + ' p=' + row.probability.toFixed(4) +
        ' ' + (row.passed ? 'PASS' : 'retry:' + row.reason) +
        ' fusion=' + row.fusion.toFixed(4) + ' extra=' + row.extra_fraction.toFixed(4) +
        ' span=' + row.extra_span.toFixed(4) + ' miss=' + row.missing_fraction.toFixed(4) +
        (row.rejectedByCondition ? ' | ' + row.rejectedByCondition : '')
    );
  console.log('\nSmall glyphs (o_u scaled down)');
  for (const row of smalls)
    console.log(
      '  extent=' + String(row.targetExtent).padEnd(3) + ' rule=' + row.rule.padEnd(12) +
        ' pen=' + String(row.pen).padEnd(5) + ' => ' + row.label.padEnd(9) +
        ' p=' + row.probability.toFixed(4) + ' ' + (row.passed ? 'PASS' : 'retry:' + row.reason) +
        ' snn=' + row.snn.toFixed(4) + ' fusion=' + row.fusion.toFixed(4) +
        (row.failing[0] ? ' | ' + row.failing[0] : '')
    );
  console.log('\nA with a wavy line across the glyph');
  for (const row of overlap)
    console.log(
      '  y0=' + String(row.y0).padEnd(5) + ' pen=' + String(row.pen).padEnd(5) +
        ' => ' + row.label.padEnd(9) + ' p=' + row.probability.toFixed(4) +
        ' ' + (row.passed ? 'PASS' : 'retry:' + row.reason) +
        ' fusion=' + row.fusion.toFixed(4) + ' extra=' + row.extra_fraction.toFixed(4) +
        ' span=' + row.extra_span.toFixed(4) +
        (row.failing[0] ? ' | ' + row.failing[0] : '')
    );
  console.log('\nSmall drawings through canvas strokes');
  for (const row of smallCanvas)
    console.log(
      '  ' + row.name.padEnd(4) + ' extent=' + String(row.targetExtent).padEnd(3) +
        ' pen=' + String(row.pen).padEnd(5) + ' => ' + row.label.padEnd(9) +
        ' p=' + row.probability.toFixed(4) + ' ' + (row.passed ? 'PASS' : 'retry:' + row.reason) +
        ' snn=' + row.snn.toFixed(4) + ' fusion=' + row.fusion.toFixed(4) +
        (row.failing[0] ? ' | ' + row.failing[0] : '')
    );
  console.log('\nA plus a stray wavy line (canvas strokes)');
  for (const row of stray)
    console.log(
      '  gap=' + String(row.gap).padEnd(3) + ' extent=' + String(row.extent).padEnd(4) +
        ' pen=' + String(row.pen).padEnd(5) + ' => ' + row.label.padEnd(9) +
        ' p=' + row.probability.toFixed(4) + ' ' + (row.passed ? 'PASS' : 'retry:' + row.reason) +
        ' fusion=' + row.fusion.toFixed(4) + ' extra=' + row.extra_fraction.toFixed(4) +
        ' span=' + row.extra_span.toFixed(4) + ' miss=' + row.missing_fraction.toFixed(4) +
        (row.failing[0] ? ' | ' + row.failing[0] : '')
    );
  console.log('\nA plus a wavy line drawn across the glyph (canvas strokes)');
  for (const row of over)
    console.log(
      '  amp=' + String(row.amplitude).padEnd(2) + ' dy=' + String(row.dy).padEnd(3) +
        ' extent=' + String(row.extent).padEnd(4) + ' pen=' + String(row.pen).padEnd(5) +
        ' => ' + row.label.padEnd(9) + ' p=' + row.probability.toFixed(4) +
        ' ' + (row.passed ? 'PASS' : 'retry:' + row.reason) +
        ' fusion=' + row.fusion.toFixed(4) + ' extra=' + row.extra_fraction.toFixed(4) +
        ' span=' + row.extra_span.toFixed(4) + ' miss=' + row.missing_fraction.toFixed(4) +
        (row.failing[0] ? ' | ' + row.failing[0] : '')
    );
  console.log('\nCapture size comparison (same drawing size on the canvas)');
  for (const row of resolution)
    console.log(
      '  ' + row.name.padEnd(4) + ' canvas=' + String(row.canvasSize).padEnd(4) +
        ' extent=' + String(row.extent).padEnd(4) + ' pen=' + String(row.pen).padEnd(5) +
        ' => ' + row.label.padEnd(9) + ' p=' + row.probability.toFixed(4) +
        ' ' + (row.passed ? 'PASS' : 'retry:' + row.reason) +
        ' snn=' + row.snn.toFixed(4) + ' ssim=' + row.ssim.toFixed(4) +
        ' fusion=' + row.fusion.toFixed(4) +
        (row.failing[0] ? ' | ' + row.failing[0] : '')
    );
  console.log('\nCanvas-rendered stroke pen sweep');
  for (const item of canvas) {
    console.log('\n' + item.name + ' target=' + item.target);
    for (const row of item.rows)
      console.log(
        '  pen=' + String(row.pen).padEnd(3) + ' extent=' + String(row.extent).padEnd(4) +
          ' => ' + row.label.padEnd(9) + ' p=' + row.probability.toFixed(4) +
          ' ' + (row.passed ? 'PASS' : 'retry:' + row.reason) +
          ' snn=' + row.snn.toFixed(4) + ' ssim=' + row.ssim.toFixed(4) +
          ' fusion=' + row.fusion.toFixed(4) + ' extra=' + row.extra_fraction.toFixed(4) +
          ' miss=' + row.missing_fraction.toFixed(4) +
          (row.failing[0] ? ' | ' + row.failing[0] : '')
      );
  }
}
