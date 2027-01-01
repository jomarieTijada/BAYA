import { rasterWidth } from './shared/masks';
import { standard, v8, preprocessing as cfg } from './bayaBundle';
import { BayaModelError } from './BayaModelError';

export type RgbaImage = {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
};
const size = cfg.image_size;
const vector = v8 ?? standard;
//converts the canvas image drawing to a normalized ink for inference
export function preprocessBayaImageWithTransform({
  width,
  height,
  data,
}: RgbaImage) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    data.length !== width * height * 4
  )
    throw new BayaModelError('INVALID_INPUT', 'Invalid canvas dimensions.');
  const source = new Uint8Array(width * height);
  let left = width,
    right = -1,
    top = height,
    bottom = -1,
    count = 0;
  for (let i = 0; i < source.length; i++) {
    const alpha = data[i * 4 + 3] / 255;
    const channel = (c: number) =>
      Math.round(data[4 * i + c] * alpha + 255 * (1 - alpha));
    source[i] =
      255 -
      ((19595 * channel(0) + 38470 * channel(1) + 7471 * channel(2) + 32768) >>>
        16);
    if (source[i] / 255 <= cfg.ink_threshold) continue;
    const x = i % width,
      y = Math.floor(i / width);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    count++;
  }
  const empty = () =>
    new BayaModelError(
      'INSUFFICIENT_INPUT',
      'Write a visible character before checking.'
    );
  if (count < cfg.minimum_ink_pixels) throw empty();
  const side =
      cfg.crop_side_multiplier *
      Math.max(right - left + 1, bottom - top + 1, cfg.min_side_px),
    // Preserve Pillow's order of operations at fractional pixel boundaries.
    scale = vector ? 1 / (side / size) : size / side,
    step = 1 / scale;
  const offsetX = (left + right) / 2 - size / (2 * scale),
    offsetY = (top + bottom) / 2 - size / (2 * scale);
  const ink = new Uint8Array(size * size);
  count = 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sx = (x + 0.5) * step + offsetX,
        sy = (y + 0.5) * step + offsetY,
        i = y * size + x;
      if (sx >= 0 && sx < width && sy >= 0 && sy < height) {
        const px = sx - 0.5,
          py = sy - 0.5,
          bx = Math.floor(px),
          by = Math.floor(py),
          dx = px - bx,
          dy = py - by;
        const read = (xx: number, yy: number) =>
          source[
            Math.max(0, Math.min(height - 1, yy)) * width +
              Math.max(0, Math.min(width - 1, xx))
          ];
        const a = read(bx, by),
          b = read(bx, by + 1);
        const upper = a + (read(bx + 1, by) - a) * dx,
          lower = b + (read(bx + 1, by + 1) - b) * dx;
        ink[i] = Math.trunc(upper + (lower - upper) * dy);
      }
      if (ink[i] / 255 > cfg.ink_threshold) count++;
    }
  if (count < cfg.minimum_ink_pixels) throw empty();
  const normalized = vector ? rasterWidth(ink, vector.raster.width) : ink;
  return { imageData: normalizedInkTensor(normalized), ink: normalized };
}

export function normalizedInkTensor(ink: Uint8Array) {
  if (ink.length !== size * size) throw new BayaModelError('INVALID_INPUT', 'Invalid normalized ink.');
  const imageData = new Float32Array(3 * ink.length);
  for (let i = 0; i < ink.length; i++) {
    const gray = Math.fround(1 - Math.fround(ink[i] / 255));
    for (let c = 0; c < 3; c++)
      imageData[c * ink.length + i] = Math.fround(gray - cfg.rgb_mean[c]) / cfg.rgb_std[c];
  }
  return imageData;
}
