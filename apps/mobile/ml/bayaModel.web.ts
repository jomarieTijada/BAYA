import {requestInference,stopWorker,workerEnabled} from './shared/inferenceClient';
import { loadModelBytes } from './modelAssets';
import * as liteRtRuntime from '@litertjs/core';
import type { CompiledModel, Tensor, TensorDetails } from '@litertjs/core';
import type { HybridOutput } from './bayaOutputs';
import { BayaModelError } from './BayaModelError';
import { BAYA_MODEL_CONFIG as config } from './bayaModelConfig';
import { softmax } from './bayaOutputs';

type Runtime = typeof import('@litertjs/core');
type LoadedModel = { runtime: Runtime; model: CompiledModel; backend: 'webgpu' | 'wasm'; runtimeInitializationMs: number; fallbackReason?: string };
let runtimePromise: Promise<Runtime> | null = null;
let modelPromise: Promise<LoadedModel> | null = null;
let queue: Promise<unknown> = Promise.resolve();
let creations = 0;
let runtimeInitializationMs = 0;

function exclusive<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation);
  queue = result.catch(() => undefined);
  return result;
}
function runtime(): Promise<Runtime> {
  if (!runtimePromise) runtimePromise = (async () => {
    if (typeof window === 'undefined' && typeof self === 'undefined') throw new BayaModelError('UNSUPPORTED_PLATFORM', 'BAYA recognition requires a browser.');
    const rt = liteRtRuntime;
    const started = performance.now();
    await (rt.getGlobalLiteRtPromise?.() ?? rt.loadLiteRt(config.runtimeBaseUrl));
    runtimeInitializationMs = performance.now() - started;
    return rt;
  })().catch(cause => { runtimePromise = null; throw new BayaModelError('MODEL_LOAD_FAILED', 'Could not initialize the local LiteRT runtime. Reconnect and retry.', cause); });
  return runtimePromise;
}

export function validateModelMetadata(model: Pick<CompiledModel, 'getInputDetails' | 'getOutputDetails'>): void {
  const matches = (actual: TensorDetails, expected: { name: string; dtype: string; shape: number[] }) =>
    actual.name === expected.name && actual.dtype === expected.dtype
    && Array.from(actual.shape).join(',') === expected.shape.join(',');
  const inputs = model.getInputDetails(), outputs = model.getOutputDetails();
  if (inputs.length !== 1 || !matches(inputs[0], config.logicalInputs[0]) || outputs.length !== config.outputs.length
    || !config.outputs.every(expected => outputs.some(actual => matches(actual, expected)))) {
    throw new BayaModelError('MODEL_CONTRACT_INVALID', 'LiteRT input/output metadata differs from the verified ResNet18 contract.');
  }
}
async function compile(rt: Runtime, backend: 'webgpu' | 'wasm'): Promise<LoadedModel> {
  const bytes = await loadModelBytes();
  const model = await rt.loadAndCompile(bytes, { accelerator: backend, gpuOptions: { precision: 'fp32' } });
  try { validateModelMetadata(model); } catch (error) { model.delete(); throw error; }
  creations++;
  // A partially delegated GPU graph still dispatches GPU operations. Keep
  // its requested backend so execution failures can retry on CPU alone.
  return { runtime: rt, model, backend, runtimeInitializationMs };
}
function load(): Promise<LoadedModel> {
  if (!modelPromise) modelPromise = (async () => {
    const rt = await runtime();
    // LiteRT 2.6 can report partial GPU compilation on Android and then
    // fail at the first dispatch (Asyncify unavailable). Use CPU FP32 there.
    const android = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
    if (typeof window!=='undefined' && !((config.id==='v7a-standard' || config.id==='v8') && android) && rt.isWebGPUSupported()) {
      try { return await compile(rt, 'webgpu'); }
      catch (error) {
        if (error instanceof BayaModelError) throw error;
        const loaded = await compile(rt, 'wasm');
        return { ...loaded, fallbackReason: String(error) };
      }
    }
    return compile(rt, 'wasm');
  })().catch(cause => {
    modelPromise = null;
    if (cause instanceof BayaModelError) throw cause;
    throw new BayaModelError('MODEL_LOAD_FAILED', 'Could not load the handwriting model. Reconnect and retry.', cause);
  });
  return modelPromise;
}
export function getBayaModel() { return exclusive(load); }
export function preloadBayaModel(): Promise<void> { return exclusive(async () => { if(workerEnabled())return requestInference(); await load(); }); }

async function execute(loaded: LoadedModel, data: Float32Array): Promise<HybridOutput> {
  const input = new loaded.runtime.Tensor(data, config.logicalInputs[0].shape);
  let outputs: Tensor[] = [];
  try {
    outputs = await loaded.model.run(input);

    if (outputs.length !== config.outputs.length)
      throw new BayaModelError('INFERENCE_FAILED', 'Unexpected output count.');
    const details = loaded.model.getOutputDetails();
    const heads = {} as Record<string,Float32Array>;
    for (const expected of config.outputs) {
      const index = details.findIndex(detail => detail.name === expected.name);
      const tensor = outputs[index];
      if (!tensor || tensor.dtype !== 'float32' || Array.from(tensor.shape).join(',') !== expected.shape.join(',')) {
        throw new BayaModelError('INFERENCE_FAILED', `Invalid runtime tensor for ${expected.head}.`);
      }
      const cpu = await tensor.moveTo('wasm');
      try {
        const values = cpu.toTypedArray();
        if (!(values instanceof Float32Array) || values.length !== expected.shape[1] || !values.every(Number.isFinite))
          throw new BayaModelError('INFERENCE_FAILED', 'Malformed ' + expected.head);
        heads[expected.head] = new Float32Array(values);
      }
      finally { if (!cpu.deleted) cpu.delete(); }
    }
    const embedding=heads.embedding;
    if(!embedding.every(Number.isFinite) || Math.abs(Math.hypot(...embedding)-1)>0.001)
      throw new BayaModelError('INFERENCE_FAILED','Invalid unit embedding.');
    const result = { logits: heads.class_logits, probabilities: softmax(heads.class_logits), embedding };
    if (!heads.validity_logit) return result;
    const validityLogit = heads.validity_logit[0];
    return { ...result, validityLogit, validityProbability: 1 / (1 + Math.exp(-validityLogit)) };
  } finally {
    input.delete();
    outputs.forEach(tensor => { if (tensor && !tensor.deleted) tensor.delete(); });
  }
}
// validate the input image, run model
export function runHybridInference(imageData: Float32Array): Promise<HybridOutput> {
  if (!(imageData instanceof Float32Array) || imageData.length !== 3 * 160 * 160 || !imageData.every(Number.isFinite)) {
    return Promise.reject(new BayaModelError('INVALID_INPUT', 'Expected a finite float32 [1,3,160,160] image.'));
  }
  const data = new Float32Array(imageData);
  return exclusive(async () => {
    if(workerEnabled())return requestInference(data);
    let loaded = await load();
    try {
      try { return await execute(loaded, data); }
      catch (error) {
        if (loaded.backend !== 'webgpu' || error instanceof BayaModelError) throw error;
        loaded.model.delete(); modelPromise = null;
        loaded = await compile(loaded.runtime, 'wasm');
        loaded.fallbackReason = String(error);
        modelPromise = Promise.resolve(loaded);
        return await execute(loaded, data);
      }
    } catch (cause) {
      if (!loaded.model.deleted) loaded.model.delete();
      modelPromise = null;
      if (cause instanceof BayaModelError) throw cause;
      throw new BayaModelError('INFERENCE_FAILED', 'Handwriting inference failed. Please retry.', cause);
    }
  });
}
export async function runBayaInference(imageData: Float32Array): Promise<Float32Array> {
  return (await runHybridInference(imageData)).probabilities;
}

export function disposeBayaModel(): Promise<void> {
  return exclusive(async () => {
    stopWorker();
    const pending = modelPromise; modelPromise = null;
    if (pending) { const loaded = await pending; loaded.model.delete(); }
  });
}
export async function runBayaSmokeTest() {
  if (!__DEV__) throw new BayaModelError('INFERENCE_FAILED', 'Diagnostics are development-only.');
  const first = await getBayaModel();
  const output = await runHybridInference(new Float32Array(3 * 160 * 160));
  return { modelUrl: config.modelUrl, runtimeVersion: config.runtimeVersion, executionProvider: first.backend,
    inputs: first.model.getInputDetails(), outputs: first.model.getOutputDetails(),
    probabilitySum: output.probabilities.reduce((a, b) => a + b, 0), sameSessionReused: first === await getBayaModel(), sessionCreations: creations };
}
export async function runBayaBenchmark() {
  if (!__DEV__) throw new BayaModelError('INFERENCE_FAILED', 'Diagnostics are development-only.');
  const input = new Float32Array(3 * 160 * 160), times: number[] = [];
  const start = performance.now(); const loaded = await getBayaModel(); const loadMs = performance.now() - start;
  const first = performance.now(); await runHybridInference(input); const firstInferenceMs = performance.now() - first;
  for (let i = 0; i < 60; i++) { const t = performance.now(); await runHybridInference(input); times.push(performance.now() - t); }
  times.sort((a, b) => a - b);
  return { loadMs, firstInferenceMs, medianMs: (times[29] + times[30]) / 2, p95Ms: times[56], p99Ms: times[59], timedRuns: times.length,
    executionProvider: loaded.backend, fallbackReason: loaded.fallbackReason, runtimeVersion: config.runtimeVersion };
}

export { runHybridInference as runV4Inference };
