import { preprocessing, similarity_policy as policy } from './bayaBundle';
import { compareReference, type learnerFields, type ShapeAssessment } from './handwritingShape';
import { describeTopology, referenceTopology, topologyEvidence, topologyProfile } from './v6Topology';

const size = preprocessing.image_size;
// Only selects candidates for a second comparison. Both comparisons must
// use the original policy threshold to pass.
export const minimumCandidateFusion = policy.selected_policy.threshold - .03;
const center = (size - 1) / 2;
const maxDistance = 2.5 * policy.spatial.tolerance_px ** 2;
const shears = [[0, 0], [0, .16], [0, -.16], [.16, 0], [-.16, 0]];
type Descriptor = ReturnType<typeof describeTopology>;
type Fit = { aspect: number; shearX: number; shearY: number; distance: number };

// The search only ranks poses. Sample the centerline for speed, then verify
// the winning pose exactly once with full-resolution ink.
function sample({ skeleton: { x, y } }: Descriptor) {
  const points: [number, number][] = [];
  for (let i = 0; i < x.length; i += 3) points.push([x[i] - center, y[i] - center]);
  return points;
}

function distance(a: ReturnType<typeof sample>, b: ReturnType<typeof sample>,
  aspect: number, shearX: number, shearY: number) {
  const nearest = new Float64Array(a.length).fill(Infinity);
  let total = 0, worst = 0;
  for (const [u, v] of b) {
    const x = u * (1 + aspect) + v * shearX;
    const y = v * (1 - aspect) + u * shearY;
    let min = Infinity;
    for (let i = 0; i < a.length; i++) {
      const d = (a[i][0] - x) ** 2 + (a[i][1] - y) ** 2;
      if (d < min) min = d;
      if (d < nearest[i]) nearest[i] = d;
    }
    total += min;
    worst = Math.max(worst, min);
  }
  for (const d of nearest) {
    total += d;
    worst = Math.max(worst, d);
  }
  // Penalize a single distant tip or mark even if most of the body overlaps.
  return total / (a.length + b.length) + .15 * worst;
}

// Inverse affine sampling of a reference only. Leave learner pixels, OCR
// probabilities, validity and embedding untouched. No individual stroke moves.
function transform(template: Uint8Array, { aspect, shearX, shearY }: Fit) {
  const sx = 1 + aspect, sy = 1 - aspect;
  const det = sx * sy - shearX * shearY;
  const out = new Uint8Array(template.length);
  for (let i = 0; i < out.length; i++) {
    const x = i % size - center, y = Math.floor(i / size) - center;
    const u = center + (sy * x - shearX * y) / det;
    const v = center + (sx * y - shearY * x) / det;
    if (u < 0 || v < 0 || u >= size - 1 || v >= size - 1) continue;
    const left = Math.floor(u), top = Math.floor(v), p = top * size + left;
    const fx = u - left, fy = v - top;
    const upper = template[p] * (1 - fx) + template[p + 1] * fx;
    const lower = template[p + size] * (1 - fx) + template[p + size + 1] * fx;
    out[i] = Math.round(upper * (1 - fy) + lower * fy);
  }
  return out;
}

function compatible(a: Descriptor, b: Descriptor) {
  const ratio = a.skeleton.x.length / b.skeleton.x.length;
  return a.parts === b.parts && a.skeleton.holes === b.skeleton.holes &&
    Math.abs(a.skeleton.ends - b.skeleton.ends) <= 1 &&
    Math.abs(a.skeleton.forks - b.skeleton.forks) <= 1 && ratio >= .8 && ratio <= 1.25;
}

export function alignedMatch(
  learner: ReturnType<typeof learnerFields>, topology: Descriptor, embedding: Float32Array,
  templates: Uint8Array[], entries: { embedding: number[] }[], comparisons: ShapeAssessment[]
): ShapeAssessment | undefined {
  const points = sample(topology);
  let best: (Fit & { index: number }) | undefined;
  for (const [index, template] of templates.entries()) {
    if (!(comparisons[index].fusion >= minimumCandidateFusion)) continue;
    const reference = referenceTopology(template);
    if (!compatible(topology, reference)) continue;
    const target = sample(reference);
    for (const aspect of [0, .15, -.15]) {
      for (const [shearX, shearY] of shears) {
        const d = distance(points, target, aspect, shearX, shearY);
        if (d <= maxDistance && (!best || d < best.distance))
          best = { index, aspect, shearX, shearY, distance: d };
      }
    }
  }
  if (!best || (!best.aspect && !best.shearX && !best.shearY)) return;
  const { index, ...alignment } = best;
  const adjusted = transform(templates[index], alignment);
  const match = compareReference(learner, embedding, adjusted, entries[index].embedding, index, topologyProfile);
  if (!match.passed || !compatible(topology, referenceTopology(adjusted))) return;
  const check = topologyEvidence(topology, adjusted, match);
  if (check.failures.length) return;
  return { ...match, alignment, topology: [check] };
}
