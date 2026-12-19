import { BAYA_MODEL_CONFIG } from '../../ml/bayaModelConfig';
import { characterFrame } from '../../ml/characterFrame';
import { preprocessBayaImageWithTransform, type RgbaImage } from '../../ml/bayaPreprocessing';
import {
  recognizePrepared,
  captureWritingRgba,
  CAPTURE_SIZE,
  MIN_RECOGNIZABLE_EXTENT,
  strokeExtent,
  type WritingCanvasGeometry,
} from '../../ml/writingRecognition';
import { validWritingCanvas, WRITING_INPUT_LIMITS } from '../../content/writingCanvasValidation';
import type { StrokeData } from '../../content/writingEngine';
import { validPredictions, ocrRejection } from '../../content/writingMastery';
import {
  wordPenWidth,
  foreground,
  assignStrokes,
  cropGroup,
  segment,
  previewMethod,
  type Method,
} from './segmentation';
import { reconstruct, token } from './language';
import { completeObservation, validUnit, type Unit, type Prediction, type Observation } from './evidence';

export type Field = {
  strokes: StrokeData;
  geometry: WritingCanvasGeometry;
  fault?: 'overflow' | 'interrupted';
};
export type WordInput =
  | { mode: 'guided'; fields: Field[] }
  | { mode: 'freehand'; field: Field; method?: Method };
export type WordResult = Observation &
  ReturnType<typeof reconstruct> & { processingTimeMs: number; segmentationMs?: number };

export async function recognizeCharacter(image: RgbaImage): Promise<Prediction> {
  const ranked = await recognizePrepared(preprocessBayaImageWithTransform(image));
  const primary = ranked[0];
  if (!validPredictions(ranked) || ranked.some((p, i) => i > 0 && p.probability > ranked[i-1].probability))
    throw Error('Invalid model ranking');
  const rejection = ocrRejection(primary) ?? primary.rejection;
  if (rejection) return { primary: { ...primary, rejection }, ranked, shape: null };
  if (
    !primary.shape ||
    typeof primary.shape.passed !== 'boolean' ||
    ![primary.shape.fusion, primary.shape.snn, primary.shape.foregroundSSIM].every(Number.isFinite)
  )
    throw Error('Invalid word evidence');
  return { primary, ranked, shape: primary.shape };
}

function unit(strokeIds: number[], field?: number): Unit {
  return { field, strokeIds, members: [], kind: 'character-body', predictionIndex: null };
}
function batch(method: string, sourceCount: number, reasons: string[] = []): WordResult {
  return {
    ...reconstruct([]),
    raw: [],
    segments: [],
    method,
    sourceCount,
    reasons: [...reasons],
    status: 'uncertain',
    processingTimeMs: 0,
  };
}
function finish(r: WordResult, started: number): WordResult {
  if (!r.segments.length && r.sourceCount > 0) {
    r.segments.push({
      ...unit(Array.from({ length: r.sourceCount }, (_, i) => i)),
      kind: 'unresolved',
      reason: r.reasons[0] ?? r.status,
    });
  }
  const ids = r.raw.map((p) => p.primary.label);
  for (const s of r.segments) {
    const p = s.predictionIndex === null ? undefined : r.raw[s.predictionIndex];
    s.validatedToken = !s.reason && p && validUnit(p, p.primary.label) ? p.primary.label : null;
  }
  if (r.status !== 'technical-error' && completeObservation({ ...r, status: 'recognized', tokens: ids })) {
    r.status = 'recognized';
  }
  // Retain raw observations for evaluation. Never offer a partial result as an interpretation.
  return {
    ...r,
    ...reconstruct(r.status === 'recognized' ? ids : []),
    processingTimeMs: performance.now() - started,
  };
}
function failure(r: WordResult, s: Unit, error: unknown, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if ((error as { code?: string })?.code === 'INSUFFICIENT_INPUT') s.reason = 'insufficient-input';
  else {
    s.reason = 'technical-error';
    r.status = 'technical-error';
  }
}
function record(r: WordResult, s: Unit, p: Prediction) {
  s.predictionIndex = r.raw.length;
  r.raw.push(p);
  if (!p.shape) {
    if (p.primary.rejection === 'invalid-handwriting') s.reason = 'shape';
    else s.reason = p.primary.rejection === 'low-confidence' ? 'low-confidence' : 'no-class';
  }
  else if (!p.shape.passed) s.reason = p.shape.reason;
  else if (!token(p.primary.label).curriculum) s.reason = 'unsupported';
}
function captured(field: Field) {
  return {
    width: CAPTURE_SIZE,
    height: CAPTURE_SIZE,
    data: captureWritingRgba(field.strokes, field.geometry),
  };
}
function inputFault(f: Field) {
  if (f.fault) return f.fault;
  if (!f.strokes?.length) return 'blank';
  if (f.strokes.reduce((n, line) => n + line.length, 0) > WRITING_INPUT_LIMITS.maxPoints) return 'overflow';
  if (!f.geometry || !validWritingCanvas(f.strokes, f.geometry)) return 'insufficient-input';
  return undefined;
}
export async function recognizeImages(images: RgbaImage[], reasons: string[] = [], signal?: AbortSignal) {
  const start = performance.now(),
    r = batch('images', images.length, reasons);
  signal?.throwIfAborted();
  for (const [i, image] of images.entries()) {
    const s = unit([i]);
    r.segments.push(s);
    try {
      const p = await recognizeCharacter(image);
      signal?.throwIfAborted();
      record(r, s, p);
    } catch (e) {
      failure(r, s, e, signal);
    }
  }
  return finish(r, start);
}

// Session-local only. The screen drops the map on blur, owner, prompt or mode changes.
export type FieldCache = Map<number, { key: string; prediction: Prediction }>;
async function guided(fields: Field[], signal?: AbortSignal, cache?: FieldCache) {
  const started = performance.now(),
    r = batch('guided', 0);
  for (const [i, f] of fields.entries()) {
    signal?.throwIfAborted();
    const s = unit(
      f.strokes.map((_, j) => r.sourceCount + j),
      i
    );
    r.sourceCount += f.strokes.length;
    r.segments.push(s);
    const key = JSON.stringify([BAYA_MODEL_CONFIG.cacheKey, f.geometry, f.strokes, f.fault]);
    if (cache?.get(i)?.key !== key) cache?.delete(i);
    s.reason = inputFault(f);
    if (s.reason) continue;
    if (strokeExtent(f.strokes, f.geometry) < MIN_RECOGNIZABLE_EXTENT) {
      s.reason = 'insufficient-input';
      continue;
    }
    const hit = cache?.get(i);
    if (hit) {
      record(r, s, hit.prediction);
      continue;
    }
    try {
      const image = captured(f);
      const groups = segment(image, previewMethod);
      if (groups.reasons.length || groups.groups.length !== 1) {
        s.reason = groups.reasons.length ? 'ambiguous-segmentation' : 'extra';
        s.kind = 'unresolved';
        s.members = groups.components.map((c) => c.id);
        continue;
      }
      const p = await recognizeCharacter(image);
      signal?.throwIfAborted();
      record(r, s, p);
      if (!s.reason) cache?.set(i, { key, prediction: p });
    } catch (error) {
      failure(r, s, error, signal);
    }
  }
  return finish(r, started);
}
export function rasterWord({ strokes, geometry }: Field): RgbaImage {
  if (Math.ceil(geometry.width) * Math.ceil(geometry.height) > 8000000) throw Error('Invalid word image');
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(geometry.width);
  canvas.height = Math.ceil(geometry.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('Word canvas unavailable');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'black';
  ctx.lineWidth = wordPenWidth(canvas.width, canvas.height);
  for (const stroke of strokes) {
    ctx.beginPath();
    stroke.forEach((p, i) => {
      if (i) ctx.lineTo(p.x * canvas.width, p.y * canvas.height);
      else ctx.moveTo(p.x * canvas.width, p.y * canvas.height);
    });
    ctx.stroke();
    if (stroke.length && stroke.every((p) => p.x === stroke[0].x && p.y === stroke[0].y)) {
      ctx.beginPath();
      ctx.arc(stroke[0].x * canvas.width, stroke[0].y * canvas.height, ctx.lineWidth / 2, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export function localCapture(
  image: RgbaImage,
  strokes: StrokeData,
  group: Pick<Unit, 'box' | 'strokeIds'>,
  geometry: WritingCanvasGeometry = { width: image.width, height: image.height }
) {
  return characterFrame(
    group.strokeIds.map((id) => strokes[id]),
    geometry
  );
}

export function recapture(...args: Parameters<typeof localCapture>) {
  return captured(localCapture(...args));
}

// Only a veto on contradictory detached ink. Connected marks and complex
// paths still go through the complete-character V4 checks.
export function inconsistentMark(
  s: Unit,
  modifier: string,
  strokes: StrokeData,
  image: Pick<RgbaImage, 'width' | 'height'>
) {
  if (s.parts?.some((part) => part.role === 'unsupported')) return true;
  const marks = s.parts?.filter((part) => part.role === 'above' || part.role === 'below');
  if (!marks?.length) return false;
  if (marks.length > 1 || marks[0].role !== (modifier === 'virama' ? 'below' : modifier)) return true;
  if (modifier !== 'virama') return false;
  const paths = marks[0].strokeIds.map((id) => strokes[id]);
  const { width, height } = image;
  const pen = wordPenWidth(width, height);
  // A stationary dot has no arms. For a two-stroke cross, both strokes
  // must extend beyond their junction. A T with a touching tip does not.
  const lengths = paths.map((line) =>
    Math.hypot((line[0].x - line[line.length - 1].x) * width, (line[0].y - line[line.length - 1].y) * height)
  );
  if (paths.every((line) => line.every((p) => p.x === line[0].x && p.y === line[0].y))) return true;
  if (paths.length !== 2 || lengths.some((n) => n <= pen)) return false;
  const [first, second] = paths;
  for (let i = 1; i < first.length; i++) {
    const a = first[i - 1],
      dx = first[i].x - a.x,
      dy = first[i].y - a.y;
    for (let j = 1; j < second.length; j++) {
      const b = second[j - 1],
        ux = second[j].x - b.x,
        uy = second[j].y - b.y;
      const det = dx * uy - dy * ux;
      if (!det) continue;
      const t = ((b.x - a.x) * uy - (b.y - a.y) * ux) / det;
      const u = ((b.x - a.x) * dy - (b.y - a.y) * dx) / det;
      if (
        t >= 0 &&
        t <= 1 &&
        u >= 0 &&
        u <= 1 &&
        i - 1 + t > 0 &&
        i - 1 + t < first.length - 1 &&
        j - 1 + u > 0 &&
        j - 1 + u < second.length - 1
      )
        return false;
    }
  }
  return true;
}

async function segmentedImage(
  image: RgbaImage,
  method: Method,
  strokes: StrokeData = [],
  signal?: AbortSignal,
  geometry?: WritingCanvasGeometry
): Promise<WordResult> {
  const started = performance.now(),
    r = batch(strokes.length ? method : method + '-raster', strokes.length);
  signal?.throwIfAborted();
  try {
    const segmented = segment(image, method, strokes);
    if (strokes.length) {
      if (strokes.reduce((n, s) => n + s.length, 0) > WRITING_INPUT_LIMITS.maxPoints) {
        r.reasons.push('overflow');
        return finish(r, started);
      }
      const assigned = assignStrokes(image, segmented, strokes);
      r.reasons = assigned.reasons;
      r.segments = assigned.groups.map((g) => ({ ...g, predictionIndex: null }));
      if (assigned.unresolved.length) {
        const disputed = assigned.reasons.includes('ambiguous-mark');
        if (disputed) r.segments = r.segments.filter((s) => s.strokeIds.length);
        r.segments.push({
          ...unit(assigned.unresolved),
          box: assigned.unresolvedBox,
          kind: 'unresolved',
          reason: disputed ? 'ambiguous-mark' : 'ambiguous-ownership',
        });
        r.segments.sort((a, b) => (a.box?.left ?? Infinity) - (b.box?.left ?? Infinity));
      }
    } else {
      // In raster-only diagnostics a source is an original foreground component.
      r.sourceCount = segmented.components.length;
      r.reasons = segmented.reasons;
      r.segments = segmented.groups.map((g) => ({
        ...unit(g.members.map((id) => id - 1)),
        box: g.box,
        members: g.members,
        kind: g.kind,
      }));
    }
    r.segmentationMs = performance.now() - started;
    if (r.reasons.includes('ambiguous-ownership') || r.reasons.includes('ambiguous-mark')) {
      for (const s of r.segments) s.reason ??= 'ambiguous-ownership';
      return finish(r, started);
    }
    for (const [i, s] of r.segments.entries()) {
      signal?.throwIfAborted();
      if (s.kind !== 'character-body' && s.kind !== 'stroke-body' && !s.isolatedLine) {
        s.reason = 'isolated-mark';
        continue;
      }
      try {
        const crop = strokes.length ? recapture(image, strokes, s, geometry) : cropGroup(image, segmented, i);
        const p = await recognizeCharacter(crop);
        signal?.throwIfAborted();
        record(r, s, p);
        if (method === 'refined' && strokes.length) {
          if (s.isolatedLine) {
            s.kind = 'unexpected-ink';
            s.reason = 'isolated-ink';
          } else if (p.shape && inconsistentMark(s, token(p.primary.label).modifier, strokes, image)) {
            s.reason = 'invalid-mark';
          }
        }
      } catch (error) {
        failure(r, s, error, signal);
      }
    }
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof Error && error.message === 'Too many separate marks')
      r.reasons.push('ambiguous-segmentation');
    else r.status = 'technical-error';
  }
  return finish(r, started);
}

// External rasters can include marks absent from the supplied paths. Never drop
// these by replaying just the paths. The live canvas supplies its own raster once.
export async function recognizeSegmentedImage(
  image: RgbaImage,
  method: Method = previewMethod,
  strokes: StrokeData = [],
  signal?: AbortSignal
): Promise<WordResult> {
  signal?.throwIfAborted();
  if (!strokes.length) return segmentedImage(image, method, [], signal);
  const started = performance.now();
  const field = { geometry: { width: image.width, height: image.height }, strokes };
  const reason = inputFault(field);
  if (reason) return finish(batch(method, strokes.length, [reason]), started);
  try {
    const replay = rasterWord(field);
    if (
      image.data.length !== replay.data.length ||
      image.data.some((_, i) => i % 4 === 0 && foreground(image.data, i) !== foreground(replay.data, i))
    ) {
      const r = batch(method, strokes.length, ['ambiguous-ownership']);
      r.segments.push({
        ...unit(strokes.map((_, i) => i)),
        kind: 'unresolved',
        reason: 'ambiguous-ownership',
      });
      return finish(r, started);
    }
    return segmentedImage(image, method, strokes, signal);
  } catch {
    return finish({ ...batch(method, strokes.length), status: 'technical-error' }, started);
  }
}

export async function recognizeWord(
  input: WordInput,
  signal?: AbortSignal,
  cache?: FieldCache
): Promise<WordResult> {
  signal?.throwIfAborted();
  if (input.mode === 'guided') return guided(input.fields, signal, cache);
  const started = performance.now(),
    method = input.method ?? previewMethod;
  const f = input.field,
    reason = inputFault(f);
  if (reason || strokeExtent(f.strokes, f.geometry) < MIN_RECOGNIZABLE_EXTENT) {
    return finish(batch(method, f.strokes.length, [reason ?? 'insufficient-input']), started);
  }
  try {
    const result = await segmentedImage(rasterWord(f), method, f.strokes, signal, f.geometry);
    return { ...result, processingTimeMs: performance.now() - started };
  } catch {
    signal?.throwIfAborted();
    return finish({ ...batch(method, f.strokes.length), status: 'technical-error' }, started);
  }
}
