import { inkComponents } from '../inkComponents';
import { N, even, pixelsOf, skeleton, holes } from './masks';

export type Point = [number, number];
const xy = (p: number): Point => [p % N, Math.floor(p / N)];
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
export function box(pixels: number[]) {
  let l = N,
    r = 0,
    t = N,
    b = 0,
    sx = 0,
    sy = 0;
  for (const p of pixels) {
    const [x, y] = xy(p);
    l = Math.min(l, x);
    r = Math.max(r, x);
    t = Math.min(t, y);
    b = Math.max(b, y);
    sx += x;
    sy += y;
  }
  return { w: r - l + 1, h: b - t + 1, x: sx / pixels.length, y: sy / pixels.length, area: pixels.length };
}

export function trace(mask: Uint8Array) {
  const graph = new Map<number, number[]>(),
    forks: number[] = [],
    paths: number[][] = [];
  const ends: number[] = [];
  for (const p of pixelsOf(mask, 0)) {
    const edges = [1, -1, N, -N, N + 1, -N - 1, -N + 1, N - 1]
      .filter((d, i) => {
        if (Math.abs(((p + d) % N) - (p % N)) > 1 || !mask[p + d]) return false;
        if (i < 4) return true;
        const vertical = Math.sign(d) * N;
        return !mask[p + vertical] && !mask[p + d - vertical];
      })
      .map((d) => p + d);
    graph.set(p, edges);
    if (edges.length >= 3) forks.push(p);
    if (edges.length === 1) ends.push(p);
  }
  const seen = new Set<number>();
  const key = (i: number, j: number) => Math.min(i, j) * N * N + Math.max(i, j);
  for (const cycle of [false, true])
    for (const [start, neighbors] of graph) {
      if ((neighbors.length === 2) !== cycle) continue;
      for (let j of neighbors) {
        if (seen.has(key(start, j))) continue;
        const chain = [start];
        let i = start;
        while (!seen.has(key(i, j))) {
          seen.add(key(i, j));
          chain.push(j);
          const edges = graph.get(j)!;
          if (edges.length !== 2 || j === start) break;
          [i, j] = [j, edges[0] === i ? edges[1] : edges[0]];
        }
        paths.push(chain);
      }
    }
  const junctions = Array.from(inkComponents(forks), box);
  return {
    paths,
    endpoints: ends.length,
    junctions: junctions.length,
    ends: ends.map(xy),
    forks: junctions.map(({ x, y }): Point => [x, y]),
  };
}

export function directions(points: Point[], closed: boolean, sigma: number) {
  const w = Array.from({ length: Math.round(4 * sigma) + 1 }, (_, j) => Math.exp(-0.5 * (j / sigma) ** 2));
  const sum = 2 * w.reduce((s, x) => s + x, 0) - 1;
  const n = points.length,
    index = (i: number) => (closed ? ((i % n) + n) % n : Math.max(0, Math.min(i, n - 1)));
  const smooth = points.map(([x, y], i) => {
    for (let j = w.length - 1; j > 0; j--) {
      const a = points[index(i - j)],
        b = points[index(i + j)];
      x += w[j] * (a[0] + b[0]);
      y += w[j] * (a[1] + b[1]);
    }
    return [x / sum, y / sum];
  });
  const theta: number[] = [],
    delta: number[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = smooth[i],
      b = smooth[(i + 1) % n];
    theta.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  for (let i = 0; i < theta.length - (closed ? 0 : 1); i++) {
    const turn = theta[(i + 1) % theta.length] - theta[i];
    delta.push(turn - 2 * Math.PI * Math.floor((turn + Math.PI) / (2 * Math.PI)));
  }
  return { theta, delta };
}

function curves(paths: number[][], scale: number) {
  const hist = Array<number>(8).fill(0),
    angles: number[] = [],
    coarse: number[] = [];
  let arc = 0,
    chord = 0,
    longest = 0,
    major_bends = 0,
    inflections = 0;
  for (const path of paths) {
    const points = path.map(xy),
      s = [0],
      last = points.length - 1;
    for (let i = 1; i <= last; i++)
      s.push(s[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const length = s[last];
    if (length < Math.max(4, 0.04 * scale)) continue;
    const closed = path[0] === path[last],
      steps = Math.max(4, even((80 * length) / scale)),
      sampled: Point[] = [];
    let j = 1;
    for (let k = 0; k <= steps - (closed ? 1 : 0); k++) {
      const t = k === steps ? length : k * (length / steps);
      while (j < last && s[j] < t) j++;
      const a = points[j - 1],
        b = points[j],
        f = (t - s[j - 1]) / (s[j] - s[j - 1]);
      sampled.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    }
    arc += length;
    longest = Math.max(longest, length);
    chord += Math.hypot(points[last][0] - points[0][0], points[last][1] - points[0][1]);
    const { theta, delta } = directions(sampled, closed, 3);
    for (const t of theta) hist[(Math.floor((t / Math.PI) * 8 + 0.5) + 8) % 8]++;
    let strong = false,
      sign = 0;
    for (const t of delta) {
      angles.push(t);
      if (!strong && Math.abs(t) > 0.09) major_bends++;
      strong = Math.abs(t) > 0.09;
    }
    for (const t of directions(sampled, closed, 5).delta) {
      coarse.push(Math.abs(t));
      if (Math.abs(t) <= 0.022) continue;
      if (sign && sign !== Math.sign(t)) inflections++;
      sign = Math.sign(t);
    }
  }
  if (!angles.length) angles.push(0);
  const mag = angles.map(Math.abs).sort((a, b) => a - b),
    q = (mag.length - 1) * 0.9,
    i = Math.floor(q);
  const positive = angles.filter((x) => x > 0.021).length / angles.length,
    negative = angles.filter((x) => x < -0.021).length / angles.length;
  const total = Math.max(
    1,
    hist.reduce((s, x) => s + x, 0),
  );
  return {
    relative_arc: arc / scale,
    longest_arc: longest / scale,
    chord_arc: chord / Math.max(1, arc),
    straight_fraction: mag.filter((x) => x <= 0.021).length / mag.length,
    curve_fraction: mag.filter((x) => x > 0.021).length / mag.length,
    mean_turn: mean(mag),
    p90_turn: mag[i] + (q - i) * (mag[Math.ceil(q)] - mag[i]),
    coarse_turn: mean(coarse),
    canonical_positive: positive,
    canonical_negative: negative,
    major_bends,
    inflections,
    ...Object.fromEntries(hist.map((count, i) => ['orientation_' + i, count / total])),
  };
}

// OpenCV's 8-connected labels visit 2x2 blocks in row-major order.
// Stable ordering matters when two marks have the same area.
export function orderedParts(points:number[]) {
  return Array.from(inkComponents(points), pixels => {
    let first = N*N;
    for (const p of pixels)
      first = Math.min(first, Math.floor(p/(2*N))*N + Math.floor((p%N)/2));
    return {...box(pixels),pixels,first};
  }).sort((a,b)=> b.area-a.area || a.first-b.first);
}

export function describeInk(ink: Uint8Array) {
  const points = pixelsOf(ink, 30);
  if (!points.length || ink.length !== N * N) throw Error('Invalid normalized image');
  const parts = orderedParts(points);
  const { w, h } = box(points),
    scale = Math.max(w, h),
    [main, mark] = parts;
  const dx = mark ? (mark.x - main.x) / scale : 0,
    dy = mark ? (mark.y - main.y) / scale : 0;
  const centerline = skeleton(ink, 30);
  const graph = trace(centerline);
  const { paths, endpoints, junctions } = graph;
  const values: Record<string, number> = {
    components: parts.length,
    holes: holes(points, parts.length),
    endpoints,
    junctions,
    mark_dx: dx,
    mark_dy: dy,
    mark_area: mark ? mark.area / main.area : 0,
    mark_span: mark ? Math.max(mark.w, mark.h) / scale : 0,
    spacing: Math.hypot(dx, dy),
    aspect: (w - h) / scale,
    ...curves(paths, scale),
  };
  return { values, graph, centerline, parts, scale, center: box(points) };
}

export function features(ink: Uint8Array) {
  return describeInk(ink).values;
}
