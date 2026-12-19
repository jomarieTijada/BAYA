import type { HybridOutput } from './bayaOutputs';
import { BayaModelError } from './BayaModelError';

// Metro resolves bayaModel.web.ts in the PWA. Native never imports the browser LiteRT runtime.
const unsupported = () => new BayaModelError(
  'UNSUPPORTED_PLATFORM',
  'BAYA recognition is currently available only in the web/PWA runtime.',
);

export async function getBayaModel(): Promise<never> {
  throw unsupported();
}

export async function preloadBayaModel(): Promise<never> {
  throw unsupported();
}

export async function runBayaInference(_imageData: Float32Array): Promise<never> {
  throw unsupported();
}

export async function runBayaSmokeTest(): Promise<never> {
  throw unsupported();
}

export async function runBayaBenchmark(): Promise<never> {
  throw unsupported();
}

export async function runHybridInference(_imageData: Float32Array): Promise<HybridOutput> {
  throw unsupported();
}
export async function disposeBayaModel(): Promise<void> {}

// Historical replay scripts use this export.
export { runHybridInference as runV4Inference };
