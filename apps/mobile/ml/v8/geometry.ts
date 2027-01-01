import { describeInk, directions, type Point } from '../shared/features';
import { N } from '../shared/masks';
import type { Stats } from './settings';

const sum = (values: number[]) => values.reduce((s, x) => s + x, 0);

// The original descriptors round the sample count. V8's additional descriptors
// use a ceiling, keep the last point of a cycle and extend both endpoints.
function resample(chain: number[], scale: number) {
  const points = chain.map((p): Point => [p % N, Math.floor(p / N)]);
  const arc = [0];
  for (let i = 1; i < points.length; i++)
    arc.push(arc[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const length = arc[arc.length - 1];
  const steps = Math.ceil(length / (scale / 80));
  const sampled: Point[] = [];
  if (chain.length >= 8 && steps >= 8) {
    let j = 1;
    for (let i = 0; i <= steps; i++) {
      const t = i === steps ? length : i * (length / steps);
      while (j < arc.length - 1 && arc[j] < t) j++;
      const a = points[j - 1],
        b = points[j],
        fraction = (t - arc[j - 1]) / (arc[j] - arc[j - 1]);
      sampled.push([a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction]);
    }
  }
  return { length: length / scale, sampled };
}

export function describeV8(ink: Uint8Array, scales: number[]) {
  const { values, graph, scale, center, centerline, parts } = describeInk(ink);
  const position = (nodes: Point[], axis: 0 | 1) =>
    nodes.length ? (sum(nodes.map((p) => p[axis])) / nodes.length - (axis ? center.y : center.x)) / scale : 0;
  let branches = 0,
    short_branches = 0,
    open_chains = 0,
    reversal = 0,
    hook = 0,
    local_turn = 0;
  for (const chain of graph.paths) {
    const { length, sampled } = resample(chain, scale);
    if (length > 0.08) branches++;
    if (length > 0.04 && length <= 0.12) short_branches++;
    if (chain[0] !== chain[chain.length - 1]) open_chains++;
    if (!sampled.length) continue;
    for (const sigma of scales) {
      const { delta } = directions(sampled, false, sigma);
      let changes = 0,
        sign = 0;
      for (let i = 0; i < delta.length; i++) {
        const t = delta[i];
        if (Math.abs(t) > 0.055) {
          if (sign && Math.sign(t) !== sign) changes++;
          sign = Math.sign(t);
        }
        if (i >= 6) local_turn = Math.max(local_turn, sum(delta.slice(i - 6, i + 1).map(Math.abs)) / 7);
      }
      reversal = Math.max(reversal, changes / delta.length);
      hook = Math.max(hook, Math.abs(sum(delta.slice(0, 6))), Math.abs(sum(delta.slice(-6))));
    }
  }
  Object.assign(values, {
    branches,
    short_branches,
    open_chains,
    end_x: position(graph.ends, 0),
    end_y: position(graph.ends, 1),
    fork_x: position(graph.forks, 0),
    fork_y: position(graph.forks, 1),
    hook,
    local_turn,
    reversal,
  });
  return { values, centerline, parts };
}

export function descriptor(values: Record<string, number>, profile: Stats) {
  const entries = Object.entries(profile);
  if (!entries.length) throw Error('Missing V8 profile');
  const deviations = entries.map(([k, s]) => Math.abs(values[k] - s.median) / s.scale);
  const max = Math.max(...deviations);
  if (!Number.isFinite(max)) throw Error('Invalid V8 descriptor');
  return {
    max,
    similarity(reference: Record<string, number>) {
      const losses = entries.map(([k, s], i) => {
        const distance = Math.abs(values[k] - reference[k]) / s.scale;
        return Math.min(3, (distance + Math.min(distance, Math.max(0, deviations[i] - 1))) / 2);
      });
      return Math.exp(-sum(losses) / entries.length);
    },
  };
}
