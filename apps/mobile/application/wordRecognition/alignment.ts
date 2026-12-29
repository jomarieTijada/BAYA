import { completeObservation, type Observation } from './evidence';
import { canonicalTarget } from '../../ml/bayaClassLabels';
import { token } from './language';
export type Edit = { kind: 'match' | 'substitute' | 'insert' | 'delete'; expected?: string; actual?: string };

export function align(expected: readonly string[], actual: readonly string[]) {
  const d = Array.from({ length: expected.length + 1 }, (_, i) =>
    Array.from({ length: actual.length + 1 }, (_, j) => i + j)
  );
  for (let i = 1; i <= expected.length; i++) {
    for (let j = 1; j <= actual.length; j++) {
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + Number(expected[i - 1] !== actual[j - 1])
      );
    }
  }
  let i = expected.length,
    j = actual.length;
  const distance = d[i][j];
  const edits: Edit[] = [];
  while (i || j) {
    const same = expected[i - 1] === actual[j - 1];
    if (i && j && d[i][j] === d[i - 1][j - 1] + Number(!same)) {
      edits.push({ kind: same ? 'match' : 'substitute', expected: expected[--i], actual: actual[--j] });
    } else if (i && d[i][j] === d[i - 1][j] + 1) {
      edits.push({ kind: 'delete', expected: expected[--i] });
    } else {
      edits.push({ kind: 'insert', actual: actual[--j] });
    }
  }
  return {
    distance,
    similarity: 100 * (1 - distance / Math.max(1, expected.length, actual.length)),
    edits: edits.reverse(),
  };
}

export function evaluateWord(result: Observation, accepted: readonly (readonly string[])[]) {
  if (result.status === 'technical-error') return { status: 'technical-error' as const, alignment: null };
  if (!completeObservation(result)) return { status: 'uncertain' as const, alignment: null };
  if (!accepted.length || accepted.some((seq) => !seq.length || seq.some((id) => !token(id).curriculum)))
    throw Error('Missing expected sequence');
  accepted = accepted.map(sequence => sequence.map(canonicalTarget));
  const exact = accepted.find(
    (seq) => seq.length === result.tokens.length && seq.every((id, i) => id === result.tokens[i])
  );
  if (exact) return { status: 'correct' as const, alignment: align(exact, result.tokens) };
  const alignment = accepted
    .map((sequence) => align(sequence, result.tokens))
    .reduce((a, b) => (a.distance <= b.distance ? a : b));
  return { status: 'needs-practice' as const, alignment };
}
