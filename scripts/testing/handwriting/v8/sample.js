window.sample = async (c) => {
  const decode = (text) => Uint8Array.from(atob(text), (s) => s.charCodeAt(0));
  const digest = async (bytes) =>
    Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (v) =>
      v.toString(16).padStart(2, '0'),
    ).join('');
  const start = performance.now();
  let input,
    begin = 0,
    end = 0;
  try {
    if (c.paths) {
      const strokes = c.paths.map((line) => line.map(([x, y]) => ({ x, y })));
      input = app.prepareBayaInputs(strokes, { width: c.w, height: c.h });
    } else if (c.rgba) {
      input = app.preprocessBayaImageWithTransform({ width: 160, height: 160, data: decode(c.rgba) });
    } else {
      const ink = decode(c.ink);
      input = { ink, imageData: app.normalizedInkTensor(ink) };
    }
  } catch (e) {
    if (e.code === 'INSUFFICIENT_INPUT')
      return { outcome: 'incomplete drawing', accepted: false, ms: performance.now() - start };
    throw e;
  }
  const ranked = await app.recognizePrepared(input, 3, {
    expectedCharacter: c.target,
    onInferenceStarted: () => {
      begin = performance.now();
    },
    onInferenceCompleted: () => {
      end = performance.now();
    },
  });
  const top = ranked[0],
    decision = app.assessRecognition(ranked, c.target);
  const accepted = decision.status === 'recognized' && decision.accepted;
  const outcome =
    {
      no_class: 'unknown character',
      'low-confidence': 'low confidence',
      'wrong-character': 'wrong target',
      'invalid-handwriting': 'structural defect',
    }[top.rejection] ??
    top.shape?.v8?.outcome ??
    (accepted ? 'accepted' : 'uncertain drawing');
  const result = {
    ms: performance.now() - start,
    inference: end - begin,
    accepted,
    outcome,
    observed: top.label,
    raw: top.probability,
    confidence: top.calibratedConfidence,
    validity: top.validityProbability,
    first: accepted ? top.shape?.referenceIndex : null,
  };
  // A second, untimed pass obtains raw heads and diagnostic evidence even for early exits.
  if (app.compareV8) {
    const { ink, imageData, framed } = input;
    const { logits, probabilities, embedding, validityLogit } = await app.runHybridInference(imageData);
    const entries = app.reference_embeddings[top.label];
    const mark = app.modifier(ink, framed);
    const comparison =
      entries &&
      app.compareV8(
        ink,
        embedding,
        top.label,
        await Promise.all(entries.map((e) => app.reference(e.image))),
        entries,
        framed,
      );
    Object.assign(result, {
      logits: Array.from(logits),
      probabilities: Array.from(probabilities),
      embedding: Array.from(embedding),
      logit: validityLogit,
      mask: await digest(ink),
      tensor: await digest(imageData),
      mark,
      features: comparison?.features,
      evidence: comparison?.scores ?? [],
    });
  }
  return result;
};
