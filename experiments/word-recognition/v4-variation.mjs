// Browser-only diagnostic for the two recorded paths. The fitted transform and
// ground-truth source identity are never passed to the recognition service.
export async function auditNa() {
  const { rows, api, guided, picture, filterPoints } = window;
  const row = rows[0].find((x) => x.image === 'word-00040.png');
  const original = guided[row.units[0].sha256],
    image = await picture(0, row.image),
    geometry = { width: image.width, height: image.height };
  const strokes = filterPoints(row.strokes),
    im = api.rasterWord({ strokes, geometry }),
    g = api.assignStrokes(im, api.segment(im, 'refined'), strokes).groups[0];
  const match = original.strokes.map((s) => g.strokeIds.find((i) => row.strokes[i].length === s.length));
  if (match.some((i) => i === undefined) || new Set(match).size !== g.strokeIds.length)
    throw Error('NA source mismatch');
  const local = match.map((i) =>
    row.strokes[i].map((p) => ({ x: p.x * image.width, y: p.y * image.height }))
  );
  function mean(samples) {
    const a = samples.flat();
    return { x: a.reduce((v, p) => v + p.x, 0) / a.length, y: a.reduce((v, p) => v + p.y, 0) / a.length };
  }
  function centered(lines) {
    const c = mean(lines);
    return lines.flat().map((p) => [p.x - c.x, p.y - c.y]);
  }
  const a = centered(original.strokes),
    b = centered(local);
  const dot = (i, j, points) => a.reduce((v, p, k) => v + p[i] * points[k][j], 0);
  const xx = dot(0, 0, a),
    xy = dot(0, 1, a),
    yy = dot(1, 1, a),
    det = xx * yy - xy * xy;
  const m = [0, 1].map((j) => [
    (yy * dot(0, j, b) - xy * dot(1, j, b)) / det,
    (xx * dot(1, j, b) - xy * dot(0, j, b)) / det,
  ]);
  const theta = Math.atan2(m[1][0], m[1][1]),
    sx = Math.hypot(...m[0]),
    sy = Math.hypot(...m[1]);
  const fitMax = Math.max(
    ...a.map(([x, y], k) => Math.hypot(...m.map(([u, v], j) => u * x + v * y - b[k][j])))
  );
  const transform = (lines, angle, scale = 1) =>
    lines.map((s) =>
      s.map(({ x, y }) => ({
        x: (x * Math.cos(angle) - y * Math.sin(angle)) * scale,
        y: x * Math.sin(angle) + y * Math.cos(angle),
      }))
    );
  const bbox = (lines) => {
    const pts = lines.flat();
    let xs = pts.map((p) => p.x),
      ys = pts.map((p) => p.y);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  function fit(lines) {
    const [l, t, r, d] = bbox(lines),
      side = Math.max(r - l, d - t) * 1.34;
    return lines.map((s) =>
      s.map(({ x, y }) => ({ x: 0.5 + (x - (l + r) / 2) / side, y: 0.5 + (y - (t + d) / 2) / side }))
    );
  }
  const trials = {};
  async function trial(name, lines, prepared = api.prepareBayaInputs(lines)) {
    const [top] = await api.recognizePrepared(prepared);
    const {
      snn,
      foregroundSSIM,
      fusion,
      passed,
      extra_fraction,
      missing_fraction,
      extra_span,
      missing_span,
      extraBranch,
      missingBranch,
    } = top.shape;
    const [l, t, r, d] = bbox(lines),
      extent = Math.max(r - l, d - t),
      w = (extent * 8.4 * 1.34) / 160;
    trials[name] = {
      points: lines.flat().length,
      aspect: (r - l) / (d - t),
      extent,
      referenceIndex: top.shape.referenceIndex,
      normalizedPen: (160 * w) / (1.34 * (extent + w)),
      ink: prepared.ink.reduce((v, x) => v + x / 255, 0),
      snn,
      foregroundSSIM,
      fusion,
      passed,
      extra_fraction,
      missing_fraction,
      extra_span,
      missing_span,
      extraBranch,
      missingBranch,
    };
  }
  const originalFiltered = filterPoints(original.strokes),
    active = match.map((i) => strokes[i].map((p) => ({ x: p.x * image.width, y: p.y * image.height })));
  await trial('original', originalFiltered, api.prepareBayaInputs(originalFiltered, original.geometry));
  await trial('reframe', fit(originalFiltered));
  await trial('scaleOnly', fit(transform(originalFiltered, 0, sx / sy)));
  await trial('rotationOnly', fit(transform(originalFiltered, theta)));
  await trial('rotationAndScale', fit(transform(originalFiltered, theta, sx / sy)));
  await trial('allPoints', fit(local));
  await trial('wordFiltered', fit(active));
  const { left, right, top, bottom } = g.box;
  const boxSide = 1.34 * Math.max(right - left + 1, bottom - top + 1);
  const projected = active.map((s) =>
    s.map(({ x, y }) => ({
      x: 0.5 + (x - (left + right + 1) / 2) / boxSide,
      y: 0.5 + (y - (top + bottom + 1) / 2) / boxSide,
    }))
  );
  await trial('previous', projected);
  const paddedSide = 1.34 * Math.max(image.height, right - left + 1);
  const padded = active.map((s) =>
    s.map(({ x, y }) => ({
      x: 0.5 + (x - (left + right + 1) / 2) / paddedSide,
      y: 0.5 + (y - (top + bottom + 1) / 2) / paddedSide,
    }))
  );
  await trial('production', padded, api.preprocessBayaImageWithTransform(api.recapture(im, strokes, g)));
  return {
    naAudit: {
      match,
      angle: (theta * 180) / Math.PI,
      sx,
      sy,
      fitMax,
      originalBox: bbox(originalFiltered),
      placedBox: bbox(active),
      groupBox: g.box,
      centers: [originalFiltered.map((s) => mean([s])), active.map((s) => mean([s]))],
      trials,
    },
  };
}

// Use source-disjoint compositions from the unused half of the training rows.
// Keep their outcomes separate from all earlier controls and the framing study.
export async function variationChecks() {
  const { api, guided, rows, fresh, picture, filterPoints } = window;
  const observations = [];
  const fieldsFor = (row) =>
    row.units.map((u) => ({ ...guided[u.sha256], strokes: filterPoints(guided[u.sha256].strokes) }));
  function boxesMatch(segments, truth) {
    return (
      segments.length === truth.length &&
      segments.every(({ box: b }, i) => {
        if (!b) return false;
        const [x, y, r, t] = truth[i];
        const inter =
          Math.max(0, Math.min(r, b.right + 1) - Math.max(x, b.left)) *
          Math.max(0, Math.min(t, b.bottom + 1) - Math.max(y, b.top));
        return inter / ((r - x) * (t - y) + (b.right - b.left + 1) * (b.bottom - b.top + 1) - inter) >= 0.5;
      })
    );
  }
  async function check(cohort, row, input, truth) {
    const r = await api.recognizeWord(input);
    const distance = api.align(row.tokens, r.raw.map(p => p.primary.label)).distance;
    observations.push({
      cohort,
      mode: input.mode,
      image: row.image,
      units: row.tokens.length,
      ordered: truth ? boxesMatch(r.segments, truth) : null,
      edits: distance,
      candidate: r.candidates.includes(row.word.toLowerCase()),
      status: api.evaluateWord(r, [row.tokens]).status,
      reasons: [...r.reasons, ...r.segments.map((s) => s.reason).filter(Boolean)],
      ms: Math.round(r.processingTimeMs),
    });
  }
  for (const row of fresh) {
    const image = await picture(0, row.image);
    const field = {
      geometry: { width: image.width, height: image.height },
      strokes: filterPoints(row.strokes),
    };
    await check('fresh', row, { mode: 'guided', fields: fieldsFor(row) });
    await check(
      'fresh',
      row,
      { mode: 'freehand', field },
      row.units.map((u) => u.box)
    );
  }
  for (const row of rows[0].slice(0, 34).filter((_, i) => i % 2 === 0)) {
    const fields = fieldsFor(row);
    for (const [cohort, gap] of [
      ['narrow', 2],
      ['wide', 30],
    ]) {
      const all = [],
        late = [],
        truth = [];
      let offset = 4;
      for (const [idx, f] of fields.entries()) {
        const points = f.strokes.flat();
        const xs = points.map((p) => p.x),
          ys = points.map((p) => p.y);
        const x0 = Math.min(...xs),
          y0 = Math.min(...ys),
          width = Math.max(...xs) - x0,
          height = Math.max(...ys) - y0;
        const scale = (idx % 2 === 0 ? 75 : 45) / Math.max(width, height);
        const top = (110 - height * scale) / 2;
        truth.push([offset, top, offset + scale * width, top + scale * height]);
        for (const line of f.strokes) {
          const path = line.map((p) => ({ x: offset + (p.x - x0) * scale, y: top + (p.y - y0) * scale }));
          if (path.length === 1) late.push([...path, path[0]]);
          else all.push(path);
        }
        offset += width * scale + gap;
      }
      const geometry = { width: Math.ceil(offset - gap + 4), height: 110 };
      const strokes = [...all, ...late].map((line) =>
        line.map((p) => ({ x: p.x / geometry.width, y: p.y / geometry.height }))
      );
      await check(cohort, row, { mode: 'freehand', field: { geometry, strokes } }, truth);
    }
  }
  return { variations: observations };
}
