// Runs inside v4-replay's isolated browser. Only previously used development cases.
export async function parity() {
  const { api, rows, guided, picture } = window;
  const cases = [];
  const sheet = document.createElement('canvas');
  sheet.width = 3 * 178;
  sheet.height = 4 * 200;
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#eee';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  function draw(input, i, j, name) {
    const pixels = ctx.createImageData(160, 160);
    input.ink.forEach((v, k) => pixels.data.set([255 - v, 255 - v, 255 - v, 255], k * 4));
    ctx.putImageData(pixels, i * 178 + 9, j * 200 + 8);
    ctx.fillStyle = '#222';
    ctx.font = '13px sans-serif';
    ctx.fillText(name, i * 178 + 9, j * 200 + 186);
  }
  const filter = (lines) =>
    lines.reduce((all, s) => s.slice(1).reduce(api.appendTouchPoint, [...all, [s[0]]]), []);
  const summary = { paired: 0, identical: 0, sameLabel: 0, sameDecision: 0, localIdentical: 0, covered: 0 };
  function metrics(rgba, pen) {
    const cfg = api.captureConfig;
    if (!cfg) return;
    let left = 512,
      top = 512,
      right = -1,
      bottom = -1;
    for (let i = 0; i < rgba.length; i += 4) {
      if (1 - rgba[i] / 255 <= cfg.ink_threshold) continue;
      const x = (i / 4) % 512,
        y = Math.floor(i / 2048);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const w = right - left + 1,
      h = bottom - top + 1,
      side = cfg.crop_side_multiplier * Math.max(w, h, cfg.min_side_px);
    return {
      left,
      top,
      right,
      bottom,
      aspect: w / h,
      padding: [(side - w) / 2, (side - h) / 2],
      normalizedPen: (pen * cfg.image_size) / side,
    };
  }
  const compact = (p) => ({ label: p.label, probability: p.probability });
  const hash = async (input) =>
    Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', input.imageData)), (v) =>
      v.toString(16).padStart(2, '0')
    ).join('');
  async function trial(name, field, expected, paint = -1) {
    const { strokes, geometry } = field;
    const result = await api.recognizeWord({ mode: 'freehand', field });
    const image = api.rasterWord(field);
    const coverage = result.segments.flatMap((s) => s.strokeIds).sort((a, b) => a - b);
    const covered = coverage.length === strokes.length && coverage.every((v, i) => i === v);
    summary.covered += +covered;
    const groups = [];
    for (const [i, group] of result.segments.entries()) {
      const p = result.raw[group.predictionIndex];
      const info = { ...group };
      groups.push(info);
      if (!p || !group.box) continue;
      const lines = group.strokeIds.map((id) => strokes[id]);
      const isolated = api.prepareBayaInputs(lines, geometry);
      const standalone = await api.recognizeWriting(lines, geometry);
      const bitmap = api.recapture(image, strokes, group, geometry);
      const captured = api.preprocessBayaImageWithTransform(bitmap);
      const local = api.quizFrame?.(lines, geometry);
      const a = await hash(isolated),
        b = await hash(captured);
      const sameLocal = local && b === (await hash(api.prepareBayaInputs(local.strokes, local.geometry)));
      const sameLabel = p.primary.label === standalone[0].label;
      const sameDecision = sameLabel && p.shape?.passed === standalone[0].shape?.passed;
      summary.paired++;
      summary.identical += +(a === b);
      summary.sameLabel += +sameLabel;
      summary.sameDecision += +sameDecision;
      summary.localIdentical += Number(!!sameLocal);
      Object.assign(info, {
        originalHash: a,
        wordHash: b,
        sameLocal,
        sameDecision,
        originalCapture: metrics(
          api.captureWritingRgba(lines, geometry),
          api.captureStrokeWidth(lines, geometry)
        ),
        wordCapture: local && metrics(bitmap.data, api.captureStrokeWidth(local.strokes, local.geometry)),
        source: lines.map((line) => line.map(({ x, y }) => [x, y])),
        localFrame: local?.geometry,
        localPen: local && api.captureStrokeWidth(local.strokes, local.geometry),
        originalPen: api.captureStrokeWidth(lines, geometry),
        originalTop: standalone.map(compact),
        originalShape: standalone[0].shape,
        wordTop: p.ranked.map(compact),
        wordShape: p.shape,
        originalInk: isolated.ink.reduce((s, v) => s + v / 255, 0),
        wordInk: captured.ink.reduce((s, v) => s + v / 255, 0),
      });
      if (paint >= 0 && i < 3) {
        draw(
          isolated,
          i,
          paint,
          'Isolated  ' + standalone[0].label + '  ' + (standalone[0].shape?.fusion.toFixed(3) ?? '—')
        );
        draw(captured, i, paint + 1, 'Word  ' + p.primary.label + '  ' + (p.shape?.fusion.toFixed(3) ?? '—'));
      }
    }
    const grade = expected ? api.evaluateWord(result, [expected]).status : null;
    cases.push({
      name,
      geometry,
      groups,
      covered,
      raw: result.raw.map((p) => p.primary.label),
      reliable: result.tokens,
      grade,
      status: result.status,
      reasons: result.reasons,
      ms: result.processingTimeMs,
      candidates: result.candidates,
    });
  }
  // Approximate centre lines read from the submitted image. No original touch log was supplied.
  const phone = [
    [
      [155, 74],
      [152, 80],
      [147, 86],
      [139, 94],
      [133, 100],
      [126, 105],
      [118, 108],
      [109, 109],
      [102, 108],
      [98, 105],
      [95, 100],
      [94, 94],
      [95, 88],
      [98, 79],
      [103, 71],
      [110, 64],
      [121, 56],
      [134, 47],
      [146, 41],
      [161, 36],
      [175, 32],
      [186, 31],
      [196, 33],
      [202, 36],
      [206, 39],
      [208, 45],
      [208, 55],
      [206, 68],
      [203, 77],
      [198, 85],
      [191, 91],
      [185, 92],
      [179, 90],
      [169, 83],
      [159, 75],
      [145, 66],
    ],
    [
      [157, 119],
      [159, 116],
      [164, 113],
      [171, 112],
      [178, 112],
      [183, 113],
    ],
    [
      [164, 114],
      [170, 122],
    ],
    [
      [284, 109],
      [275, 109],
      [266, 108],
      [257, 104],
      [251, 98],
      [246, 90],
      [243, 82],
      [242, 73],
      [243, 65],
      [247, 57],
      [254, 51],
      [265, 47],
      [278, 44],
      [291, 42],
      [301, 42],
      [312, 44],
      [327, 48],
      [339, 52],
      [348, 57],
      [355, 64],
      [357, 71],
      [357, 77],
      [354, 83],
      [348, 91],
      [341, 95],
      [333, 98],
      [322, 99],
      [312, 99],
      [306, 97],
      [300, 94],
      [296, 89],
      [295, 85],
      [300, 84],
    ],
    [
      [589, 48],
      [586, 53],
      [585, 60],
      [586, 69],
      [586, 78],
      [585, 90],
      [583, 104],
      [580, 115],
      [575, 127],
      [569, 140],
      [565, 147],
    ],
  ].map((line) => line.map(([x, y]) => ({ x: x / 716, y: y / 150 })));
  const bata = ['ba', 'ta'];
  await trial('phone-sketch', { geometry: { width: 716, height: 150 }, strokes: phone }, bata, 0);
  const samples = rows[0].slice(0, 34).filter((_, i) => i % 2 === 0);
  for (const row of samples) {
    const { width, height } = await picture(0, row.image);
    await trial(
      row.word,
      { strokes: filter(row.strokes), geometry: { width, height } },
      row.tokens,
      row.word === 'bata' ? 2 : -1
    );
  }
  const style = rows[0].find((row) => row.word === 'bata');
  const pictureSize = await picture(0, style.image);
  await trial(
    'bata-alt',
    { geometry: { width: pictureSize.width, height: pictureSize.height }, strokes: filter(style.strokes) },
    bata
  );
  const originals = samples.find((r) => r.word === 'bata').units.map((u) => filter(guided[u.sha256].strokes));
  const place = (lines, cx, scale = 1) =>
    lines.map((line) =>
      line.map(({ x, y }) => ({
        x: (cx + (x - 0.5) * scale) / 4,
        y: 0.5 + (y - 0.5) * scale,
      }))
    );
  const left = place(originals[0], 0.6),
    right = place(originals[1], 1.7);
  const geometry = { width: 800, height: 200 };
  const extra = [
    [
      { x: 0.9, y: 0.14 },
      { x: 0.9, y: 0.88 },
    ],
  ];
  const malformed = phone
    .slice(1, 3)
    .map((line) =>
      line.map((p) => ({ x: (p.x * 716 - 170) / 800 + 0.15, y: (p.y * 150 - 112) / 200 + 0.79 }))
    );
  const end = left.flat().reduce((a, b) => (a.x > b.x ? a : b));
  const start = Math.min(...right.flat().map((p) => p.x));
  const move = (gap) => right.map((line) => line.map((p) => ({ ...p, x: p.x - start + end.x + gap / 800 })));
  for (const [name, strokes] of [
    ['close', [...left, ...move(2)]],
    ['overlap', [...left, ...move(-14)]],
    ['branch', [...left, [end, { x: 0.26, y: 0.05 }], ...right]],
    ['missing-element', [...left, ...right.slice(0, 1)]],
    ['duplicate', [...left, ...right, [{ x: 0.135, y: 0.84 }], [{ x: 0.173, y: 0.84 }]]],
    ['spaced', [...left, ...right]],
    ['line', [...left, ...right, ...extra]],
    ['malformed', [...left, ...right, ...malformed]],
    ['reversed', [...place(originals[1], 0.6), ...place(originals[0], 1.7)]],
    ['mixed-size', [...place(originals[0], 0.6, 0.35), ...right]],
    ['unknown', [...left, ...place(originals[0], 1.7)]],
  ])
    await trial(name, { geometry, strokes }, name === 'unknown' ? null : bata);
  // The assertions below are the frozen V4 decisions. V5 may predict
  // no_class for these strokes. Enforce the evidence gates on either model.
  if (api.BAYA_MODEL_CONFIG.id === 'v5-hybrid') {
    for (const c of cases) {
      if (!c.covered || c.status==='technical-error' ||
        (c.status!=='recognized' && (c.reliable.length || c.candidates.length)) ||
        (c.raw.includes('no_class') && c.status==='recognized'))
        throw Error('Incomplete V5 evidence in '+c.name);
    }
    return {summary,cases,sheet:sheet.toDataURL()};
  }
  const invalid = new Set([
    'phone-sketch',
    'line',
    'malformed',
    'duplicate',
    'overlap',
    'branch',
    'missing-element',
  ]);
  for (const c of cases) {
    const expected = invalid.has(c.name)
      ? 'uncertain'
      : c.name === 'reversed'
        ? 'needs-practice'
        : c.name === 'unknown'
          ? null
          : 'correct';
    if (!c.covered || c.grade !== expected || c.groups.some((g) => g.wordHash && !g.sameLocal))
      throw Error('Ownership, grading or frame mismatch in ' + c.name);
    if (invalid.has(c.name) && (c.reliable.length || c.candidates.length))
      throw Error('Partial reading in ' + c.name);
    if (c.name === 'unknown' && (c.status !== 'recognized' || c.candidates.length))
      throw Error('Unexpected dictionary correction');
  }
  const [first, middle, last] = cases[0].groups;
  if (first.validatedToken !== null || middle.validatedToken !== 'ba' || last.reason !== 'isolated-ink')
    throw Error('Unexpected evidence in the reconstructed example');
  return { summary, cases, sheet: sheet.toDataURL() };
}
