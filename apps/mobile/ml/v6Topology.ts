import { preprocessing, similarity_policy } from './bayaBundle';
import { describe, compareSkeletons } from './generalizedStructure';
import { inkComponents } from './inkComponents';
import limits from './v6TopologyLimits.json';

export const topologyProfile = 'ocr_validity_snn_ssim_spatial_topology';
export const topologyLimits = limits;
const size = preprocessing.image_size;
const radius = similarity_policy.spatial.tolerance_px;

// Count ink regions at two scales. Dilation is only used for connectivity,
// never for inference, normalization, SSIM or measuring foreground residuals.
export function describeTopology(ink: Uint8Array) {
  const points: number[] = [];
  ink.forEach((value, i) => {
    if (value > similarity_policy.spatial.ink_threshold_uint8) points.push(i);
  });
  const parts = Array.from(inkComponents(points)).filter(p => p.length >= preprocessing.minimum_ink_pixels);
  let regions = parts.length;
  if (regions > 1) {
    const mask = new Uint8Array(ink.length);
    const r = Math.floor(radius / 2);
    for (const part of parts) for (const p of part) {
      const x = p % size, y = Math.floor(p / size);
      for (let j = Math.max(0, y-r); j <= Math.min(size-1, y+r); j++) {
        mask.fill(1, j*size + Math.max(0, x-r), j*size + Math.min(size, x+r+1));
      }
    }
    const expanded: number[] = [];
    mask.forEach((v, i) => { if (v) expanded.push(i); });
    regions = Array.from(inkComponents(expanded)).length;
  }
  return { skeleton: describe(ink), regions, parts: parts.length };
}

type Descriptor = ReturnType<typeof describeTopology>;
const references = new WeakMap<Uint8Array, Descriptor>();
export function referenceTopology(template: Uint8Array) {
  let b = references.get(template);
  if (!b) {
    b = describeTopology(template);
    references.set(template, b);
  }
  return b;
}
export function topologyEvidence(a: Descriptor, template: Uint8Array,
  pair: { dx: number; dy: number; referenceIndex: number }) {
  const b = referenceTopology(template);
  const { endpoints, forks, localExtra, localMissing } =
    compareSkeletons(a.skeleton, b.skeleton, pair.dx, pair.dy);
  // A small gap is only suspicious if it coincides with substantial loss
  // of centerline. Legitimate detached marks are present on both sides.
  const interrupted = a.parts > b.parts || a.skeleton.holes < b.skeleton.holes;
  const scores = {
    endpoints, forks, localExtra, localMissing,
    components: a.regions - b.parts,
    extraHoles: a.skeleton.holes - b.skeleton.holes,
    interruptedFraction: interrupted
      ? Math.max(0, b.skeleton.x.length - a.skeleton.x.length) / b.skeleton.x.length : 0,
  };
  const failures = topologyFailures(scores);
  return { referenceIndex: pair.referenceIndex, scores, failures };
}
export function topologyFailures(scores: Record<keyof typeof limits, number>) {
  return (Object.keys(limits) as (keyof typeof limits)[])
    .filter(k => !Number.isFinite(scores[k]) || scores[k] > limits[k]);
}
export type TopologyEvidence = ReturnType<typeof topologyEvidence>;
