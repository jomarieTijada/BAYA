import fs from 'node:fs';
import { strokeCases } from './stroke-cases.mjs';

// See BAYA_V5_VALIDATION.md. Neither optional input is copied into the report.
export async function audit({ evaluate, active, directory, classes }) {
  const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  const paths = [...strokeCases()];
  if (process.env.BAYA_AUDIT_INPUTS) {
    for (const row of read(process.env.BAYA_AUDIT_INPUTS)) {
      if (!classes.includes(row.target)) throw Error('Invalid target ' + row.target);
      paths.push({ ...row, variant: 'original' });
      const strokes = row.strokes.map((line) =>
        line.map(({ x, y }) => ({ x: 0.13 + 0.74 * x, y: 0.13 + 0.74 * y }))
      );
      const body = strokes.reduce((a, b) => (a.length > b.length ? a : b));
      const { x, y } = body[Math.floor(body.length / 2)];
      paths.push({
        ...row,
        variant: 'crossing',
        strokes: [
          ...strokes,
          [
            { x: x - 0.1, y: y - 0.08 },
            { x: x + 0.1, y: y + 0.08 },
          ],
        ],
      });
      paths.push({
        ...row,
        variant: 'detached',
        strokes: [
          ...strokes,
          [
            { x: 0.03, y: 0.05 },
            { x: 0.12, y: 0.1 },
          ],
          [
            { x: 0.1, y: 0.03 },
            { x: 0.05, y: 0.12 },
          ],
        ],
      });
      const rotated = strokes
        .slice()
        .reverse()
        .map((line) =>
          line
            .slice()
            .reverse()
            .map(({ x, y }) => ({
              x: 0.53 + 0.996 * (x - 0.5) - 0.087 * (y - 0.5),
              y: 0.48 + 0.087 * (x - 0.5) + 0.996 * (y - 0.5),
            }))
        );
      paths.push({ ...row, variant: 'variation', strokes: rotated });
    }
  }
  if (process.env.BAYA_STRESS_INPUTS) {
    const { stressCases } = await import('./stress-cases.mjs');
    paths.push(...stressCases(read(process.env.BAYA_STRESS_INPUTS)));
  }
  if (process.env.BAYA_CURVE_INPUTS) {
    const { curveCases } = await import('./stress-cases.mjs');
    paths.push(...curveCases(read(process.env.BAYA_CURVE_INPUTS)));
  }
  if (process.env.BAYA_PHONE_STROKES) {
    for (const row of read(process.env.BAYA_PHONE_STROKES)) paths.push({ ...row, variant: 'phone' });
  }
  const rows = [];
  for (let i = 0; i < paths.length; i += 12)
    rows.push(
      ...(await evaluate(
        '(' +
          measure.toString() +
          ')(' +
          JSON.stringify(paths.slice(i, i + 12)) +
          ',' +
          JSON.stringify(directory) +
          ',' +
          !!process.env.BAYA_STRESS_INPUTS +
          ')'
      ))
    );
  const report = { profile: active.profile, bundle: active.cacheKey, rows };
  fs.writeFileSync(process.env.BAYA_VALIDATION_REPORT, JSON.stringify(report), { flag: 'wx' });
  console.log(
    active.profile,
    rows.length,
    rows
      .filter((r) => r.variant === 'phone')
      .map((r) => [r.sample, r.probability, r.accepted, r.shape?.reason])
  );
}

async function measure(paths, directory, stress) {
  const { api, readImage } = window;
  const rows = [];
  for (const {
    sample,
    target,
    variant,
    strokes,
    recorded,
    source,
    geometry = { width: 256, height: 256 },
  } of paths) {
    const t = performance.now();
    const [p] = await api.recognizeWriting(strokes, geometry, 3, { expectedCharacter: target });
    const ms = performance.now() - t;
    const accepted = api.canAwardWritingMastery({
      target,
      geometry,
      strokes,
      decision: api.assessRecognition([p], target),
    });
    const row = {
      sample,
      target,
      variant,
      recorded,
      source,
      ms,
      accepted,
      label: p.label,
      probability: p.probability,
      rejection: p.rejection,
      shape: p.shape,
    };
    // Research-only comparison for all templates including when the app stopped before shape.
    if (p.label === target) {
      if (variant !== 'phone' && !p.shape && stress) {
        rows.push(row);
        continue;
      }
      const { imageData, ink } = api.prepareBayaInputs(strokes, geometry);
      const { embedding } = await api.runHybridInference(imageData);
      const a = api.learnerFields(ink, true, true);
      if (target === 'e_i') row.vowelIssue = api.eiStructure(a.components);
      row.components = a.components.map((part) => part.length);
      if (variant === 'phone') {
        row.parts = a.components.map((part) => {
          const x = part.map((p) => p % 160),
            y = part.map((p) => Math.floor(p / 160));
          return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
        });
        row.ends = a.tips.ends.length;
        row.branches = a.tips.branches.length;
      }
      row.junctions = a.tips.junctions.length;
      row.referenceComponents = [];
      row.templates = [];
      for (const [i, ref] of api.reference_embeddings[target].entries()) {
        const image = await readImage('/' + directory + '/' + ref.image);
        const pixels = Uint8Array.from(
          { length: image.width * image.height },
          (_, k) => 255 - image.data[4 * k]
        );
        const b = api.learnerFields(pixels);
        row.referenceComponents.push([b.components.length, b.tips.junctions.length]);
        if (variant === 'phone' && p.shape?.referenceIndex === i) {
          // Thirds in learner coordinates, using the same 7px disk as alignment.
          const { dx, dy } = p.shape,
            size = image.width;
          const offset = dy * size + dx;
          const shifted = b.field.points.map((v) => v + offset);
          const ys = [...a.field.points, ...shifted].map((v) => Math.floor(v / size));
          const top = Math.min(...ys),
            height = Math.max(...ys) - top + 1;
          function bands(points) {
            const counts = [0, 0, 0];
            for (const point of points) counts[Math.floor(((Math.floor(point / size) - top) * 3) / height)]++;
            return counts;
          }
          row.residualPixels = {
            extra: bands(a.field.points.filter((v) => !b.field.near[v - offset])),
            missing: bands(shifted.filter((v) => !a.field.near[v])),
          };
        }
        row.templates.push(
          api.compareReference(a, embedding, pixels, ref.embedding, i, 'ocr_snn_ssim_structure')
        );
      }
    }
    rows.push(row);
  }
  return rows;
}
