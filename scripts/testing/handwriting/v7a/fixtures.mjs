import { build } from 'esbuild';
import { readFileSync as read } from 'node:fs';
import { createRequire } from 'node:module';
import { PNG } from 'pngjs';
import assert from 'node:assert/strict';
const dir = 'ml/research/v7a-standard/reports/preprocessing_fixtures/';
const load = (name) => JSON.parse(read(dir + name + '.json'));
const png = (name) => PNG.sync.read(read(dir + name + '.png'));
await build({
  stdin: {
    contents: `export * from './apps/mobile/ml/shared/vector';
export * from './apps/mobile/ml/shared/features';
export * from './apps/mobile/ml/bayaPreprocessing';
export * from './apps/mobile/ml/v7a/score';`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  outfile: 'tmp/v7a-check/fixtures.cjs',
});
const app = createRequire(import.meta.url)('../../../../tmp/v7a-check/fixtures.cjs');
const geom = load('geometry'),
  images = [];
let failures = 0;
for (const [i, key] of geom.order.entries()) {
  const { w, h, paths } = load('inputs')[key];
  const { ink } = paths.length
    ? app.renderVector(
        paths.map((p) => p.map(([x, y]) => ({ x, y }))),
        { width: w, height: h },
      )
    : app.preprocessBayaImageWithTransform(png('raster_input'));
  const expected = png(key + '_output').data;
  const diff = ink.filter((v, j) => v !== expected[4 * j]).length;
  const features = app.features(ink);
  images.push(ink);
  const scores = app.measure(ink, images[0], 'a');
  const wrong = {};
  for (const [k, v] of Object.entries({ ...geom.features[i], ...geom.against_first[i] })) {
    if (k === 'ssim_unaligned') continue;
    const actual = features[k] ?? scores[k];
    if (!(Math.abs(actual - v) < 1e-8)) wrong[k] = [actual, v];
  }
  console.log(key, { diff, wrong });
  if (diff || Object.keys(wrong).length) failures++;
}
assert.equal(failures, 0);
