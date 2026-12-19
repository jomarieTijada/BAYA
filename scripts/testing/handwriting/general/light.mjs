import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';

const [root, split] = process.argv.slice(2);
const result = await build({
  entryPoints: ['apps/mobile/ml/generalizedStructure.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
});
const cache = fs.mkdtempSync(path.join(tmpdir(), 'baya-replay-'));
const script = path.join(cache, 'features.cjs');
fs.writeFileSync(script, result.outputFiles[0].contents);
const { describe, compareSkeletons } = createRequire(import.meta.url)(script);
fs.unlinkSync(script);
fs.rmdirSync(cache);
const refs = new Map(),
  rows = [];
for (const folder of [root, path.join(root, 'supplement')]) {
  const lines = fs.readFileSync(path.join(folder, 'ocr_snn_ssim_local.jsonl'), 'utf8').trim().split('\n');
  for (const record of lines.slice(1)) {
    const r = JSON.parse(record);
    if (r.split !== split) continue;
    const mask = Buffer.from(r.mask, 'base64');
    const start = performance.now();
    const a = describe(Uint8Array.from({ length: 25600 }, (_, i) => 255 * ((mask[i >> 3] >> (i & 7)) & 1)));
    const geometry = (r.refs || []).map((ref) => {
      const key = r.label + '/' + String(ref.referenceIndex).padStart(2, '0') + '.png';
      if (!refs.has(key)) {
        const png = PNG.sync.read(
          fs.readFileSync('apps/mobile/public/assets/models/baybayin/v5-hybrid/reference_templates/' + key)
        );
        refs.set(key, describe(Uint8Array.from({ length: 25600 }, (_, i) => 255 - png.data[i * 4])));
      }
      return compareSkeletons(a, refs.get(key), ref.dx, ref.dy);
    });
    rows.push({ source: r.source, target: r.target, geometry, ms: performance.now() - start });
  }
}
fs.writeFileSync(path.join(root, split + '-light.json'), JSON.stringify(rows), { flag: 'wx' });
console.log(split, rows.length);
