import { preloadBayaModel, runHybridInference } from '../bayaModel.web';
import { BAYA_MODEL_CONFIG } from '../bayaModelConfig';

// A single caller queues submissions and owns this worker's lifetime.
self.onmessage = async ({ data }) => {
  try {
    if (data.key !== BAYA_MODEL_CONFIG.cacheKey) throw Error('Stale inference worker');
    const output = data.input ? await runHybridInference(data.input) : await preloadBayaModel();
    self.postMessage({ output });
  } catch (error) {
    self.postMessage({ error: String(error instanceof Error ? (error.cause ?? error) : error) });
  }
};
