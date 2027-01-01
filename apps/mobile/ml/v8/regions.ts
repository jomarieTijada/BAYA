import { learnerFields, moments, registerPair, ssim } from '../handwritingShape';
import { N, pixelsOf } from '../shared/masks';
import type { describeV8 } from './geometry';
import type { V8Config } from './settings';

type Shape = ReturnType<typeof describeV8>;
const stride = N + 4;
const mean = (values: number[]) => values.reduce((s, x) => s + x, 0) / values.length;
function quantile(values: number[], fraction: number) {
  values.sort((a, b) => a - b);
  const p = (values.length - 1) * fraction,
    i = Math.floor(p);
  return values[i] + (p - i) * (values[Math.ceil(p)] - values[i]);
}

// OpenCV DIST_L2 with a 5x5 mask uses these three costs, including knight moves.
// The padded frame stops propagation between opposite edges.
function distanceMap(mask: Uint8Array, threshold: number) {
  const map = new Float32Array(stride * stride).fill(Infinity);
  const diagonal = Math.fround(1.4),
    knight = Math.fround(2.1969);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) if (mask[y * N + x] > threshold) map[(y + 2) * stride + x + 2] = 0;
  for (const dir of [1, -1]) {
    const r = dir * stride;
    for (let y = 0; y < N; y++) {
      let p = dir === 1 ? (y + 2) * stride + 2 : (N + 1 - y) * stride + N + 1;
      for (let x = 0; x < N; x++, p += dir) {
        if (!map[p]) continue;
        map[p] = Math.min(
          map[p],
          1 + Math.min(map[p - dir], map[p - r]),
          diagonal + Math.min(map[p - r - 1], map[p - r + 1]),
          knight + Math.min(map[p - r - 2], map[p - r + 2], map[p - 2 * r - 1], map[p - 2 * r + 1]),
        );
      }
    }
  }
  return map;
}

function distances(points: number[], map: Float32Array) {
  return points.length ? points.map((i) => map[(Math.floor(i / N) + 2) * stride + 2 + (i % N)]) : [160];
}

function half(ink: Uint8Array) {
  const result = new Uint8Array((N * N) / 4);
  for (let i = 0; i < result.length; i++) {
    const p = 2 * (i % (N / 2)) + 2 * N * Math.floor(i / (N / 2));
    result[i] = (ink[p] + ink[p + 1] + ink[p + N] + ink[p + N + 1] + 2) >> 2;
  }
  return result;
}

function regionScore(local: Float64Array, points: number[], fallback: number) {
  if (!points.length) return fallback;
  const support = new Uint8Array(N * N);
  for (const p of points) {
    const x = p % N,
      y = Math.floor(p / N);
    for (let row = Math.max(5, y - 5); row <= Math.min(N - 6, y + 5); row++)
      support.fill(1, row * N + Math.max(5, x - 5), row * N + Math.min(N - 5, x + 6));
  }
  let sum = 0,
    count = 0;
  for (let p = 0; p < support.length; p++)
    if (support[p]) {
      sum += local[p];
      count++;
    }
  return count ? (1 + sum / count) / 2 : fallback;
}

// Share learner fields across its four pairs. Never cache a learner across calls.
export function regions(ink: Uint8Array, a: Shape, config: V8Config['config']) {
  const fields = learnerFields(ink, false),
    small = moments(half(ink), N / 2);
  const skeleton = pixelsOf(a.centerline, 0);
  const toA = distanceMap(ink, config.ink_threshold),
    toSk = distanceMap(a.centerline, 0);
  const [height, width] = config.tiles;
  return (reference: Uint8Array, b: Shape) => {
    const { aligned, ...metrics } = registerPair(ink, reference, fields);
    const offset = metrics.dx + N * metrics.dy;
    const local = new Float64Array(N * N);
    const raw = ssim(fields.moments, aligned, N, local);
    const mapped = (1 + raw) / 2;
    const markMask = new Uint8Array(N * N);
    for (const part of a.parts.slice(1)) for (const p of part.pixels) markMask[p] = 1;
    for (const part of b.parts.slice(1)) for (const p of part.pixels) markMask[p + offset] = 1;
    const marks: number[] = [],
      body: number[] = [],
      tiles: number[] = [];
    for (let y = 0; y < N; y += height)
      for (let x = 0; x < N; x += width) {
        let sum = 0,
          count = 0;
        for (let j = y; j < y + height; j++)
          for (let i = j * N + x; i < j * N + x + width; i++) {
            if (ink[i] <= config.ink_threshold && aligned[i] <= config.ink_threshold) continue;
            (markMask[i] ? marks : body).push(i);
            sum += local[i];
            count++;
          }
        if (count >= 10) tiles.push(sum / count);
      }
    const shiftedSkeleton = new Uint8Array(N * N);
    const refPoints = pixelsOf(b.centerline, 0).map((p) => p + offset);
    for (const p of refPoints) shiftedSkeleton[p] = 1;
    const p = distances(skeleton, distanceMap(shiftedSkeleton, 0)),
      q = distances(refPoints, toSk);
    const near = (from: number[], map: Float32Array) =>
      mean(distances(from, map).map((d) => Math.exp(-d / 7)));
    return {
      ...metrics,
      ssim: mapped,
      local: (1 + (tiles.length ? quantile(tiles, config.local_quantile) : raw)) / 2,
      body: regionScore(local, body, mapped),
      mark: regionScore(local, marks, mapped),
      multiscale: (2 + raw + ssim(small, half(aligned), N / 2)) / 4,
      chamfer: Math.exp(-(mean(p) + mean(q)) / 16),
      centerline: Math.exp(
        -Math.max(quantile(p, config.centerline_quantile), quantile(q, config.centerline_quantile)) / 15,
      ),
      distance:
        (near(fields.field.points, distanceMap(aligned, config.ink_threshold)) +
          near(pixelsOf(aligned, config.ink_threshold), toA)) /
        2,
    };
  };
}
