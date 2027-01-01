import { models } from '../../model-bundles/registry.json';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { BAYA_MODEL_CONFIG } from '../bayaModelConfig';
import { BAYA_CLASS_LABELS, BAYA_BASE_LABELS, BAYA_MODIFIER_LABELS } from '../bayaClassLabels';

it('exports the verified working selection without a Netlify model override', () => {
  const config = fs.readFileSync(path.resolve(__dirname, '../../../../netlify.toml'), 'utf8');
  const commands = config.split(/\r?\n/).filter(line => /^\s*command\s*=/.test(line));
  expect(commands).toHaveLength(1);
  expect(commands[0].trim()).toBe('command = "npm run export:web --workspace=apps/mobile"');
  const { scripts } = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../package.json'), 'utf8'));
  expect(scripts['preexport:web']).toContain('select-model.mjs --check');
});

it('preserves the supplied model and metadata bytes', () => {
  for (const [file, hash] of Object.entries(BAYA_MODEL_CONFIG.sha256)) {
    const bytes = fs.readFileSync(
      ['v7a-standard','v8'].includes(BAYA_MODEL_CONFIG.id) ? path.resolve(__dirname,'../../model-bundles',BAYA_MODEL_CONFIG.id,file) : path.resolve(__dirname, '../../public', path.dirname(BAYA_MODEL_CONFIG.model), file)
    );
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(hash);
  }
});
it('preserves complete ordered label maps and the selected output contract', () => {
  const v6 = BAYA_MODEL_CONFIG.outputs.some(o=>o.head==='validity_logit');
  expect(BAYA_CLASS_LABELS).toHaveLength(v6 ? 59 : 63);
  expect(new Set(BAYA_CLASS_LABELS).size).toBe(BAYA_CLASS_LABELS.length);
  expect(BAYA_BASE_LABELS).toHaveLength(v6 ? 17 : 18);
  expect(BAYA_MODIFIER_LABELS).toEqual(['none', 'above', 'below', 'virama', 'not_applicable']);
  expect(BAYA_MODEL_CONFIG.logicalInputs[0].shape).toEqual([1, 3, 160, 160]);
  expect(BAYA_MODEL_CONFIG.outputs.map((o) => o.shape)).toEqual([
    [1, BAYA_MODEL_CONFIG.classCount],
    [1, 64],
    ...(v6 ? [[1, 1]] : []),
  ]);
});

it('keeps each registered bundle intact and the baseline out of grading', () => {
  const root = path.resolve(__dirname, '../../model-bundles');
  for (const id of ['v4', 'v5-hybrid', 'v5-resnet18-only', 'v6-final'] as const) {
    const bundle = models[id];
    const dir = path.resolve(root, '..', bundle.directory);
    const hashes = JSON.parse(fs.readFileSync(path.join(root, bundle.integrity), 'utf8'));
    for (const [file, hash] of Object.entries(hashes)) {
      expect(
        createHash('sha256')
          .update(fs.readFileSync(path.join(dir, file)))
          .digest('hex')
      ).toBe(hash);
    }
    const labels = JSON.parse(fs.readFileSync(path.join(dir, 'labels.json'), 'utf8'));
    const legacy = JSON.parse(fs.readFileSync(path.resolve(root,'..',models.v4.directory,'labels.json'),'utf8')).classes;
    const known = id === 'v6-final' ? legacy.filter((k:string) => !(k in labels.label_aliases)) : legacy;
    expect(labels.classes.slice(0, known.length)).toEqual(known);
    if (id === BAYA_MODEL_CONFIG.id) expect(known).toEqual(BAYA_CLASS_LABELS);
    expect(labels.classes.length).toBe(bundle.classCount);
    if (id !== 'v4') expect(labels.classes[known.length]).toBe('no_class');
  }
  expect(models['v5-resnet18-only'].profiles).toEqual([]);
});
