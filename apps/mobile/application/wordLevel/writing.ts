import type { StrokeData } from '../../content/writingEngine';
import type { Target } from '../../content/wordLevel';
import { evaluateWord } from '../wordRecognition/alignment';
import { characterReview, feedback } from '../wordRecognition/feedback';
import { lineField } from '../wordRecognition/notebook';
import { recognizeWord, type Field, type FieldCache, type WordInput } from '../wordRecognition/service';
import { units } from './items';

export type Size = { width: number; height: number };
export type Fault = Field['fault'];
// No storage, attempt, reward or readiness dependencies. The recognizer sees
// only the learner's fields. Resolve the prompt after observation completes.
export async function inspect(input: WordInput, target: Target | readonly string[], signal: AbortSignal, cache?: FieldCache) {
  const result = await (cache ? recognizeWord(input, signal, cache) : recognizeWord(input, signal));
  signal.throwIfAborted();
  const expected = typeof target === 'string' ? units(target) : target;
  const grade = evaluateWord(result, [expected]);
  const review = characterReview(expected, result, grade, input.mode === 'guided');
  const reason = grade.status === 'uncertain' ? 'unclear' : feedback(result, grade, input.mode).reason;
  return { reason, review };
}
export type Inspection = Awaited<ReturnType<typeof inspect>>;
export function capture(
  boxes: boolean,
  ink: StrokeData[],
  sizes: Size[],
  faults: Fault[],
  fields: number
): WordInput {
  if (boxes)
    return {
      mode: 'guided',
      fields: Array.from({ length: fields }, (_, i) => ({
        geometry: sizes[i],
        strokes: ink[i] ?? [],
        fault: faults[i],
      })),
    };
  return { mode: 'freehand', field: { ...lineField(ink[0] ?? [], sizes[0]), fault: faults[0] } };
}

export function keepMatched(ink: StrokeData[], boxes: boolean, inspection: Inspection) {
  if (boxes) return ink.map((strokes, i) => (inspection.review[i]?.matched ? strokes : []));
  const keep = new Set(inspection.review.filter((r) => r.matched).flatMap((r) => r.strokeIds));
  return [ink[0].filter((_, i) => keep.has(i))];
}

// Only the rendering extent grows. Ink stays in the same logical paper space.
export function extend(ink: StrokeData, width: number, next: number): StrokeData {
  return ink.map((stroke) => stroke.map((p) => ({ ...p, x: (p.x * width) / next })));
}
