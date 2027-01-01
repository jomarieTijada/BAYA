import { inkComponents } from '../inkComponents';
// scikit-image 0.26 Zhang deletion phases, clockwise from NW. See LICENSE.skimage.
import phases from './zhang.json';

export const N = 160;
export const offsets = [-161, -160, -159, 1, 161, 160, 159, -1];
export function even(x: number) {
  const base = Math.floor(x);
  return x - base === 0.5 ? base + (base & 1) : Math.round(x);
}
export function pixelsOf(ink: Uint8Array, threshold: number) {
  const points: number[] = [];
  for (let i = 0; i < ink.length; i++) if (ink[i] > threshold) points.push(i);
  return points;
}
export function skeleton(ink: Uint8Array, threshold: number) {
  const points = pixelsOf(ink, threshold);
  const mask = new Uint8Array(ink.length);
  for (const p of points) mask[p] = 1;
  let changed;
  do {
    changed = false;
    for (const pass of [1, 2]) {
      const remove: number[] = [];
      for (const p of points)
        if (mask[p]) {
          let index = 0;
          for (let j = 0; j < 8; j++) index |= mask[p + offsets[j]] << j;
          if (phases[index] & pass) remove.push(p);
        }
      for (const p of remove) mask[p] = 0;
      changed ||= remove.length > 0;
    }
  } while (changed);
  return mask;
}
// The canonical crop has a clear border. Count bounded 4-connected voids
// using the Euler number of the complementary 8-connected foreground.
export function holes(points: number[], components: number) {
  const mask = new Uint8Array(N * N);
  for (const p of points) mask[p] = 1;
  let edges = 0;
  for (const p of points) {
    // Incremental Euler characteristic of the union of closed pixel squares.
    const left = mask[p - 1],
      up = mask[p - N];
    edges += 1 - left - up + left * up;
    if (!up && !left && mask[p - N - 1]) edges--;
    if (!up && mask[p - N + 1]) edges--;
  }
  return components - edges;
}
export function counts(ink: Uint8Array) {
  const points = pixelsOf(ink, 100);
  const n = Array.from(inkComponents(points)).length;
  return [n, holes(points, n)].join(',');
}
function graph(ink: Uint8Array) {
  const center = skeleton(ink, 100);
  const forks: number[] = [];
  let ends = 0;
  for (const i of pixelsOf(center, 0)) {
    const degree = offsets.reduce((sum, d) => sum + center[i + d], 0);
    if (degree === 1) ends++;
    if (degree >= 3) forks.push(i);
  }
  return { center, signature: [counts(ink), ends, Array.from(inkComponents(forks)).length].join(',') };
}
export function rasterWidth(ink: Uint8Array, width: number) {
  const { center, signature } = graph(ink);
  if (!center.some(Boolean)) return ink;
  // OpenCV DIST_L2, mask size 5. Only distances inside the ramp contribute.
  const result = new Uint8Array(ink.length);
  const radius = width / 2 + 0.5;
  const stamps = [];
  for (let y = -Math.floor(radius); y <= radius; y++)
    for (let x = -Math.floor(radius); x <= radius; x++) {
      const a = Math.max(Math.abs(x), Math.abs(y)),
        b = Math.min(Math.abs(x), Math.abs(y));
      const knight = Math.min(a - b, b);
      const dist = knight * 2.1969 + (b - knight) * 1.4 + (a - b - knight);
      const value = even(255 * Math.min(1, radius - dist));
      if (value > 0) stamps.push({ offset: y * N + x, value });
    }
  for (const p of pixelsOf(center, 0))
    for (const { offset, value } of stamps) result[p + offset] = Math.max(result[p + offset], value);
  return graph(result).signature === signature ? result : ink;
}
