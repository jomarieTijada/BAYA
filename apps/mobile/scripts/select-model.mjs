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
  throw Error('Select v4, v5-hybrid, v6-final, v7a-standard or v8. Classifier-only weights cannot grade handwriting.');
const profile = requested ?? bundle.profiles[0];
assert(bundle.profiles.includes(profile), 'Unsupported validation profile');
const { directory, model, outputs, classCount } = bundle;
const sha256 = json('model-bundles/' + bundle.integrity);
for (const [file, hash] of Object.entries(sha256))
  assert.equal(sha(read(directory + '/' + file)), hash, file);
const metadata = (name) => json(directory + '/' + name + '.json');
const labels = metadata('labels');
const v7 = id === 'v7a-standard';
const v8 = id === 'v8';
const evidence = v8 ? name => json('../../ml/research/v8/' + (name === 'RELEASE_STATUS' ? '' : 'reports/') + name + '.json') : v7 ? name => json('../../ml/research/v7a-standard/manifests/' + name + '.json') : metadata;
const check = evidence('tflite_conversion_check');
const policy = metadata('similarity_policy');
const bank = metadata('reference_embeddings');
const release = evidence('RELEASE_STATUS');
if (v8) {
  const exported = name => read('../../ml/research/v8/' + name);
  const manifest = exported('SHA256SUMS');
  assert.equal(sha(manifest), bundle.exportDigest);
  const original = Object.fromEntries(manifest.toString().trim().split(/\r?\n/).map(line => {
    const [hash, name] = line.split('  ');
    return [name, hash];
  }));
  for (const file of ['identity.json','RELEASE_STATUS.json','reports/tflite_conversion_check.json',
      'model/SHA256SUMS','model/frozen_candidate.json','model/reference_runtime.py']) {
    assert.equal(sha(exported(file)), original[file], file);
  }
  assert.equal(model,'modelV8.tflite');
  assert.equal(Object.keys(sha256).length,247);
  for (const [file,digest] of Object.entries(sha256))
    assert.equal(digest,original['model/' + (file === model ? 'model.tflite' : file)],file);
  const frozen = JSON.parse(exported('model/frozen_candidate.json'));
  const identity = JSON.parse(exported('identity.json'));
  const contract = metadata('model_contract');
  const config = metadata('structural_feature_config');
  assert.equal(contract.run,'BAYA_V8_Full_01');
  assert.equal(identity.build,release.build);
  assert.equal(identity.recipe,'BAYA_V8_fixed_02');
  assert.equal(contract.run,release.run);
  assert.equal(frozen.run,release.run);
  assert.equal(frozen.model_hash,original['model/best_model.pt']);
  assert.equal(frozen.bank_hash,sha256['reference_embeddings.json']);
  assert.equal(config.implementation_sha256,original['model/reference_runtime.py']);
  assert.equal(check.runtime_sync.source_sha256,config.implementation_sha256);
  assert(!release.approved && !release.deployed && !release.smoke && !bundle.approvedForProduction);
  assert(check.passed && check.complete_118 && check.tflite_checked && release.tflite_verified);
  assert.equal(check.model_bytes,read(directory+'/'+model).length);
  assert.equal(contract.layout,'NCHW');
  assert.deepEqual([{...contract.input,index:contract.conversion.input_index}],bundle.logicalInputs);
  assert.deepEqual(contract.outputs,outputs.map(({name,dtype,shape})=>({name,dtype,shape})));
  assert.deepEqual(outputs.map(o=>o.head),['class_logits','embedding','validity_logit']);
  assert.deepEqual(contract.classes, labels.classes);
  assert.equal(labels.classes[59],'no_class');
  assert.deepEqual(labels.excluded,{r:'d',ra:'da_ra',re_ri:'de_di',ro_ru:'do_du'});
  assert.deepEqual(labels.display.slice(5,9),['D/R','DA/RA','DE/DI/RE/RI','DO/DU/RO/RU']);
  assert.deepEqual(frozen.rule,policy);
  assert.deepEqual(frozen.temperature,metadata('confidence_calibration'));
  assert.deepEqual(policy,json('ml/bayaQuizHistory.json').v8Policy);
  assert.equal(policy.stage, 'F');
  assert(profile === policy.stage || profile === 'F-review-1');
  assert.deepEqual(json('ml/bayaQuizHistory.json').v8Review1, {raw: .99, validity: .95, fusion: .71});
  const [geometry,curves,modifiers] = ['structural_profiles','curvature_profiles','modifier_profiles'].map(metadata);
  for (const family of [geometry,curves,modifiers]) assert.deepEqual(Object.keys(family),labels.classes.slice(0,59));
  for (const label of labels.classes.slice(0,59)) {
    const mark = modifiers[label];
    assert.equal(mark.expected,labels.families[label][1]);
    assert.deepEqual(Object.keys(geometry[label]),Object.keys(config.geometry_floors));
    assert.equal(Object.keys(curves[label]).length,23);
    for (const stats of [geometry[label],curves[label],mark.ranges ?? {}])
      for (const {median,scale} of Object.values(stats)) assert(Number.isFinite(median) && scale>0 && Number.isFinite(scale));
    for (const ref of bank[label]) assert.equal(ref.sha256,sha256[ref.image]);
  }
} else if (v7) {
  const original = evidence('SHA256SUMS');
  const frozen = evidence('frozen_candidate');
  const contract = metadata('model_contract');
  assert.equal(sha(read('../../ml/research/v7a-standard/manifests/SHA256SUMS.json')),bundle.exportDigest);
  for (const file of ['RELEASE_STATUS','frozen_candidate','tflite_conversion_check']) {
    assert.equal(sha(read('../../ml/research/v7a-standard/manifests/'+file+'.json')), original['model/'+file+'.json']);
  }
  assert.equal(contract.run,'20261229T075554_722767Z');
  assert.equal(release.id,'V7A-'+contract.run);
  assert(!release.approved && !release.deployment_allowed && !release.smoke && !bundle.approvedForProduction);
  assert.equal(read(directory+'/'+model).length,44951388);
  assert.equal(sha256[model],'8182516de1e6ff5d8f3b27ccf2abd009d25e6dbbeee2e71cadeb2f7a6d8ddffe');
  assert.equal(Object.keys(sha256).length,246);
  for (const [file,digest] of Object.entries(sha256)) {
    const key = file === model ? 'model.tflite' : file;
    assert.equal(original['model/'+key],digest,key);
    assert.equal(frozen.assets[key],digest,key);
  }
  assert(check.verified && check.n === 112 && !check.top1_disagreements && !check.decision_disagreements);
  assert.deepEqual(contract.classes,labels.classes);
  assert.deepEqual([contract.input],bundle.logicalInputs);
  assert.deepEqual(contract.outputs,outputs.map(({name,dtype,shape,tensorIndex})=>({name,dtype,shape,index:tensorIndex})));
  assert.equal(policy.reference_count,4);
  assert.equal(policy.method,profile);
  assert.equal(labels.classes[59],'no_class');
  const { raw_ocr_floor, selected: { weights, threshold, validity } } = policy;
  assert.deepEqual({raw_ocr_floor,weights,threshold,validity},json('ml/bayaQuizHistory.json').v7aPolicy);
  const {floors}=metadata('structural_feature_config');
  const families=['structural_profiles','curvature_profiles'].map(metadata);
  for(const family of families) assert.deepEqual(Object.keys(family),labels.classes.slice(0,59));
  for (const label of labels.classes.slice(0,59)) {
    const keys=[];
    for (const family of families) {
      const {features,groups}=family[label];
      assert(groups>0);
      for(const [key,stat] of Object.entries(features)) {
        keys.push(key);
        const expected=Math.max(1.4826*stat.mad,floors[key]*(1+1/Math.sqrt(groups)));
        assert(Number.isFinite(stat.median) && Math.abs(stat.scale-expected)<1e-12, label+' '+key);
      }
    }
    assert.deepEqual(keys.sort(),Object.keys(floors).sort());
  }
  assert.equal(labels.display.length,60);
  assert(metadata('confidence_calibration').temperature>0);
} else {
assert.equal(release.approved_for_production, bundle.approvedForProduction);
assert(check.verified && check.class_agreement === 1 && check.decision_agreement === 1);
}
assert.equal(labels.classes.length, classCount);
const known = labels.classes.filter(label => label !== 'no_class');
assert.equal(new Set(labels.classes).size, classCount);
assert.deepEqual(Object.keys(bank).sort(), [...known].sort());
// Frozen read-only quiz schema. Rollback must work even if another bundle is absent.
const history = json('ml/bayaQuizHistory.json');
assert.deepEqual(known, v7 || v8 || id === 'v6-final' ? history.v6 : history.legacy);
const images = new Set();
for (const [label, refs] of Object.entries(bank)) {
  assert(refs.length);
  if (v7 || v8 || id === 'v6-final') assert.equal(refs.length, 4);
  for (const ref of refs) {
    assert(ref.image.startsWith('reference_templates/' + label + '/') && sha256[ref.image]);
    assert(!images.has(ref.image));
    images.add(ref.image);
    assert(ref.embedding.every(Number.isFinite) && ref.embedding.length === 64 && Math.abs(Math.hypot(...ref.embedding) - 1) < 0.001);
  }
}
for (const [i, head] of outputs.entries()) {
  if (v8) {
    assert.equal(metadata('model_contract').conversion.output_indices[head.name],head.tensorIndex);
    continue;
  }
  assert.equal(check.tensor_indices[head.head], head.tensorIndex);
  if (v7 || id === 'v4') continue;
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
const base = v7 || v8 ? 'assets/models/baybayin/' + id : directory.slice('public/'.length);
const topology = profile === 'ocr_validity_snn_ssim_spatial_topology' ? json('ml/v6TopologyLimits.json') : undefined;
const capture = id === 'v6-final' ? (requestedCapture ?? 'collector-train-medians-v1') : undefined;
assert(requestedCapture === undefined || (id === 'v6-final' &&
  (capture === 'collector-train-medians-v1' || (topology && capture === 'relative-pen-v2'))),
  'Unsupported capture for selected profile');
const review = v8 && profile === 'F-review-1' ? { ...history.v8Review1, graph: 'exact-5-v1' } : undefined;
const key = sha(JSON.stringify({ sha256, profile, capture, topology, review })).slice(0, 16);
const active = {
  ...registry.runtime,
  id,
  profile,
  capture,
  cacheKey: id + '-' + key,
  model: base + '/' + model,
  modelUrl: '/' + base + '/' + model,
  modelName: v8 ? 'BAYA V8' : v7 ? 'BAYA V7A Standard' : id === 'v6-final' ? 'BAYA V6 ResNet18 Validity Siamese' : id === 'v4' ? 'BAYA V4 ResNet18 Siamese' : 'BAYA V5 ResNet18 Siamese + No Class',
  modelVersion: bundle.modelVersion,
  labelsUrl: '/' + base + '/labels.json',
  contractUrl: '/' + base + '/preprocessing.json',
  logicalInputs: bundle.logicalInputs,
  outputs,
  classCount,
  sha256,
  modelIntegrity: 'sha256-' + Buffer.from(sha256[model], 'hex').toString('base64'),
};
const imports = v8 ? read('scripts/v8-bundle.template').toString().trim().replaceAll('\r','') : v7 ? read('scripts/v7a-bundle.template').toString().trim().replaceAll('\r','') : ['labels', 'preprocessing', 'similarity_policy', 'reference_embeddings']
  .map((name) => 'export { default as ' + name + " } from '../" + directory + '/' + name + ".json';")
  .join('\n') + '\nexport const standard = undefined as import("./v7a/settings").StandardConfig | undefined;';
const files = {
  'ml/bayaBundle.ts': '// Generated by scripts/select-model.mjs\n' + imports + '\n' + (v8 ? '' : 'export const v8 = undefined as import("./v8/settings").V8Config | undefined;\n'),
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
