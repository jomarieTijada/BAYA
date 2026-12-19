import { strokeCases } from './handwriting/stroke-cases.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Uses the same local browser and failure checks as the historical replay.
export async function verifyV5({ evaluate, active, cases, fixtures, directory, classes }) {
  const oracle = JSON.parse(
    fs.readFileSync(process.env.BAYA_V5_ORACLE || fixtures + '/v5-notebook-results.json')
  );
  const names = fs
    .readdirSync(fixtures)
    .filter((n) => n.endsWith('.png'))
    .map((n) => n.slice(0, -4));
  const targets = Object.fromEntries(cases.map((c) => [c.name, c.target]));
  ['a', 'a', 'a', 'o_u', 'ka'].forEach((label, i) => {
    targets['mobile-variation-' + (i + 1)] = label;
  });
  const input = { generalized: active.profile === 'ocr_snn_ssim_generalized', allForms: process.env.BAYA_VERIFY_ALL_FORMS === '1', names, directory, labels: classes.slice(0, -1), targets };
  const result = await evaluate('(' + browserCases.toString() + ')(' + JSON.stringify(input) + ')');
  result.strokesReplay = await verifyStrokes(evaluate);
  const summary = {
    profile: active.profile,
    backend: result.backend,
    known: result.known.filter((r) => r.correct).length,
    knownAccepted: result.known.filter((r) => r.accepted).length,
    modelMsMedian: result.known.map((r) => r.ms).sort((a, b) => a - b)[31],
  };
  const errors = [];
  let logitError = 0,
    embeddingError = 0,
    metricError = 0;
  for (const row of result.samples) {
    if (oracle) {
      const expected = oracle[row.name],
        comparison = row.numeric ?? row.shape,
        decision = expected[input.generalized ? 'ocr_snn_ssim_spatial' : ['ocr_snn_ssim_structure','ocr_snn_ssim_local'].includes(active.profile) ? 'ocr_snn_ssim' : active.profile];
      if (
        expected.inkHash !== row.inkHash ||
        expected.label !== row.label ||
        decision.passed !== (comparison?.profilePassed ?? !!comparison?.passed)
      )
        errors.push(row.name);
      logitError = Math.max(logitError, ...row.logits.map((n, i) => Math.abs(n - expected.logits[i])));
      embeddingError = Math.max(
        embeddingError,
        Math.hypot(...row.embedding.map((n, i) => n - expected.embedding[i]))
      );
      const m = decision.metrics;
      if (m && comparison) {
        for (const [key, source] of Object.entries({
          snn: 'snn_similarity',
          foregroundSSIM: 'foreground_ssim',
          fusion: 'fusion_similarity',
          referenceIndex: 'reference_index',
          dx: 'dx',
          dy: 'dy',
          extra_fraction: 'extra_fraction',
          missing_fraction: 'missing_fraction',
          extra_span: 'extra_span',
          missing_span: 'missing_span',
        }))
          metricError = Math.max(metricError, Math.abs(comparison[key] - m[source]));
      }
    }
    delete row.logits;
    delete row.embedding;
  }
  if (oracle)
    Object.assign(summary, { compared: names.length, logitError, embeddingError, metricError, errors });
  console.log(JSON.stringify(summary), result.controls);
  if (process.env.BAYA_V5_REPORT)
    fs.writeFileSync(process.env.BAYA_V5_REPORT, JSON.stringify({ summary, ...result }, null, 2) + '\n', {
      flag: 'wx',
    });
  assert.equal(result.known.length, 63);
  assert.equal(summary.known, 63);
  if (input.generalized || ['ocr_snn_ssim_structure','ocr_snn_ssim_local'].includes(active.profile)) {
    assert.equal(summary.knownAccepted, 63);
    assert.equal(result.strokesReplay.filter(r=>r.variant==='original' && r.accepted).length,12);
    const remaining = result.strokesReplay.filter(r => r.variant !== 'original' && r.accepted);
    assert(remaining.length <= 1 && remaining.every(r => r.variant === 'missing bar'));
    assert(result.controls.every(c=>!c.passed));
  }
  assert.deepEqual(errors, []);
  assert(logitError < 0.0002 && embeddingError < 0.0002 && metricError < 0.0002, 'Notebook parity failed');
}

async function browserCases({ names, directory, labels, targets, allForms, generalized }) {
  const { api, prepare, readImage } = window;
  const known = [],
    samples = [],
    controls = [];
  const { backend, model } = await api.getBayaModel();
  for (const name of names) {
    const p = await prepare('/fixture/' + name + '.png');
    const { logits, embedding } = await api.runHybridInference(p.imageData);
    const predictions = await api.recognizePrepared(p);
    // Compare with the untouched notebook even when the application stopped at OCR.
    const { label, probability, shape: graded } = predictions[0];
    const shape = graded ?? (label === 'no_class' ? undefined : await api.validateShape(p.ink, embedding, label));
    const
      target = targets[name];
    if (!target) throw Error('Missing target for ' + name);
    const inkHash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', p.ink)), (v) =>
      v.toString(16).padStart(2, '0')
    ).join('');
    if (label === 'no_class' && (shape || api.assessRecognition(predictions).status !== 'rejected'))
      throw Error('No Class bypass');
    if (label !== target) {
      const [wrong] = await api.recognizePrepared(p, 3, { expectedCharacter: target });
      if (wrong.shape || !wrong.rejection || wrong.label !== label) throw Error('Mismatch bypass');
    }
    // The exported oracle knows B's numeric policy. F additionally requires
    // one coherent structural match and can select a different reference.
    let numeric;
    if (generalized && shape) {
      const fields = api.learnerFields(p.ink, false);
      const scores = [];
      for (const [i, ref] of api.reference_embeddings[label].entries()) {
        const bitmap = await readImage('/' + directory + '/' + ref.image);
        const pixels = Uint8Array.from({length: bitmap.width * bitmap.height}, (_, k) => 255 - bitmap.data[k*4]);
        scores.push(api.compareReference(fields, embedding, pixels, ref.embedding, i, 'ocr_snn_ssim_spatial'));
      }
      scores.sort((a,b) => b.fusion - a.fusion);
      numeric = scores.find(r => r.passed) ?? scores[0];
      if (shape.passed && !numeric.passed) throw Error('Structural assessment bypassed spatial checks');
    }
    samples.push({
      numeric,
      name,
      target,
      label,
      probability,
      inkHash,
      shape,
      accepted: target === label && !!graded?.passed,
      logits: [...logits],
      embedding: [...embedding],
    });
  }
  for (const label of labels) {
    const p = await prepare('/' + directory + '/reference_templates/' + label + '/00.png');
    const t = performance.now(),
      [top] = await api.recognizePrepared(p, 3, { expectedCharacter: label });
    known.push({
      label,
      correct: label === top.label,
      accepted: label === top.label && !!top.shape?.passed,
      ms: performance.now() - t,
    });
  }
  const additionalForms = [];
  if (allForms) {
    for (const label of labels) {
      for (const ref of api.reference_embeddings[label].slice(1)) {
        const p = await prepare('/' + directory + '/' + ref.image);
        const [top] = await api.recognizePrepared(p, 1, { expectedCharacter:label });
        additionalForms.push({ label, reference:ref.image, predicted:top.label,
          accepted:!!top.shape?.passed, reason:top.rejection ?? top.shape?.reason,
          local:top.shape?.localConsensus });
      }
    }
  }
  for (const path of [
    [
      [0.15, 0.15],
      [0.85, 0.82],
    ],
    [
      [0.2, 0.2],
      [0.8, 0.8],
    ],
    [
      [0.2, 0.2],
      [0.3, 0.8],
      [0.5, 0.2],
      [0.7, 0.8],
      [0.8, 0.2],
    ],
  ]) {
    const strokes = [path.map(([x, y]) => ({ x, y }))];
    if (controls.length === 1)
      strokes.push([
        { x: 0.2, y: 0.8 },
        { x: 0.8, y: 0.2 },
      ]);
    const [p] = await api.recognizeWriting(strokes, { width: 200, height: 200 });
    controls.push({ label: p.label, passed: !!p.shape?.passed });
  }
  const invalid = samples.find((r) => r.label === 'no_class');
  if (!invalid) throw Error('Missing no_class case');
  const ba = await readImage('/fixture/historical-ba.png'),
    ta = await readImage('/' + directory + '/reference_templates/ta/00.png');
  const word = await api.recognizeImages([ba, await readImage('/fixture/' + invalid.name + '.png'), ta]);
  if (
    word.segments[1].reason !== 'no-class' ||
    word.tokens.length ||
    word.candidates.length ||
    word.unicode ||
    api.evaluateWord(word, [['ba', 'ta']]).status !== 'uncertain'
  )
    throw Error('Dropped invalid token');
  return {
    backend,
    known,
    additionalForms,
    samples,
    controls,
    outputs: model.getOutputDetails(),
    gap: word.segments.map((s) => s.validatedToken),
  };
}

export async function verifyStrokes(evaluate) {
  return evaluate('(' + replayStrokes.toString() + ')(' + JSON.stringify([...strokeCases()]) + ')');
}

async function replayStrokes(paths) {
  const { api } = window;
  const strokesReplay = [];
  for (const { sample, target, strokes, variant } of paths) {
    const geometry = { width: 256, height: 256 };
    const predictions = await api.recognizeWriting(strokes, geometry, 3, { expectedCharacter: target });
    const decision = api.assessRecognition(predictions);
    const accepted = api.canAwardWritingMastery({ strokes, geometry, target, decision });
    const [top] = predictions;
    strokesReplay.push({
      sample,
      target,
      variant,
      label: top.label,
      accepted,
      probability: top.probability,
      shape: top.shape,
    });
  }
  return strokesReplay;
}
