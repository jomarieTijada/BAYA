import {BayaModelError} from './BayaModelError';
export type HybridOutput = {
  logits: Float32Array;
  probabilities: Float32Array;
  embedding: Float32Array;
  validityLogit?: number;
  validityProbability?: number;
};

export function softmax(logits: Float32Array): Float32Array {
  if (!logits.length || !logits.every(Number.isFinite)) throw new BayaModelError('INFERENCE_FAILED', 'Non-finite model logits.');
  const max = Math.max(...logits);
  const values = Array.from(logits, value => Math.exp(value - max));
  const sum = values.reduce((a, b) => a + b, 0);
  return Float32Array.from(values, value => value / sum);
}
