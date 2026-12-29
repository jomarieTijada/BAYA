// Build-time only. Metro must resolve exactly one set of JSON imports.
import { setTimeout as delay } from 'node:timers/promises';
import { Buffer } from 'node:buffer';
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => readFileSync(path.join(root, file));
const json = (file) => JSON.parse(read(file));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const registry = json('model-bundles/registry.json');
const verify = process.argv.includes('--check');
const current = verify && json('ml/bayaActiveModel.json');
const snapshot = process.argv[2] === '--snapshot';
const [id, requested, requestedCapture] = verify
  ? [current.id, current.profile, current.capture]
  : process.argv.slice(snapshot ? 3 : 2);
const bundle = registry.models[id];
if (!bundle?.profiles?.length)
  throw Error('Select v4, v5-hybrid or v6-final. Classifier-only weights cannot grade handwriting.');
const profile = requested ?? bundle.profiles[0];
assert(bundle.profiles.includes(profile), 'Unsupported validation profile');
const { directory, model, outputs, classCount } = bundle;
const sha256 = json('model-bundles/' + bundle.integrity);
for (const [file, hash] of Object.entries(sha256))
  assert.equal(sha(read(directory + '/' + file)), hash, file);
const metadata = (name) => json(directory + '/' + name + '.json');
const labels = metadata('labels');
const check = metadata('tflite_conversion_check');
const policy = metadata('similarity_policy');
const bank = metadata('reference_embeddings');
const release = metadata('RELEASE_STATUS');
assert.equal(release.approved_for_production, bundle.approvedForProduction);
assert(check.verified && check.class_agreement === 1 && check.decision_agreement === 1);
assert.equal(labels.classes.length, classCount);
const known = labels.classes.filter(label => label !== 'no_class');
assert.equal(new Set(labels.classes).size, classCount);
assert.deepEqual(Object.keys(bank).sort(), [...known].sort());
// Frozen read-only quiz schema. Rollback must work even if another bundle is absent.
const history = json('ml/bayaQuizHistory.json');
assert.deepEqual(known, id === 'v6-final' ? history.v6 : history.legacy);
const images = new Set();
for (const [label, refs] of Object.entries(bank)) {
  assert(refs.length);
  if (id === 'v6-final') assert.equal(refs.length, 4);
  for (const ref of refs) {
    assert(ref.image.startsWith('reference_templates/' + label + '/') && sha256[ref.image]);
    assert(!images.has(ref.image));
    images.add(ref.image);
    assert(ref.embedding.every(Number.isFinite) && ref.embedding.length === 64 && Math.abs(Math.hypot(...ref.embedding) - 1) < 0.001);
  }
}
for (const [i, head] of outputs.entries()) {
  assert.equal(check.tensor_indices[head.head], head.tensorIndex);
  if (id === 'v4') continue;
  assert.equal(check.output_positions[head.head], i);
  assert.equal(check.tensor_names[head.head], 'serving_default_' + head.name + '_output');
  assert.deepEqual(labels.output_shapes[i], head.shape);
}
assert.deepEqual([...images].sort(), Object.keys(sha256).filter(file => file.startsWith('reference_templates/')).sort());
if (id === 'v6-final') {
  assert.equal(labels.no_class_index, 59);
  assert.equal(labels.classes[59], 'no_class');
  assert.equal(images.size, 236);
  assert.equal(labels.embedding_dimension, 64);
  assert.deepEqual(labels.label_aliases, {r:'d', ra:'da_ra', re_ri:'de_di', ro_ru:'do_du'});
  for (const [key,value] of Object.entries(history.v6Policy)) assert.deepEqual(policy.selected_policy[key], value);
  assert.equal(policy.proposed_method, 'ocr_validity_snn_ssim_spatial');
  assert.equal(bundle.profiles[0], policy.proposed_method);
  assert.equal(policy.minimum_raw_ocr_probability, 0.8);
  assert.deepEqual(policy.selected_policy, policy.validation_metrics[policy.proposed_method]);
  assert.equal(policy.selected_policy.validity_threshold, 0.85);
  assert.equal(policy.selected_policy.threshold, 0.76);
  assert.deepEqual(check, release.conversion);
  assert.deepEqual(outputs.map(o => o.head), labels.pytorch_output_order);
}
if (id === 'v5-hybrid') {
  assert.equal(labels.no_class_index, 63);
  assert.equal(labels.no_class_label, 'no_class');
  assert.equal(labels.classes[63], 'no_class');
  assert.equal(policy.validation_metrics.ocr_snn_ssim.threshold, 0.74);
  assert.equal(policy.selected_policy.threshold, 0.72);
  assert.deepEqual(policy.selected_policy, policy.validation_metrics.ocr_snn_ssim_spatial);
}
const base = directory.slice('public/'.length);
const topology = profile === 'ocr_validity_snn_ssim_spatial_topology' ? json('ml/v6TopologyLimits.json') : undefined;
const capture = id === 'v6-final' ? (requestedCapture ?? 'collector-train-medians-v1') : undefined;
assert(requestedCapture === undefined || (id === 'v6-final' &&
  (capture === 'collector-train-medians-v1' || (topology && capture === 'relative-pen-v2'))),
  'Unsupported capture for selected profile');
const key = sha(JSON.stringify({ sha256, profile, capture, topology })).slice(0, 16);
const active = {
  ...registry.runtime,
  id,
  profile,
  capture,
  cacheKey: id + '-' + key,
  model: base + '/' + model,
  modelUrl: '/' + base + '/' + model,
  modelName: id === 'v6-final' ? 'BAYA V6 ResNet18 Validity Siamese' : id === 'v4' ? 'BAYA V4 ResNet18 Siamese' : 'BAYA V5 ResNet18 Siamese + No Class',
  modelVersion: bundle.modelVersion,
  labelsUrl: '/' + base + '/labels.json',
  contractUrl: '/' + base + '/preprocessing.json',
  logicalInputs: bundle.logicalInputs,
  outputs,
  classCount,
  sha256,
  modelIntegrity: 'sha256-' + Buffer.from(sha256[model], 'hex').toString('base64'),
};
const imports = ['labels', 'preprocessing', 'similarity_policy', 'reference_embeddings']
  .map((name) => 'export { default as ' + name + " } from '../" + directory + '/' + name + ".json';")
  .join('\n');
const files = {
  'ml/bayaBundle.ts': '// Generated by scripts/select-model.mjs\n' + imports + '\n',
  'ml/bayaActiveModel.json': JSON.stringify(active, null, 2) + '\n',
};
// Replay a verified selection without changing a running development build.
if (snapshot) {
  console.log(JSON.stringify(files));
} else {
  const changed = [];
  try {
    for (const [file, contents] of Object.entries(files)) {
      const previous = existsSync(path.join(root, file)) ? read(file).toString() : undefined;
      if (previous?.replaceAll('\r', '') === contents) continue;
      assert(!verify, 'Stale generated selection: ' + file);
      await replaceFile(file, contents);
      changed.push({ file, previous });
    }
  } catch (error) {
    for (const { file, previous } of changed.reverse()) {
      if (previous !== undefined) await replaceFile(file, previous);
      else unlinkSync(path.join(root, file));
    }
    throw error;
  }
  console.log(active.cacheKey, profile);
}

// Editors and virus scanners can briefly lock generated files on Windows.
// Stage complete bytes before replacing a selection, never truncate in place.
async function replaceFile(file, contents) {
  const target = path.join(root, file);
  const staged = target + '.' + process.pid + '.tmp';
  writeFileSync(staged, contents, {flag:'wx'});
  try {
    for (let i = 0; ; i++) {
      try { renameSync(staged, target); return; }
      catch (error) {
        if (i >= 5 || !['EBUSY','EPERM','EACCES','UNKNOWN'].includes(error.code)) throw error;
        await delay(100 * (i+1));
      }
    }
  } finally {
    if (existsSync(staged)) unlinkSync(staged);
  }
}
