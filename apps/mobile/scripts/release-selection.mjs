import { readFileSync } from 'node:fs';

// Use the verified selection unchanged on every host. Keep the export and
// offline inventory in sync with ml/shared/inferenceClient.ts.
export const activeModel = JSON.parse(readFileSync(new URL('../ml/bayaActiveModel.json', import.meta.url)));
export const workerUrl = ['v7a-standard', 'v8'].includes(activeModel.id)
  ? activeModel.runtimeBaseUrl + 'inference-' + activeModel.cacheKey + '.js'
  : null;
