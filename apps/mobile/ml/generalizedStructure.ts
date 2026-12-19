// Profile F uses only captured ink. Recaptured word segments have the same evidence.
import limits from './generalizedLimits.json';
import { inkTips } from './inkTips';
import { preprocessing, similarity_policy as policy } from './bayaBundle';

const size = preprocessing.image_size;
const radius = policy.spatial.tolerance_px;

function largeHoles(ink: Uint8Array) {
  const seen = Uint8Array.from(ink, value => Number(value > policy.spatial.ink_threshold_uint8));
  const queue = new Int32Array(seen.length);
  let count = 0;
  for (let i = 0; i < seen.length; i++) {
    if (seen[i]) continue;
    queue[0] = i;
    seen[i] = 1;
    let n = 1, border = false;
    for (let j = 0; j < n; j++) {
      const p = queue[j];
      const x = p % size;
      if (!x || x === size-1 || p < size || p >= seen.length-size) border = true;
      for (const q of [p-size, p+size, x ? p-1 : -1, x < size-1 ? p+1 : -1]) {
        if (seen[q] === 0) {
          seen[q] = 1;
          queue[n++] = q;
        }
      }
    }
    if (!border && n >= radius * radius) count++;
  }
  return count;
}

export function describe(ink: Uint8Array) {
  const points: number[] = [];
  const tips = inkTips(ink, points);
  if (!points.length) throw Error('Missing skeleton');
  return {
    x: points.map(p => p % size), y: points.map(p => Math.floor(p / size)),
    ends: tips.ends.length, forks: tips.junctions.length, holes: largeHoles(ink),
  };
}

type Skeleton = ReturnType<typeof describe>;

function deviation(a: Skeleton, nearest: Float64Array) {
  let sum = 0, worst = 0;
  for (let i = 0; i < nearest.length; i++) {
    sum += nearest[i];
    let total = 0, support = 0;
    for (let j = 0; j < nearest.length; j++) {
      if (Math.abs(a.x[i]-a.x[j]) <= 2*radius && Math.abs(a.y[i]-a.y[j]) <= 2*radius) {
        total += nearest[j];
        support++;
      }
    }
    worst = Math.max(worst, total / Math.max(radius, support));
  }
  return [sum / nearest.length, worst];
}

export function compareSkeletons(a: Skeleton, b: Skeleton, dx: number, dy: number) {
  const da = new Float64Array(a.x.length).fill(Infinity);
  const db = new Float64Array(b.x.length).fill(Infinity);
  for (let i = 0; i < da.length; i++) {
    for (let j = 0; j < db.length; j++) {
      const x = a.x[i] - (b.x[j] + dx), y = a.y[i] - (b.y[j] + dy);
      const squared = x*x + y*y;
      if (squared < da[i]) da[i] = squared;
      if (squared < db[j]) db[j] = squared;
    }
  }
  const [extra, localExtra] = deviation(a, da.map(Math.sqrt));
  const [missing, localMissing] = deviation(b, db.map(Math.sqrt));
  return { extra, missing, localExtra, localMissing, endpoints: Math.abs(a.ends-b.ends),
    forks: Math.abs(a.forks-b.forks), loops: Math.abs(a.holes-b.holes) };
}

export const generalizedProfile = 'ocr_snn_ssim_generalized';
export const generalizedLimits = limits;
type Metric = keyof typeof limits;
const keys = Object.keys(limits) as Metric[];
const cached = new WeakMap<Uint8Array, Skeleton>();

export function referenceSkeleton(ink: Uint8Array) {
  let result = cached.get(ink);
  if (!result) {
    result = describe(ink);
    cached.set(ink, result);
  }
  return result;
}

// All evidence belongs to one aligned pair. Never take a separate minimum
// per metric across the reference bank when scoring a learner.
export function structuralFailures(scores: ReturnType<typeof compareSkeletons>, pair: {
  extraBranch?: boolean; missingBranch?: boolean; extraComponent?: boolean; local?: {broken: boolean};
}) {
  const failures: string[] = keys.filter(key => !(scores[key] <= limits[key]));
  if (pair.extraBranch) failures.push('extra-branch');
  if (pair.missingBranch) failures.push('missing-branch');
  if (pair.extraComponent) failures.push('extra-component');
  if (pair.local?.broken) failures.push('broken-connection');
  return failures;
}
