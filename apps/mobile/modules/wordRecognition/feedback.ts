import type { evaluateWord } from './alignment';
import type { Observation } from './evidence';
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
    case 'overlapping-bodies':
    case 'wide-component':
      return 'spacing';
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
