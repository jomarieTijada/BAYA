import { align, type evaluateWord } from './alignment';
import type { Observation, Unit } from './evidence';
import { token } from './language';

const copy = {
  correct: ['Great work! You wrote the word.', 'Magaling! Naisulat mo ang salita.'],
  missing: ['Add the missing character.', 'Idagdag ang kulang na simbolo.'],
  extra: ['Check for an extra character.', 'Tingnan kung may sobrang simbolo.'],
  order: ['Check the order from left to right.', 'Suriin ang ayos mula kaliwa pakanan.'],
  wrong: ['Try this character again.', 'Subukang muli ang simbolong ito.'],
  modifier: ['Check the mark and its position.', 'Suriin ang marka at ang puwesto nito.'],
  spacing: [
    'Leave a little space between characters.',
    'Mag-iwan ng kaunting puwang sa pagitan ng mga simbolo.',
  ],
  'extra-marks': ['Check for extra marks in your writing.', 'Tingnan kung may sobrang marka sa sulat mo.'],
  'extra-ink': ['Check for an extra stroke.', 'Tingnan kung may sobrang guhit.'],
  'missing-ink': ['Check for a missing stroke.', 'Tingnan kung may kulang na guhit.'],
  shape: ['Check the shape and try again.', 'Suriin ang hugis at subukang muli.'],
  unclear: ['Please write a little more clearly.', 'Pakilinaw pa ang sulat.'],
  small: ['Try writing a little larger.', 'Lakihan nang kaunti ang sulat.'],
  interrupted: [
    'Clear the interrupted drawing and try again.',
    'Burahin ang naputol na sulat at subukang muli.',
  ],
  overflow: ['Clear this drawing and try shorter strokes.', 'Burahin ang sulat at paikliin ang mga guhit.'],
  technical: [
    'BAYA could not check this drawing. Try again.',
    'Hindi nasuri ng BAYA ang sulat. Subukang muli.',
  ],
  retry: ['Please try again.', 'Subukang muli.'],
};
type Reason = keyof typeof copy;
export function message(reason: Reason, language: string) {
  return copy[reason][language === 'tl' ? 1 : 0];
}

function issue(reason: string): Reason {
  switch (reason) {
    case 'blank':
      return 'missing';
    case 'insufficient-input':
      return 'small';
    case 'extra':
    case 'overflow':
    case 'interrupted':
    case 'extra-ink':
    case 'missing-ink':
    case 'shape':
      return reason;
    case 'ambiguous-ownership':
    case 'ambiguous-segmentation':
    case 'overlapping-bodies':
    case 'wide-component':
      return 'spacing';
    case 'incomplete drawing': return 'missing-ink';
    case 'additional modifier': return 'extra-marks';
    case 'missing modifier':
    case 'incorrect modifier':
    case 'ambiguous-mark':
    case 'invalid-mark':
      return 'modifier';
    case 'isolated-mark':
    case 'isolated-ink':
    case 'degenerate-crop':
      return 'extra-marks';
    default:
      return 'unclear';
  }
}
function substitution(expected: string, actual: string) {
  return token(expected).base === token(actual).base ? 'modifier' : 'wrong';
}

// Quiz callers receive only an allowlisted message, never an alignment or reading.
export function feedback(
  r: Observation,
  grade: ReturnType<typeof evaluateWord>,
  mode: 'guided' | 'freehand' | 'quiz'
) {
  const fields: Record<number, Reason> = {};
  const answer = (reason: Reason) => ({ reason, fields });
  if (grade.status === 'technical-error') return answer('technical');
  if (grade.status === 'correct') return answer('correct');
  if (mode === 'quiz') return answer('retry');
  if (r.reasons.includes('ambiguous-mark')) return answer('modifier');
  if (r.segments.some((s) => s.reason === 'isolated-ink')) return answer('extra-marks');
  if (r.reasons.length) return answer(issue(r.reasons[0]));
  for (const s of r.segments)
    if (s.reason && mode === 'guided' && s.field !== undefined) fields[s.field] = issue(s.reason);
  const problem = r.segments.find((s) => s.reason);
  if (problem?.reason) return answer(issue(problem.reason));
  if (!grade.alignment) return answer('unclear');
  const edits = grade.alignment.edits;
  const expected = edits.flatMap((e) => (e.expected ? [e.expected] : []));
  const sameCount = expected.length === r.tokens.length;
  const order = sameCount && [...expected].sort().join('|') === [...r.tokens].sort().join('|');
  if (mode === 'guided' && sameCount) {
    expected.forEach((id, i) => {
      if (id !== r.tokens[i]) fields[i] = order ? 'order' : substitution(id, r.tokens[i]);
    });
  }
  if (order) return answer('order');
  if (!sameCount) return answer(expected.length > r.tokens.length ? 'missing' : 'extra');
  const mismatch = expected.findIndex((id, i) => id !== r.tokens[i]);
  return answer(mismatch < 0 ? 'unclear' : substitution(expected[mismatch], r.tokens[mismatch]));
}

// Use field positions or the recognizer's left-to-right groups. The prompt
// must never be used to split strokes or promote a rejected prediction.
export function characterReview(
  expected: readonly string[],
  result: Observation,
  grade: ReturnType<typeof evaluateWord>,
  boxes: boolean
) {
  const { segments } = result;
  const paired: (Unit | undefined)[] = [];
  const global = feedback(result, grade, boxes ? 'guided' : 'freehand').reason;
  const separate =
    !result.reasons.length && segments.every((s) => s.kind === 'character-body' || s.kind === 'stroke-body');
  if (boxes) {
    for (const segment of segments) if (segment.field !== undefined) paired[segment.field] = segment;
  } else if (separate && segments.length === expected.length) {
    paired.push(...segments);
  } else if (separate && segments.length) {
    // A rejected glyph prevents grading the word, but its ink still has a
    // position. Align only validated labels, never the model's guesses.
    // Reverse the tie break so an unfinished line fills from the left.
    const edits = align(
      [...expected].reverse(),
      segments.map(unit => unit.validatedToken ?? '?').reverse()
    ).edits.reverse();
    let index = 0;
    for (const edit of edits) {
      const unit = edit.actual ? segments[index++] : undefined;
      if (edit.expected) paired.push(unit);
    }
  }
  // Only use a single page preview when stroke ownership is disputed.
  const whole = !boxes && !paired.length;
  const unconfirmed = !boxes && grade.status === 'uncertain' && segments.length === expected.length &&
    expected.every((id, i) => paired[i]?.validatedToken === id && !paired[i]?.reason);
  const review = expected.map((id, i) => {
    const unit = paired[i];
    const actual = unit?.validatedToken;
    const matched = !whole && !unconfirmed && !unit?.reason && actual === id;
    const reason: Reason = whole || unconfirmed
      ? global
      : !unit
        ? boxes
          ? global
          : 'missing'
        : unit.reason
          ? issue(unit.reason)
          : matched
            ? 'correct'
            : actual
              ? global === 'order'
                ? 'order'
                : substitution(id, actual)
              : 'unclear';
    const prediction =
      matched && unit?.predictionIndex != null ? result.raw[unit.predictionIndex]?.primary : undefined;
    return {
      id,
      matched,
      reason,
      prediction,
      whole,
      strokeIds: unit?.strokeIds ?? [],
    };
  });
  if (!boxes && !whole && segments.length !== expected.length) {
    // Keep surplus ink visible and removable without shifting target slots.
    const assigned = new Set(paired);
    for (const unit of segments) {
      if (!assigned.has(unit)) review.push({
        id: unit.validatedToken ?? '', matched: false, reason: 'extra',
        prediction: undefined, whole: false, strokeIds: unit.strokeIds,
      });
    }
  }
  return review;
}
export type CharacterReview = ReturnType<typeof characterReview>;
