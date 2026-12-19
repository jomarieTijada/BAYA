import { similarity_policy as policy, preprocessing as config } from './bayaBundle';

const side = config.image_size;
const radius = policy.spatial.tolerance_px;
const offsets = [-side, 1 - side, 1, side + 1, side, side - 1, -1, -side - 1];

// Zhang-Suen thinning. Each pass decides all removals before changing the mask.
const removable = [0, 1].map(pass => Uint8Array.from({ length: 256 }, (_, mask) => {
  const ring = offsets.map((_, i) => (mask >> i) & 1);
  const count = ring.reduce((a, b) => a + b, 0);
  const runs = ring.filter((bit, i) => bit && !ring[(i + 7) % 8]).length;
  const [n, , e, , s, , w] = ring;
  const separates = pass === 0 ? n * e * s || e * s * w : n * e * w || n * s * w;
  return Number(count >= 2 && count <= 6 && runs === 1 && !separates);
}));

export function inkTips(ink: Uint8Array, centerline?: number[]) {
  const skeleton = Uint8Array.from(ink, v => Number(v > policy.spatial.ink_threshold_uint8));
  // Prepared inputs and reference templates are padded by the V4 crop.
  const points: number[] = [];
  for (let i = 0; i < skeleton.length; i++) if (skeleton[i]) points.push(i);
  let changed;
  do {
    changed = false;
    for (const table of removable) {
      const remove = [];
      for (const p of points) {
        if (!skeleton[p]) continue;
        let mask = 0;
        for (let i = 0; i < offsets.length; i++) mask |= skeleton[p + offsets[i]] << i;
        if (table[mask]) remove.push(p);
      }
      if (remove.length) changed = true;
      for (const p of remove) skeleton[p] = 0;
    }
  } while (changed);

  function neighbors(p: number) {
    const result = [];
    for (let i = 0; i < offsets.length; i++) {
      // A diagonal across an occupied corner is a shortcut, not a fork.
      if (i % 2 && (skeleton[p + offsets[i - 1]] || skeleton[p + offsets[(i + 1) % 8]])) continue;
      if (skeleton[p + offsets[i]]) result.push(p + offsets[i]);
    }
    return result;
  }

  const junctions: number[] = [];
  const ends: number[] = [];
  const branches: number[] = [];
  let attached = 0;
  for (const tip of points) {
    if (!skeleton[tip]) continue;
    centerline?.push(tip);
    let path = neighbors(tip);
    if (path.length > 2 && !junctions.some(p =>
      Math.hypot(p % side - tip % side, Math.floor(p / side) - Math.floor(tip / side)) <= radius
    )) junctions.push(tip);
    if (path.length !== 1) continue;
    ends.push(tip);
    let current = tip, extendsBeyondRadius = false;
    while (path.length === 1) {
      const previous = current;
      current = path[0];
      if (Math.hypot(current % side - tip % side, Math.floor(current / side) - Math.floor(tip / side)) > radius)
        extendsBeyondRadius = true;
      path = neighbors(current).filter(p => p !== previous);
    }
    if (path.length > 1) {
      attached++;
      if (extendsBeyondRadius) branches.push(tip);
    }
  }
  return { ends, branches, attached, junctions };
}
