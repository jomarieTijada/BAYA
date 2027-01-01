import { BAYA_MODEL_CONFIG } from '../bayaModelConfig';
import { BayaModelError } from '../BayaModelError';
import type { HybridOutput } from '../bayaOutputs';

let worker: Worker | undefined;
export function workerEnabled() {
  return (
    (BAYA_MODEL_CONFIG.id === 'v7a-standard' || BAYA_MODEL_CONFIG.id === 'v8') &&
    typeof window !== 'undefined' &&
    typeof Worker === 'function' &&
    process.env.EXPO_PUBLIC_BAYA_INFERENCE_WORKER === '1'
  );
}
export function stopWorker() {
  worker?.terminate();
  worker = undefined;
}
export function requestInference(input: Float32Array): Promise<HybridOutput>;
export function requestInference(): Promise<void>;
export function requestInference(input?: Float32Array): Promise<HybridOutput | void> {
  const key = BAYA_MODEL_CONFIG.cacheKey;
  return new Promise((resolve, reject) => {
    const active = (worker ??= new Worker(BAYA_MODEL_CONFIG.runtimeBaseUrl + 'inference-' + key + '.js'));
    const fail = (message: string) => {
      clearTimeout(timer);
      stopWorker();
      reject(new BayaModelError('INFERENCE_FAILED', message));
    };
    const timer = setTimeout(() => fail('Handwriting runtime timed out'), 60000);
    active.onerror = (e) => fail(e.message);
    active.onmessageerror = () => fail('Malformed worker message');
    active.onmessage = ({ data }) => {
      clearTimeout(timer);
      if (data.error || (input && !data.output)) return fail(data.error ?? 'Missing inference output');
      active.onmessage = active.onerror = active.onmessageerror = null;
      resolve(data.output);
    };
    try {
      active.postMessage({ key, input }, input ? [input.buffer] : []);
    } catch (error) {
      fail(String(error));
    }
  });
}
