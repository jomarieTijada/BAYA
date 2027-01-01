import { orderedParts, trace, type Point } from '../shared/features';
import { pixelsOf, skeleton } from '../shared/masks';
import type { ModifierProfile } from './settings';

type Part = ReturnType<typeof orderedParts>[number];
const difference = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const det = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];

// Use the original subpixel paths in the same 112-pixel frame as the body.
function crossed(paths: Point[][], scale: number, cy: number) {
  const short = paths.filter((line) => {
    const x = line.map((p) => p[0]),
      y = line.map((p) => p[1]);
    return (
      Math.max(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) <= 0.52 * scale &&
      y.reduce((s, v) => s + v, 0) / y.length > cy + 0.14 * scale
    );
  });
  for (let i = 0; i < short.length; i++) {
    const p = short[i],
      u = difference(p[p.length - 1], p[0]);
    for (let j = 0; j < i; j++) {
      const q = short[j],
        v = difference(q[q.length - 1], q[0]),
        d = det(u, v);
      if (Math.abs(d) < Math.max(16, 0.48 * Math.hypot(...u) * Math.hypot(...v))) continue;
      const offset = difference(q[0], p[0]);
      if ([det(offset, v) / d, det(offset, u) / d].every((t) => t > 0.08 && t < 0.92)) return true;
    }
  }
  return false;
}

export function modifier(ink: Uint8Array, paths: Point[][] = [], parts?: Part[]) {
  const [main, ...rest] =
    parts ??
    orderedParts(pixelsOf(ink,30));
  if (!main) throw Error('Empty modifier input');
  const scale = Math.max(main.w, main.h);
  let count = 0;
  let best = { tag: 'none', dx: 0, dy: 0, area: 0, span: 0, cross: 0 };
  for (const part of rest) {
    const dx = (part.x - main.x) / scale,
      dy = (part.y - main.y) / scale;
    const span = Math.max(part.w, part.h) / scale;
    if (
      part.area < 3 ||
      Math.max(part.w, part.h) > 0.61 * scale ||
      part.area > 0.63 * main.area ||
      Math.abs(dy) < 0.13
    )
      continue;
    if (++count > 1) continue; // descending area, first eligible mark wins
    const mask = new Uint8Array(ink.length);
    for (const p of part.pixels) mask[p] = 1;
    const { junctions, endpoints } = trace(skeleton(mask, 0));
    const cross = Number(junctions > 0 && endpoints >= 4 && Math.min(part.w, part.h) >= 9);
    best = {
      tag: dy < 0 ? 'above' : cross ? 'virama' : 'below',
      dx,
      dy,
      area: part.area / main.area,
      span,
      cross,
    };
  }
  const vector = crossed(paths, scale, main.y);
  if (vector && (best.tag === 'below' || best.tag === 'none'))
    Object.assign(best, { tag: 'virama', cross: 1 });
  return { ...best, count: Math.max(count, Number(vector)), vector };
}

export function modifierGate(m: ReturnType<typeof modifier>, profile: ModifierProfile, limit: number) {
  const { expected, ranges } = profile;
  if (expected === 'not_applicable') return null;
  if (m.count > 1 || (expected === 'none' && m.tag !== 'none')) return 'additional modifier';
  if (m.tag === 'none' && expected !== 'none') return 'missing modifier';
  if (m.tag !== expected || (expected === 'virama' && !m.cross)) return 'incorrect modifier';
  if (expected !== 'none') {
    if (!ranges || !Object.keys(ranges).length) return 'uncertain drawing';
    for (const [key, stat] of Object.entries(ranges)) {
      const value = m[key as keyof typeof m];
      if (typeof value !== 'number' || !(Math.abs(value - stat.median) / stat.scale <= limit))
        return 'uncertain drawing';
    }
  }
  return null;
}
