import type { StrokeData } from '../../content/writingEngine';
import { validWritingCanvas } from '../../content/writingCanvasValidation';
import { standard, v8 } from '../bayaBundle';
import { BayaModelError } from '../BayaModelError';
import { counts, even, N } from './masks';

const S = 3 * N,
  F = 65536;
type Point = [number, number];
const pixel = (a: number) => Math.floor(a / F + 0.5);

// OpenCV LINE_8 thick segments have fixed-point convex sides and round
// integer caps. Draw the fractional boundary before inclusive scan fills.
function edge(buf: Uint8Array, a: Point, b: Point) {
  const alongX = Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]);
  const i = alongX ? 0 : 1,
    j = 1 - i;
  if (a[i] > b[i]) [a, b] = [b, a];
  const length = b[i] - a[i];
  const step = Math.trunc(((b[j] - a[j]) * F) / (length | 1));
  buf[pixel(b[1]) * S + pixel(b[0])] = 1;
  for (let k = 0, t = a[j]; k <= Math.floor(length / F); k++, t += step) {
    const u = pixel(a[i]) + k,
      w = pixel(t);
    buf[alongX ? w * S + u : u * S + w] = 1;
  }
}
function segment(buf: Uint8Array, [x, y]: Point, [u, v]: Point, r: number) {
  if (x === u && y === v) return;
  const scale = (F * r) / Math.hypot(u - x, v - y);
  const dx = even((v - y) * scale),
    dy = even((x - u) * scale);
  const corners: Point[] = [
    [x * F + dx, y * F + dy],
    [x * F - dx, y * F - dy],
    [u * F - dx, v * F - dy],
    [u * F + dx, v * F + dy],
  ];
  const sides = [];
  for (let k = 0; k < 4; k++) {
    let a = corners[k],
      b = corners[(k + 1) % 4];
    edge(buf, a, b);
    if (a[1] > b[1]) [a, b] = [b, a];
    const start = pixel(a[1]),
      stop = pixel(b[1]),
      h = stop - start;
    if (h) sides.push({ start, stop, x: a[0], step: Math.trunc((2 * (b[0] - a[0]) + h) / (2 * h)) });
  }
  const first = Math.min(...corners.map((p) => pixel(p[1]))),
    last = Math.max(...corners.map((p) => pixel(p[1])));
  for (let row = first; row <= last; row++) {
    let l = S,
      h = -1;
    for (const s of sides)
      if (row >= s.start && (row < s.stop || (row === last && row === s.stop))) {
        const x = pixel(s.x + (row - s.start) * s.step);
        l = Math.min(l, x);
        h = Math.max(h, x);
      }
    if (h >= l) buf.fill(1, row * S + l, row * S + h + 1);
  }
}
function draw(lines: Point[][], width: number) {
  const buf = new Uint8Array(S * S),
    ink = new Uint8Array(N * N);
  const r = Math.max(1, even((width * 3 - 1) / 2));
  for (const line of lines)
    for (let i = 0; i < line.length; i++) {
      const [x, y] = line[i];
      if (i) segment(buf, line[i - 1], line[i], r);
      for (let j = -r; j <= r; j++) {
        const half = Math.floor(Math.sqrt(r * r - j * j)),
          p = (y + j) * S + x;
        buf.fill(1, p - half, p + half + 1);
      }
    }
  for (let i = 0; i < ink.length; i++) {
    let p = 3 * ((i % N) + Math.floor(i / N) * S),
      sum = 0;
    for (let j = 0; j < 3; j++, p += S) sum += buf[p] + buf[p + 1] + buf[p + 2];
    ink[i] = Math.round((sum * 255) / 9);
  }
  return ink;
}

export function renderVector(strokes: StrokeData, geometry: { width: number; height: number }) {
  const selected = v8 ?? standard;
  if (!selected || !validWritingCanvas(strokes, geometry))
    throw new BayaModelError('INSUFFICIENT_INPUT', 'Write a visible character before checking.');
  const cfg = selected.raster;
  const physical = strokes.map((line) =>
    line.map(({ x, y }): Point => [x * geometry.width, y * geometry.height]),
  );
  const all = physical.flat(),
    xs = all.map((p) => p[0]),
    ys = all.map((p) => p[1]);
  const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const span = Math.max(bbox[2] - bbox[0], bbox[3] - bbox[1]);
  // Eligibility is checked on the original canvas before centering.
  const frame = (a: number, i: number) => (a - (bbox[i] + bbox[i + 2]) / 2) * (cfg.span / span) + 79.5;
  const framed = physical.map((line) => line.map(([x, y]): Point => [frame(x, 0), frame(y, 1)]));
  const project = (a: number) => even(even(((a + 0.5) * 3 - 0.5) * 1e8) / 1e8);
  const paths = framed.map((line) => line.map(([x, y]): Point => [project(x), project(y)]));
  const normal = draw(paths, cfg.width),
    thin = draw(paths, cfg.guard_width);
  const witness = counts(normal) !== counts(thin);
  return {
    ink: witness ? thin : normal,
    width: witness ? cfg.guard_width : cfg.width,
    witness,
    physical,
    framed,
    bbox,
  };
}
