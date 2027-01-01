import { inkComponents } from './inkComponents';
import { similarity_policy as policy, preprocessing as config } from './bayaBundle';
import { localDifferences } from './localStructure';
import { generalizedProfile, type compareSkeletons } from './generalizedStructure';
import { inkTips } from './inkTips';
import { topologyProfile, type TopologyEvidence } from './v6Topology';

const size = config.image_size,
  pixels = size * size;
type Limits = typeof policy.selected_policy.spatial_limits;
export type ShapeAssessment = Limits & {
  v8?: import('./v8/decision').Evidence & { outcome: import('./v8/decision').Outcome };
  alignment?: { aspect: number; shearX: number; shearY: number; distance: number };
  spatial?: number;
  topologyScore?: number;
  curvature?: number;
  passed: boolean;
  validityProbability?: number;
  profilePassed?: boolean;
  generalized?: { scores: ReturnType<typeof compareSkeletons>; failures: string[] };
  topology?: TopologyEvidence[];
  local?: ReturnType<typeof localDifferences>;
  localConsensus?: ReturnType<typeof localDifferences> & {
    depthVotes: number;
    flattened: boolean;
    excessiveInk: boolean;
    deficientInk: boolean;
  };
  structure?: { extraBranch: boolean; missingBranch: boolean; extraComponent: boolean };
  reason: 'matched' | 'extra-ink' | 'missing-ink' | 'shape';
  vowelIssue?: 'separation' | 'upper-curve' | 'lower-wave';
  extraBranch?: boolean;
  missingBranch?: boolean;
  extraComponent?: boolean;
  attachedEnds?: number;
  referenceAttachedEnds?: number;
  isolatedExtra?: boolean;
  isolatedMissing?: boolean;
  fusion: number;
  snn: number;
  foregroundSSIM: number;
  dx: number;
  dy: number;
  referenceIndex: number;
};

function field(ink: Uint8Array) {
  if (ink.length !== pixels) throw Error('Invalid normalized image');
  const points: number[] = [];
  let sx = 0,
    sy = 0;
  const radius = policy.spatial.tolerance_px;
  // The union of closed Euclidean disks is exactly the nearest-foreground distance <= radius.
  const difference = new Int32Array(size * (size + 1));
  for (let i = 0; i < pixels; i++) {
    if (ink[i] <= policy.spatial.ink_threshold_uint8) continue;
    const x = i % size,
      y = Math.floor(i / size);
    points.push(i);
    sx += x;
    sy += y;
    for (
      let yy = Math.max(0, y - radius);
      yy <= Math.min(size - 1, y + radius);
      yy++
    ) {
      const span = Math.floor(Math.sqrt(radius ** 2 - (yy - y) ** 2)),
        row = yy * (size + 1);
      difference[row + Math.max(0, x - span)]++;
      difference[row + Math.min(size, x + span + 1)]--;
    }
  }
  if (!points.length) throw Error('Empty foreground');
  const near = new Uint8Array(pixels);
  for (let y = 0; y < size; y++) {
    let sum = 0;
    for (let x = 0; x < size; x++) {
      sum += difference[y * (size + 1) + x];
      near[y * size + x] = Number(sum > 0);
    }
  }
  return { points, near, cx: sx / points.length, cy: sy / points.length };
}
function even(v: number) {
  const base = Math.floor(v);
  return v - base === 0.5 ? base + (base % 2 !== 0 ? 1 : 0) : Math.round(v);
}
function residualSpan(points: number[]) {
  let largest = 0;
  for (const component of inkComponents(points)) {
    let left = size, top = size, right = 0, bottom = 0;
    for (const index of component) {
      const x = index % size;
      const y = Math.floor(index / size);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    largest = Math.max(largest, Math.hypot(right - left + 1, bottom - top + 1) / size);
  }
  return largest;
}

// A complete unmatched component supports a mark-specific hint only when
// some of the drawing matched. A general shape mismatch gives no such clue.
function hasIsolatedResidual(ink: number[], residual: number[]) {
  if (residual.length < config.minimum_ink_pixels || residual.length === ink.length) return false;
  const unmatched = new Set(residual);
  for (const component of inkComponents(ink)) {
    if (component.length >= config.minimum_ink_pixels && component.every(point => unmatched.has(point))) return true;
  }
  return false;
}
function significantComponents(points: number[]) {
  return Array.from(inkComponents(points)).filter(component => component.length >= config.minimum_ink_pixels);
}

function shiftedIndex(i: number, dx: number, dy: number) {
  const x = (i % size) + dx,
    y = Math.floor(i / size) + dy;
  return x >= 0 && x < size && y >= 0 && y < size ? y * size + x : -1;
}
type Field = ReturnType<typeof field>;
function align(a: Field, b: Field, originals?: [Uint8Array, Uint8Array]) {
  const bound = (v: number) =>
    Math.max(
      -policy.spatial.alignment_limit_px,
      Math.min(policy.spatial.alignment_limit_px, even(v))
    );
  const shifts = [
    [0, 0],
    [bound(a.cx - b.cx), bound(a.cy - b.cy)],
  ];
  let best;
  for (const [dx, dy] of shifts) {
    if (best && dx === 0 && dy === 0) break;
    const ref = b.points.map((i) => shiftedIndex(i, dx, dy));
    if (ref.includes(-1)) continue;
    if (originals && (dx || dy) && originals[1].some((v,i)=>v>0 && shiftedIndex(i,dx,dy)<0)) continue;
    const overlap=originals ? ref.reduce((n,p)=>n+Number(originals[0][p]>30),0) : 0;
    const extra = a.points.filter((i) => {
      const original = shiftedIndex(i, -dx, -dy);
      if (original >= 0) return !b.near[original];
      // A shifted reference disk may still cover this edge pixel.
      const x = i % size, y = Math.floor(i / size);
      return !ref.some(p => (x - p % size)**2 + (y - Math.floor(p / size))**2 <= policy.spatial.tolerance_px**2);
    });
    const missing = ref.filter((i) => !a.near[i]);
    const ef = extra.length / a.points.length,
      mf = missing.length / ref.length;
    const worst = Math.max(ef, mf),
      sum = ef + mf;
    if (!best || worst < best.worst || (worst === best.worst && (sum < best.sum || (sum === best.sum && overlap > best.overlap))))
      best = {
        dx,
        dy,
        extra,
        missing,
        ref,
        extra_fraction: ef,
        missing_fraction: mf,
        worst, overlap,
        sum,
      };
  }
  return best!;
}

const radius = policy.ssim_radius;
const kernel = Array.from({ length: 2 * radius + 1 }, (_, i) =>
  Math.exp(-((i - radius) ** 2) / (2 * policy.ssim_sigma ** 2))
);
const total = kernel.reduce((a, b) => a + b, 0);
for (let i = 0; i < kernel.length; i++) kernel[i] /= total;
// Global SSIM only reduces the radius-trimmed interior.
function blur(input: Float64Array, size: number) {
  const tmp = new Float64Array(size * size),
    out = new Float64Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = radius; x < size - radius; x++) {
      const p = y * size + x;
      let v = 0;
      for (let k = -radius; k <= radius; k++)
        v += kernel[k + radius] * input[p + k];
      tmp[p] = v;
    }
  for (let y = radius; y < size - radius; y++)
    for (let x = radius; x < size - radius; x++) {
      const p = y * size + x;
      let v = 0;
      for (let k = -radius; k <= radius; k++)
        v += kernel[k + radius] * tmp[p + k * size];
      out[p] = v;
    }
  return out;
}
export function moments(ink: Uint8Array, size = config.image_size) {
  const value = Float64Array.from(ink, (v) => v / 255);
  return { value, mean: blur(value, size), second: blur(value.map((v) => v * v), size) };
}
export function ssim(a: ReturnType<typeof moments>, ref: Uint8Array, size = config.image_size, local?: Float64Array) {
  const b = moments(ref, size),
    cross = blur(a.value.map((v, i) => v * b.value[i]), size);
  const integral = new Int32Array((size + 1) * (size + 1)),
    stride = size + 1;
  for (let y = 0; y < size; y++) {
    let row = 0;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      row += Number(
        a.value[i] > config.ink_threshold || b.value[i] > config.ink_threshold
      );
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + row;
    }
  }
  const r = (policy.ssim_region_size - 1) / 2,
    c1 = (policy.ssim_k1 * policy.ssim_data_range) ** 2,
    c2 = (policy.ssim_k2 * policy.ssim_data_range) ** 2;
  let sum = 0,
    count = 0;
  for (let y = radius; y < size - radius; y++)
    for (let x = radius; x < size - radius; x++) {
      const left = x - r,
        right = x + r + 1,
        top = y - r,
        bottom = y + r + 1;
      if (
        !(
          integral[bottom * stride + right] -
          integral[top * stride + right] -
          integral[bottom * stride + left] +
          integral[top * stride + left]
        )
      )
        continue;
      const i = y * size + x,
        m = a.mean[i],
        n = b.mean[i];
      const v =
        Math.max(0, a.second[i] - m * m) + Math.max(0, b.second[i] - n * n);
      const score =
        ((2 * m * n + c1) * (2 * (cross[i] - m * n) + c2)) /
        ((m * m + n * n + c1) * (v + c2));
      if (local) local[i] = score;
      sum += Math.min(1, Math.max(-1, score));
      count++;
    }
  // V8's lower-tail tiles also sample foreground in the border. Its frozen
  // local map uses OpenCV's default REFLECT_101 outside the image.
  if (local) {
    const reflect = (v:number) => v<0 ? -v : v<size ? v : 2*size-2-v;
    for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
      if (y>=radius && y<size-radius && x>=radius && x<size-radius) continue;
      const i=y*size+x;
      if (a.value[i]<=config.ink_threshold && b.value[i]<=config.ink_threshold) continue;
      let m=0,n=0,xx=0,yy=0,xy=0;
      for(let dy=-radius;dy<=radius;dy++) for(let dx=-radius;dx<=radius;dx++) {
        const j=reflect(y+dy)*size+reflect(x+dx), w=kernel[dy+radius]*kernel[dx+radius];
        const u=a.value[j],v=b.value[j];
        m+=w*u; n+=w*v; xx+=w*u*u; yy+=w*v*v; xy+=w*u*v;
      }
      local[i]=((2*m*n+c1)*(2*(xy-m*n)+c2))/
        ((m*m+n*n+c1)*(Math.max(0,xx-m*m)+Math.max(0,yy-n*n)+c2));
    }
  }
  if (!count) throw Error('Missing SSIM foreground');
  return sum / count;
}
export function registerPair(ink:Uint8Array, ref:Uint8Array, a:ReturnType<typeof learnerFields>) {
  const m=align(a.field,field(ref),[ink,ref]);
  const aligned=m.dx||m.dy ? ref.map((_,i)=>ref[shiftedIndex(i,-m.dx,-m.dy)]??0) : ref;

  const extra_span=residualSpan(m.extra),missing_span=residualSpan(m.missing);
  const spatial=1-(m.sum+Math.min(1,extra_span)+Math.min(1,missing_span))/4;
  return {dx:m.dx,dy:m.dy,extra_fraction:m.extra_fraction,missing_fraction:m.missing_fraction,
    extra_span,missing_span,spatial,aligned};
}

export function alignedMetrics(ink:Uint8Array, ref:Uint8Array, a:ReturnType<typeof learnerFields>) {
  const {aligned,...metrics}=registerPair(ink,ref,a);
  const raw=ssim(a.moments,aligned);
  return {...metrics,ssim_raw:raw,ssim:(1+raw)/2};
}

// Components whose existing tolerance disks touch are treated as a
// continuous region for the local comparison. Keep only the original ink.
function joinSmallGaps(components: number[][], near: Uint8Array) {
  if (components.length < 2) return components;
  const pixels: number[] = [];
  const original = new Set(components.flat());
  near.forEach((covered, i) => { if (covered) pixels.push(i); });
  return Array.from(inkComponents(pixels), region => region.filter(p => original.has(p))).filter(part => part.length);
}

export function learnerFields(ink: Uint8Array, structure = true, local = false) {
  const foreground = field(ink);
  const components = structure ? significantComponents(foreground.points) : [];
  return { field: foreground, moments: moments(ink), tips: structure ? inkTips(ink) : undefined, components,
    regions: local ? joinSmallGaps(components, foreground.near) : undefined };

}

// Read the centre of the ink in each occupied column, independent of pen
// direction, speed and how many times the writer lifted the pen.
function verticalRuns(component: number[]) {
  const sum = new Int32Array(size);
  const count = new Int32Array(size);
  for (const p of component) {
    sum[p % size] += Math.floor(p / size);
    count[p % size]++;
  }
  let low = Infinity, high = -Infinity, direction = 0, runs = 0;
  // On the 160 px V4 raster ignore one-pixel edge jitter. Measure from the
  // last extreme so a gradual rise is counted just like a sharp one.
  for (let x = 0; x < size; x++) {
    if (!count[x]) continue;
    const y = sum[x] / count[x];
    if (direction !== 1 && y - low >= 2) {
      high = y;
      direction = 1;
      runs++;
    } else if (direction !== -1 && high - y >= 2) {
      low = y;
      direction = -1;
      runs++;
    }
    low = Math.min(low, y);
    high = Math.max(high, y);
  }
  return runs;
}

// All four E/I templates have a curved upper body and a separate repeated
// lower wave. Allow either tail to be short, but a single zigzag is incomplete.
export function eiStructure(components: number[][]): ShapeAssessment['vowelIssue'] {
  if (components.length !== 2) return 'separation';
  const meanY = (part: number[]) => part.reduce((s, p) => s + Math.floor(p / size), 0) / part.length;
  const [upper, lower] = [...components].sort((a, b) => meanY(a) - meanY(b));
  if (verticalRuns(lower) < 4) return 'lower-wave';
  if (verticalRuns(upper) < 2) return 'upper-curve';
}
const referenceStructure = new WeakMap<Uint8Array, { tips: ReturnType<typeof inkTips>; componentCount: number }>();

export function compareReference(
  a: ReturnType<typeof learnerFields>,
  embedding: Float32Array,
  ref: Uint8Array,
  referenceEmbedding: readonly number[],
  referenceIndex: number,
  profile = "v4"
): ShapeAssessment {
  const m = align(a.field, field(ref));
  const aligned = ref.map((_, i) => ref[shiftedIndex(i, -m.dx, -m.dy)] ?? 0);
  const foregroundSSIM = ssim(a.moments, aligned);
  const snn = Math.max(
    0,
    Math.min(
      1,
      1 - Math.hypot(...embedding.map((v, i) => v - referenceEmbedding[i])) / 2
    )
  );
  const fusion =
    snn * policy.fusion_weights.snn +
    ((foregroundSSIM + 1) / 2) * policy.fusion_weights.foreground_ssim_mapped;
  const extra_span = residualSpan(m.extra),
    missing_span = residualSpan(m.missing);
  const lim = policy.selected_policy.spatial_limits;
  const extra =
    m.extra_fraction > lim.extra_fraction || extra_span > lim.extra_span;
  const missing =
    m.missing_fraction > lim.missing_fraction ||
    missing_span > lim.missing_span;
  const spatial = profile === 'v4' || profile === 'ocr_snn_ssim_spatial' || profile === 'ocr_validity_snn_ssim_spatial' || profile === generalizedProfile || profile === topologyProfile;
  const threshold = spatial ? policy.selected_policy.threshold : policy.validation_metrics.ocr_snn_ssim.threshold;
  const passed = fusion >= threshold && (!spatial || (!extra && !missing));
  if (profile !== 'v4' && profile !== 'ocr_snn_ssim_structure' && profile !== 'ocr_snn_ssim_local' && profile !== generalizedProfile) {
    const reason = spatial && extra !== missing ? (extra ? 'extra-ink' : 'missing-ink') : 'shape';
    return { passed, reason: passed ? 'matched' : reason, fusion, snn, foregroundSSIM,
      dx:m.dx, dy:m.dy, referenceIndex, extra_span,missing_span,
      extra_fraction:m.extra_fraction, missing_fraction:m.missing_fraction };
  }
  if (!a.tips) throw Error('Missing structural evidence');
  const isolatedExtra = !passed && hasIsolatedResidual(a.field.points, m.extra);
  const isolatedMissing = !passed && hasIsolatedResidual(m.ref, m.missing);
  let structure = referenceStructure.get(ref);
  if (!structure) {
    // Alignment only translates complete components.
    structure = { tips: inkTips(ref), componentCount: significantComponents(m.ref).length };
    referenceStructure.set(ref, structure);
  }
  let extraComponent = false;
  if (m.extra.length && a.components.length > structure.componentCount) {
    const residual = new Set(m.extra);
    extraComponent = a.components.some(component =>
      component.every(p => aligned[p] <= policy.spatial.ink_threshold_uint8) &&
      component.some(p => residual.has(p)));
  }
  const tips = structure.tips;
  // Separate marks can merge into the body when rasterized. Only use small
  // differences in junction counts when both drawings have one connected body.
  const connected = a.components.length === 1 && structure.componentCount === 1;
  const extraBranch = hasAdditionalBranch(a.tips, tips, m.extra, m.dx, m.dy, connected);
  // One tapered corner can appear as a fork. Require evidence of a repeated
  // element before treating a junction deficit as a missing branch.
  const missingBranch = connected && a.tips.junctions.length > 0 &&
    tips.junctions.length > a.tips.junctions.length && tips.attached > a.tips.attached &&
    hasUnmatchedTip(tips, a.tips, m.missing, m.dx, m.dy, 0, 0);
  return {
    ...(a.regions ? { local: localDifferences(a.regions, significantComponents(m.ref)) } : {}),
    extraBranch, missingBranch, extraComponent, attachedEnds: a.tips.attached, referenceAttachedEnds: tips.attached,
    passed,
    reason: passed ? 'matched' : 'shape',
    isolatedExtra,
    isolatedMissing,
    fusion,
    snn,
    foregroundSSIM,
    dx: m.dx,
    dy: m.dy,
    referenceIndex,
    extra_span,
    missing_span,
    extra_fraction: m.extra_fraction,
    missing_fraction: m.missing_fraction,
  };
}

type Tips = ReturnType<typeof inkTips>;

const tolerance = policy.spatial.tolerance_px;

function distance(p: number, q: number, dx: number, dy: number) {
  return Math.hypot(
    p % size - q % size - dx,
    Math.floor(p / size) - Math.floor(q / size) - dy
  );
}

// Translate both sets of tips into the learner frame used by the residuals.
function hasUnmatchedTip(
  source: Tips, other: Tips, residual: number[],
  sourceX: number, sourceY: number, otherX: number, otherY: number
) {
  return source.branches.some(tip =>
    residual.some(p => distance(p, tip, sourceX, sourceY) <= tolerance) &&
    other.ends.every(end => distance(tip, end, otherX - sourceX, otherY - sourceY) > 2 * tolerance)
  );
}

function hasAdditionalBranch(
  source: Tips, other: Tips, residual: number[], dx: number, dy: number, connected: boolean
) {
  if (!residual.length || source.attached < other.attached) return false;
  const surplus = source.attached - other.attached;
  // A crossing usually has two new ends. A short arm may disappear into the
  // body, so a distinct additional fork can corroborate a smaller surplus.
  const extraFork = connected && (
    source.junctions.length > other.junctions.length ||
    (surplus > 0 && source.junctions.some(p =>
      other.junctions.every(q => distance(p, q, dx, dy) > 2 * tolerance)
    ))
  );
  return (surplus >= 2 || extraFork) && hasUnmatchedTip(source, other, residual, 0, 0, dx, dy);
}
