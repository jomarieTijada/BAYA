import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { activeModel, workerUrl } from './release-selection.mjs';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const output = process.env.BAYA_WEB_OUTPUT_DIR || 'dist';
const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit', windowsHide: true });

// Expo inlines the client flag. The worker itself must never spawn another worker.
process.env.EXPO_PUBLIC_BAYA_INFERENCE_WORKER = workerUrl ? '1' : '0';
run(
  createRequire(import.meta.url).resolve('expo/bin/cli'),
  'export', '--platform', 'web', '--max-workers', '2', '--output-dir', output,
);

// Expo already copied public/ for older selections. Worker models live outside it.
if (workerUrl) {
  await build({
    entryPoints: ['ml/shared/inference.worker.ts'],
    bundle: true,
    platform: 'browser',
    target: 'es2022',
    minify: true,
    define: { __DEV__: 'false', 'process.env.EXPO_PUBLIC_BAYA_INFERENCE_WORKER': '"0"' },
    outfile: path.join(output, workerUrl),
  });
  for (const file of Object.keys(activeModel.sha256)) {
    const dest = path.join(output, path.dirname(activeModel.model), file);
    mkdirSync(path.dirname(dest), { recursive: true });
    copyFileSync(path.join('model-bundles', activeModel.id, file), dest);
  }
}

run('scripts/generate-pwa-service-worker.mjs');
run('scripts/generate-pwa-service-worker.mjs', '--check');
