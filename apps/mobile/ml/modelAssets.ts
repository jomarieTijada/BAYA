import { preprocessing as cfg } from './bayaBundle';
import model from './bayaActiveModel.json';
import { BAYA_MODEL_CONFIG as config } from './bayaModelConfig';

// load the model raw bytes
export async function loadModelBytes() {
  const response = await fetch(config.modelUrl, { integrity: config.modelIntegrity });
  if (!response.ok) throw new Error(`Model download failed (${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
}

const hashes: Record<string, string> = model.sha256;
const cache = new Map<string, Promise<Uint8Array>>();
async function readReference(path: string) {
  const hash = hashes[path];
  if (!hash) throw Error('Unknown model reference');
  const integrity = 'sha256-' + btoa(String.fromCharCode(...hash.match(/../g)!.map((v) => parseInt(v, 16))));
  const response = await fetch(model.labelsUrl.slice(0, -'labels.json'.length) + path, {
    integrity,
  });
  if (!response.ok) throw Error('Missing reference image');
  const bitmap = await createImageBitmap(await response.blob());
  try {
    if (bitmap.width !== cfg.image_size || bitmap.height !== cfg.image_size)
      throw Error('Invalid reference dimensions');
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw Error('Canvas unavailable');
    ctx.drawImage(bitmap, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return Uint8Array.from({ length: canvas.width * canvas.height }, (_, i) => 255 - data[i * 4]);
  } finally {
    bitmap.close();
  }
}
export function reference(path: string) {
  let promise = cache.get(path);
  if (!promise) {
    promise = readReference(path).catch((error) => {
      cache.delete(path);
      throw error;
    });
    cache.set(path, promise);
  }
  return promise;
}
