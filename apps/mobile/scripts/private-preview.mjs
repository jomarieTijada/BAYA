// A private preview never shares the deployable dist directory.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { activeModel } from './release-selection.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
assert(!process.env.NETLIFY && !process.env.CI, 'Private previews are local only');
const candidate = process.argv[2] ?? 'v7a-standard';
assert(['v7a-standard', 'v8'].includes(candidate));
assert.equal(activeModel.id, candidate);
process.env.BAYA_WEB_OUTPUT_DIR = candidate === 'v8' ? '.v8-preview' : '.v7a-preview';
const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit', windowsHide: true });
run('scripts/select-model.mjs', '--check');
run('scripts/copy-litert-wasm.mjs');
run('scripts/patch-expo-sqlite-web.mjs');
run('scripts/export-web.mjs');
