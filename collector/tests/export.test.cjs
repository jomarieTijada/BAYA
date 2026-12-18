const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { PNG } = require('pngjs');
const JSZip = require('jszip');
const { JsiSkApi } = require('../node_modules/@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia');
const types = require('../node_modules/@shopify/react-native-skia/lib/commonjs/skia/types');
const { CAPTURE_VERSION, normalizeAttempt, projectedInk, penWidth, guideSource } =
  require('../apps/mobile/src/services/geometry');
const { BAYBAYIN_CLASSES } = require('@baya/shared-types');

test('all guide IDs, origins and SHA-256 hashes match the packaged originals', () => {
  const guides = require('../apps/mobile/assets/baybayin-guides/selected_sources.json');
  const mapping = readFileSync('apps/mobile/src/data/baybayinReferenceImages.ts', 'utf8');
  assert.deepEqual(Object.keys(guides), BAYBAYIN_CLASSES);
  assert.equal(Object.values(guides).filter(g => g.origin === 'gavino-png').length, 59);
  for (const id of BAYBAYIN_CLASSES) {
    const raw = readFileSync('apps/mobile/assets/baybayin-guides/' + id + '.png');
    assert.equal(createHash('sha256').update(raw).digest('hex'), guides[id].sha256);
    assert.equal(guideSource(id), guides[id].origin);
    assert.ok(mapping.includes(id + ": require('../../assets/baybayin-guides/" + id + ".png')"));
  }
});

function sample(size) {
  const stroke = (strokeId, coords) => ({
    strokeId, startedAtMs: strokeId * 100, endedAtMs: strokeId * 100 + 50,
    points: coords.map(([x, y], i) => ({ x: size * x, y: size * y, t: strokeId * 100 + i * 20 })),
  });
  return {
    attemptId: 'test-' + size, appVersion: CAPTURE_VERSION, schemaVersion: 2,
    targetClass: 'be_bi', observedClass: null, reviewStatus: 'unreviewed',
    canvasWidth: size, canvasHeight: size, durationMs: 250,
    strokes: [stroke(0, [[0.125, 0.5], [0.875, 0.5]]), stroke(1, [[0.5, 0.25]]),
      stroke(2, [[0.98, 0.95], [0.98, 0.95]])],
  };
}

test('geometry preserves pen excursions, timing, separate marks and rectangular padding', () => {
  const source = sample(300);
  source.strokes[0].points[1].x = 330;
  const copy = structuredClone(source);
  const normalized = normalizeAttempt(source);
  assert.deepEqual(source, copy);
  assert.deepEqual(normalized.strokes[0].points[1], { x: 1.1, y: 0.5, t: 20 });
  assert.equal(normalized.strokes[1].points.length, 1);
  const padded = projectedInk(normalizeAttempt({ ...source, canvasWidth: 600 }));
  assert.equal(padded.strokes[1].points[0].y, 84);
  assert.equal(normalizeAttempt({ ...source, appVersion: undefined }).guideSource, 'legacy');
});

test('the label-only update keeps the guide and pen metadata of 1.4.0 captures', () => {
  const previous = normalizeAttempt({ ...sample(600), appVersion: '1.4.0' });
  assert.equal(previous.guideSource, 'gavino-png');
  assert.equal(previous.normalizedStrokeWidth, normalizeAttempt(sample(600)).normalizedStrokeWidth);
  assert.equal(CAPTURE_VERSION, require('../apps/mobile/app.json').expo.version);
});

test('export preserves raw bytes and yields identical 224px PNGs at multiple capture sizes', async () => {
  // Exercise the production encoder with real CPU Skia. Only native storage and sharing are in memory.
  const bind = (name, exports) => {
    const id = require.resolve(name);
    require.cache[id] = { id, filename: id, loaded: true, exports };
  };
  global.__DEV__ = false;
  const ck = await require('canvaskit-wasm')();
  bind('@shopify/react-native-skia', { ...types, Skia: JsiSkApi(ck) });
  const { inkPng } = require('../apps/mobile/src/services/inkPng');
  const samples = [200, 350, 450].map(sample);
  const originals = new Map();
  for (const a of samples) {
    const width = a.canvasWidth;
    const png = inkPng({ strokes: a.strokes, width, height: width, strokeWidth: penWidth(width, width) });
    originals.set('attempt_' + a.attemptId + '.png', Buffer.from(png));
  }
  let archive;
  bind('expo-file-system', {
    Paths: { cache: 'cache', document: 'document' },
    File: class {
      constructor(...parts) { this.uri = parts.at(-1); this.exists = originals.has(this.uri); }
      base64() { return originals.get(this.uri).toString('base64'); }
      write(bytes) { archive = bytes; }
      delete() {}
    },
  });
  bind('expo-sharing', { isAvailableAsync: async () => true, shareAsync: async () => {} });
  bind('../packages/db/src/handwritingRepository', {
    getCollectionSessionState: async () => ({ attemptIdsByClass: { be_bi: samples.map(a => a.attemptId) } }),
    getCollectionSessionAttempts: async () => samples,
  });
  const { exportDataset } = require('../apps/mobile/src/services/datasetExport');
  await exportDataset({});
  const zip = await JSZip.loadAsync(archive, { checkCRC32: true });
  const json = async name => JSON.parse(await zip.file(name).async('string'));
  const rows = await json('attempts.json');
  assert.equal(rows.length, 3);
  assert.equal((await json('metadata.json')).normalizedImageCount, 3);
  let first;
  for (const [i, row] of rows.entries()) {
    assert.deepEqual(row.strokes, samples[i].strokes);
    const raw = await zip.file(row.imageUri).async('nodebuffer');
    assert.deepEqual(raw, originals.get(row.imageUri.split('/').at(-1)));
    assert.equal(PNG.sync.read(raw).width, row.canvasWidth);
    const normalized = await json(row.normalizedStrokeUri);
    assert.deepEqual(normalized.strokes[1].points, [{ x: 0.5, y: 0.25, t: 100 }]);
    const image = PNG.sync.read(await zip.file(row.normalizedImageUri).async('nodebuffer'));
    assert.deepEqual([image.width, image.height], [224, 224]);
    if (first) assert.deepEqual(image.data, first);
    first = image.data;
    const pixel = (x, y) => image.data[4 * (x + y * 224)];
    for (const [x, y] of [[112, 112], [112, 56], [219, 213]]) assert.equal(pixel(x, y), 0);
    for (let y = 0; y < 224; y++) for (let x = 0; x < 224; x++) {
      if (Math.abs(y - 112) <= 5 && x >= 23 && x <= 201) continue;
      if (Math.hypot(x - 112, y - 56) <= 6 || Math.hypot(x - 219, y - 213) <= 6) continue;
      assert.equal(pixel(x, y), 255);
    }
  }
});
