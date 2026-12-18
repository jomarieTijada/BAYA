import { preprocessing, similarity_policy } from './bayaBundle';

const size = preprocessing.image_size;
const radius = similarity_policy.spatial.tolerance_px;

function bounds(points: number[]) {
  let left = size,
    right = 0,
    top = size,
    bottom = 0;
  for (const p of points) {
    const x = p % size,
      y = Math.floor(p / size);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return { width: right - left + 1, height: bottom - top + 1 };
}

// Match by shared foreground after the normal translation. A dot or a
// separate virama must not be mistaken for a substantial broken body.
export function localDifferences(parts: number[][], references: number[][]) {
  const owners = new Int32Array(size * size);
  references.forEach((ref, i) => {
    for (const p of ref) owners[p] = i + 1;
  });
  const matched = new Set<number>();
  let broken = false,
    depthLoss = 0;
  for (const part of parts) {
    const box = bounds(part);
    if (Math.max(box.width, box.height) <= 4 * radius) continue;
    const overlap = new Int32Array(references.length + 1);
    let best = 0;
    for (const p of part) {
      const id = owners[p];
      if (id && ++overlap[id] > overlap[best]) best = id;
    }
    if (!best || overlap[best] < preprocessing.minimum_ink_pixels) continue;
    if (matched.has(best)) broken = true;
    matched.add(best);

    // A long, curved band can retain its turning points even when crushed
    // into a line. Compare its transverse depth in reference coordinates.
    const ref = bounds(references[best - 1]);
    const alongX = ref.width >= ref.height;
    const length = alongX ? ref.width : ref.height;
    const depth = alongX ? ref.height : ref.width;
    if (length >= 2 * depth && depth > 2 * radius) {
      const scale = length / (alongX ? box.width : box.height);
      depthLoss = Math.max(depthLoss, depth - scale * (alongX ? box.height : box.width));
    }
  }
  return { broken, depthLoss };
}
