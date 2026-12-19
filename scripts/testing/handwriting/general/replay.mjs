// Research only. Keep the de-identified mask cache outside the repository.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export async function replay({ evaluate, active, directory, classes }) {
  const root = process.env.BAYA_GENERAL_AUDIT;
  const file = path.join(root, 'cases.jsonl');
  const raw = fs.readFileSync(file, 'utf8');
  const cases = raw
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  const output = path.join(root, active.profile + '.jsonl');
  const header = JSON.stringify({
    bundle: active.cacheKey,
    hash: createHash('sha256').update(raw).digest('hex'),
    n: cases.length,
  });
  if (!fs.existsSync(output)) fs.writeFileSync(output, header + '\n', { flag: 'wx' });
  const [saved, ...rows] = fs.readFileSync(output, 'utf8').trim().split('\n');
  if (header !== saved) throw Error('Incompatible cached run');
  const descriptor = fs.openSync(output, 'a');
  try {
    for (let i = rows.length; i < cases.length; i += 10) {
      const input = cases.slice(i, i + 10);
      const results = await evaluate(
        '(' +
          measure.toString() +
          ')(' +
          JSON.stringify(input) +
          ',' +
          JSON.stringify(directory) +
          ',' +
          JSON.stringify(classes) +
          ')'
      );
      fs.writeFileSync(descriptor, results.map((r) => JSON.stringify(r) + '\n').join(''));
      if (i % 100 === 0) console.log(active.profile, i + results.length, cases.length);
    }
  } finally {
    fs.closeSync(descriptor);
  }
}

async function measure(rows, directory, classes) {
  const { api } = window;
  const refs = (window.studyReferences ??= new Map());
  const out = [];
  const legacy = !classes.includes('no_class');
  for (const { source, variant, target, split, lines } of rows) {
    const strokes = lines.map((l) => l.map(([x, y]) => ({ x, y })));
    const geometry = { width: 512, height: 512 };
    const start = performance.now();
    let prepared;
    if (['thin', 'bold'].includes(variant)) {
      const image = api.captureWritingRgba(strokes, geometry);
      const result = image.slice();
      const combine = variant === 'thin' ? Math.max : Math.min;
      for (let i = 4 * 513; i < image.length - 4 * 513; i += 4) {
        const gray = combine(image[i], image[i - 4], image[i + 4], image[i - 2048], image[i + 2048]);
        result[i] = result[i + 1] = result[i + 2] = gray;
      }
      prepared = api.preprocessBayaImageWithTransform({ data: result, ...geometry });
    } else prepared = api.prepareBayaInputs(strokes, geometry);
    const { probabilities, embedding } = await api.runHybridInference(prepared.imageData);
    const prob = Math.max(...probabilities),
      ix = probabilities.indexOf(prob),
      label = classes[ix];
    const p = { label, probability: prob, classIndex: ix };
    // Free recognition first, then the shared target and award barriers. This
    // also lets us test wrong prompts without a second forward pass.
    if (label !== 'no_class' && prob >= 0.8)
      p.shape = await api.validateShape(prepared.ink, embedding, label);
    const accepts = (t) =>
      api.canAwardWritingMastery({ target: t, geometry, strokes, decision: api.assessRecognition([p], t) });
    const accepted = target !== 'no_class' && accepts(target);
    const free = label !== 'no_class' && accepts(label);
    const row = {
      source,
      split,
      variant,
      target,
      label,
      prob,
      accepted,
      free,
      ms: performance.now() - start,
    };
    if (p.shape) {
      row.shape = p.shape;
      const a = api.learnerFields(prepared.ink, true, !legacy);
      if (label === 'e_i') row.rawEI = api.eiStructure(a.components);
      if (!legacy) {
        const templates = api.reference_embeddings[label];
        row.refs = [];
        for (const [i, ref] of templates.entries()) {
          if (!refs.has(ref.image)) {
            const bitmap = await window.readImage('/' + directory + '/' + ref.image);
            refs.set(
              ref.image,
              Uint8Array.from({ length: 160 * 160 }, (_, k) => 255 - bitmap.data[4 * k])
            );
          }
          row.refs.push(
            api.compareReference(a, embedding, refs.get(ref.image), ref.embedding, i, 'ocr_snn_ssim_local')
          );
        }
      }
    }
    if (!legacy) {
      const mask = new Uint8Array(3200);
      prepared.ink.forEach((v, i) => {
        if (v > api.similarity_policy.spatial.ink_threshold_uint8) mask[i >> 3] |= 1 << (i & 7);
      });
      row.mask = btoa(String.fromCharCode(...mask));
    }
    out.push(row);
  }
  return out;
}
