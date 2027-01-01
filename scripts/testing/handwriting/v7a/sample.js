window.sample = async (c) => {
  const start = performance.now(),
    label = app.BAYA_CLASS_LABELS[c.y];
  const strokes = c.paths?.map((line) => line.map(([x, y]) => ({ x, y }))),
    geometry = { width: c.w, height: c.h };
  let prepared, ranked;
  if (strokes) {
    ranked = await app.recognizeWriting(strokes, geometry, 3, { expectedCharacter: label });
  } else {
    const ink = Uint8Array.from(atob(c.ink), (s) => s.charCodeAt(0));
    prepared = { ink, imageData: app.normalizedInkTensor(ink) };
    ranked = await app.recognizePrepared(prepared, 3, { expectedCharacter: label });
  }
  const decision = app.assessRecognition(ranked, label);
  const top = ranked[0],
    accepted = decision.status === 'recognized' && decision.accepted;
  const result = {
    ms: performance.now() - start,
    pred: top.classIndex,
    raw: top.probability,
    validity: top.validityProbability,
    calibrated: top.calibratedConfidence,
    accepted,
    stage: top.rejection ?? top.shape?.reason,
  };
  if (c.probe) {
    const render = strokes ? app.renderVector(strokes, geometry) : {};
    const { ink, imageData } = prepared ?? app.prepareBayaInputs(strokes, geometry);
    const { logits, embedding } = await app.runHybridInference(imageData);
    const hash = async (data) =>
      Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (v) =>
        v.toString(16).padStart(2, '0'),
      ).join('');
    const expected = Uint8Array.from(atob(c.ink), (s) => s.charCodeAt(0));
    const diff = ink.filter((v, i) => v !== expected[i]).length;
    const bank = app.reference_embeddings[label ?? top.label];
    const compare = bank
      ? app.compareStandard(
          ink,
          embedding,
          label ?? top.label,
          await Promise.all(bank.map((r) => app.reference(r.image))),
          bank,
        )
      : {};
    Object.assign(result, {
      logits: Array.from(logits),
      embedding: Array.from(embedding),
      scores: compare.scores ?? [],
      features: compare.features,
      mask: await hash(ink.map((v) => Number(v > 30))),
      tensor: await hash(imageData),
      diff,
      bbox: render.bbox,
      width: render.width,
      witness: render.witness,
      physical: render.physical,
    });
  }
  return result;
};
