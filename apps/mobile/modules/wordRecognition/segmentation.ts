import type { StrokeData } from '../../content/writingEngine';
import type { RgbaImage } from '../../ml/bayaPreprocessing';

export type Method = 'centroid' | 'projection' | 'hybrid' | 'refined';
// Selected on development compositions; historical projection remains a comparator.
export const previewMethod: Method = 'refined';
export type Box = { left: number; right: number; top: number; bottom: number };
type Component = Box & { id: number; area: number; cx: number; cy: number };
const width = (b: Box) => b.right - b.left + 1;
const height = (b: Box) => b.bottom - b.top + 1;
function union(a: Box, b: Box): Box {
  return {
    left: Math.min(a.left, b.left),
    right: Math.max(a.right, b.right),
    top: Math.min(a.top, b.top),
    bottom: Math.max(a.bottom, b.bottom),
  };
}

// Match the pen used on the continuous writing surface.
export function wordPenWidth(w: number, h: number) {
  return Math.max(2, Math.min(w, h) * 0.017);
}

export function foreground(data: RgbaImage['data'], k: number) {
  const luminance = 0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2];
  return ((255 - luminance) * data[k + 3]) / 255 > 30;
}

export function segment(image: RgbaImage, method: Method, strokes: StrokeData = []) {
  const { width: w, height: h, data } = image;
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 1 ||
    h < 1 ||
    w * h > 8000000 ||
    data.length !== w * h * 4
  )
    throw Error('Invalid word image');
  const labels = new Int32Array(w * h);
  for (let i = 0; i < labels.length; i++) {
    if (foreground(data, i * 4)) labels[i] = -1;
  }
  const components: Component[] = [];
  const queue = new Int32Array(w * h);
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] !== -1) continue;
    const id = components.length + 1;
    const c = { id, area: 0, left: w, right: 0, top: h, bottom: 0, cx: 0, cy: 0 };
    queue[0] = start;
    labels[start] = id;
    let end = 1;
    for (let head = 0; head < end; head++) {
      const p = queue[head],
        x = p % w,
        y = Math.floor(p / w);
      c.area++;
      c.cx += x;
      c.cy += y;
      c.left = Math.min(c.left, x);
      c.right = Math.max(c.right, x);
      c.top = Math.min(c.top, y);
      c.bottom = Math.max(c.bottom, y);
      for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
          const next = ny * w + nx;
          if (labels[next] === -1) {
            labels[next] = id;
            queue[end++] = next;
          }
        }
      }
    }
    c.cx /= c.area;
    c.cy /= c.area;
    components.push(c);
    if (components.length > 256) throw Error('Too many separate marks');
  }

  const groups: { body: Component; members: number[]; box: Box }[] = [];
  const reasons = new Set<string>();
  const disputed = new Set<number>();
  if (!components.length) reasons.add('empty');
  if (method === 'projection' || method === 'refined') {
    // Connected occupied column runs. Overlapping X intervals belong to one run.
    for (const c of [...components].sort((a, b) => a.left - b.left)) {
      const last = groups[groups.length - 1];
      // At a shallow horizontal overlap two full-sized bodies can still be disjoint ink.
      // Vertical separation is evidence for an accent and keeps the original projection join.
      const touchesBodyEdge =
        method === 'refined' &&
        last &&
        Math.min(c.bottom, last.body.bottom) - Math.max(c.top, last.body.top) + 1 >
          0.4 * Math.min(height(c), height(last.body)) &&
        Math.min(c.area, last.body.area) > 0.15 * Math.max(c.area, last.body.area) &&
        last.body.right - c.left + 1 < 0.18 * Math.min(width(c), width(last.body));
      if (!last || c.left > last.box.right + 1 || touchesBodyEdge)
        groups.push({ body: c, box: c, members: [c.id] });
      else {
        last.box = union(last.box, c);
        last.members.push(c.id);
        if (c.area > last.body.area) last.body = c;
      }
    }
  } else {
    const strokeOwners = new Map<number, Set<number>>();
    if (method === 'hybrid')
      strokes.forEach((stroke, s) => {
        for (const p of stroke) {
          const id = labels[Math.min(h - 1, Math.floor(p.y * h)) * w + Math.min(w - 1, Math.floor(p.x * w))];
          if (id > 0) {
            const owners = strokeOwners.get(id) ?? new Set<number>();
            owners.add(s);
            strokeOwners.set(id, owners);
          }
        }
      });
    for (const c of [...components].sort((a, b) => b.area - a.area)) {
      const candidates = groups
        .filter(({ body }) => {
          const margin = method === 'hybrid' ? 0.18 * width(body) : 0;
          const sameStroke = [...(strokeOwners.get(c.id) ?? [])].some((s) =>
            strokeOwners.get(body.id)?.has(s)
          );
          const verticalGap = Math.max(0, c.top - body.bottom, body.top - c.bottom);
          return (
            sameStroke ||
            (c.area < body.area * 0.55 &&
              c.cx >= body.left - margin &&
              c.cx <= body.right + margin &&
              verticalGap <= Math.max(height(body), width(body)))
          );
        })
        .sort((a, b) => Math.abs(a.body.cx - c.cx) - Math.abs(b.body.cx - c.cx));
      if (candidates.length > 1) reasons.add('ambiguous-mark');
      const owner = candidates[0];
      if (owner) {
        owner.members.push(c.id);
        owner.box = union(owner.box, c);
      } else groups.push({ body: c, box: c, members: [c.id] });
    }
  }
  // Compare with immediate neighbours, so a distant large character cannot absorb a small one.
  function nearbyArea(i: number) {
    return Math.max(groups[i].body.area, groups[i - 1]?.body.area ?? 0, groups[i + 1]?.body.area ?? 0);
  }
  if (method === 'refined') {
    const anchors = groups.filter((g, i) => g.body.area >= nearbyArea(i) * 0.12);
    for (const mark of groups.filter((g) => !anchors.includes(g))) {
      const owners = anchors.filter(({ body }) => {
        const gap = Math.max(body.top - mark.box.bottom, mark.box.top - body.bottom);
        return (
          gap > 0 &&
          gap < 0.6 * height(body) &&
          mark.body.cx >= body.left - 0.22 * width(body) &&
          mark.body.cx <= body.right + 0.22 * width(body)
        );
      });
      if (owners.length === 1) {
        const owner = owners[0];
        owner.box = union(owner.box, mark.box);
        owner.members.push(...mark.members);
        groups.splice(groups.indexOf(mark), 1);
      } else if (owners.length > 1) {
        reasons.add('ambiguous-mark');
        for (const id of mark.members) disputed.add(id);
      }
    }
  }
  // A dot can have been joined by projection before detached-mark assignment.
  if (method === 'refined')
    for (const mark of components) {
      const owners = groups.filter(({ body }) => {
        const gap = Math.max(body.top - mark.bottom, mark.top - body.bottom);
        return (
          gap > 0 &&
          gap < 0.6 * height(body) &&
          mark.area < body.area * 0.12 &&
          mark.cx >= body.left - 0.22 * width(body) &&
          mark.cx <= body.right + 0.22 * width(body)
        );
      });
      if (owners.length > 1) {
        reasons.add('ambiguous-mark');
        disputed.add(mark.id);
      }
    }
  groups.sort((a, b) => a.body.cx - b.body.cx);
  for (const [i, g] of groups.entries()) {
    if (g.body.area < nearbyArea(i) * 0.09 || g.body.area < 3) reasons.add('isolated-mark');
    if (width(g.box) > 2.4 * height(g.box)) reasons.add('wide-component');
    if (i && groups[i - 1].body.right >= g.body.left) reasons.add('overlapping-bodies');
  }
  const classified = groups.map((g, i) => {
    const degenerate = width(g.box) <= 1 || height(g.box) <= 1;
    const kind = degenerate
      ? 'degenerate-crop'
      : g.body.area < 3
        ? 'possible-noise'
        : g.body.area < nearbyArea(i) * 0.09
          ? 'ambiguous-component'
          : 'character-body';
    return { ...g, kind };
  });
  if (classified.some((g) => g.kind === 'degenerate-crop')) reasons.add('degenerate-crop');
  return { groups: classified, components, reasons: [...reasons], labels, disputed };
}

// Keep original pixel values, including anti-aliased edges, and exclude neighboring components.
export function cropGroup(image: RgbaImage, result: ReturnType<typeof segment>, i: number): RgbaImage {
  const { box, members } = result.groups[i],
    ids = new Set(members);
  const w = width(box) + 4,
    h = height(box) + 4;
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sx = box.left + x - 2,
        sy = box.top + y - 2;
      if (sx < 0 || sy < 0 || sx >= image.width || sy >= image.height) continue;
      const source = sy * image.width + sx,
        id = result.labels[source];
      if (id === 0 || ids.has(id)) data.set(image.data.subarray(4 * source, 4 * source + 4), 4 * (y * w + x));
    }
  return { width: w, height: h, data };
}

// Bind complete pen paths to raster groups. No splitting a path at a boundary.
// A foreground component without a path is unresolved even inside another group's box.
export type InkPart = {
  component: number;
  strokeIds: number[];
  role: 'body' | 'component' | 'above' | 'below' | 'unsupported' | 'disputed';
};

export function assignStrokes(image: RgbaImage, result: ReturnType<typeof segment>, strokes: StrokeData) {
  const { width: w, height: h } = image;
  const owners = new Map<number, number>();
  const seen = new Set<number>();
  const reasons = new Set(result.reasons);
  const groups = result.groups.map((g, i) => {
    for (const id of g.members) owners.set(id, i);
    return { box: g.box as Box, kind: g.kind, members: g.members, strokeIds: [] as number[] };
  });
  const unresolved: number[] = [];
  const bounds: Box[] = [];
  const componentsByStroke: Set<number>[] = [];
  for (const [id, line] of strokes.entries()) {
    const touched = new Set<number>();
    const components = new Set<number>();
    componentsByStroke.push(components);
    let valid = !!line.length;
    const box = { left: w, right: 0, top: h, bottom: 0 };
    for (let k = 0; k < line.length; k++) {
      const a = line[k - 1] ?? line[k],
        b = line[k];
      if (![b.x, b.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) {
        valid = false;
        break;
      }
      const steps = Math.max(1, Math.ceil(Math.hypot((b.x - a.x) * w, (b.y - a.y) * h)));
      for (let j = 0; j <= steps; j++) {
        const x = Math.min(w - 1, Math.floor((a.x + ((b.x - a.x) * j) / steps) * w));
        const y = Math.min(h - 1, Math.floor((a.y + ((b.y - a.y) * j) / steps) * h));
        box.left = Math.min(box.left, x);
        box.right = Math.max(box.right, x);
        box.top = Math.min(box.top, y);
        box.bottom = Math.max(box.bottom, y);
        const label = result.labels[y * w + x],
          owner = owners.get(label);
        if (owner === undefined) {
          valid = false;
          break;
        }
        seen.add(label);
        components.add(label);
        touched.add(owner);
      }
      if (!valid) break;
    }
    bounds.push(box);
    if (!valid || touched.size !== 1 || [...components].some((id) => result.disputed.has(id)))
      unresolved.push(id);
    else groups[[...touched][0]].strokeIds.push(id);
  }
  if (
    unresolved.length ||
    groups.some((g) => !g.strokeIds.length) ||
    result.components.some((c) => !seen.has(c.id))
  )
    reasons.add('ambiguous-ownership');

  // A short, detached side stroke can lie just outside a body's projection.
  // Keep it intact with a unique nearby body only when both dimensions are
  // subordinate, it overlaps the body vertically and the gap is within one pen.
  const pen = wordPenWidth(w, h);
  const attachments = new Map<(typeof groups)[number], (typeof groups)[number]>();
  for (const [i, g] of groups.entries()) {
    if (g.kind !== 'character-body' || g.strokeIds.length !== 1) continue;
    const piece = g.box;
    const candidates = [groups[i - 1], groups[i + 1]].filter((other) => {
      if (!other || other.kind !== 'character-body') return false;
      const body = other.box;
      const gap = Math.max(piece.left - body.right, body.left - piece.right) - 1;
      const overlap = Math.min(piece.bottom, body.bottom) - Math.max(piece.top, body.top) + 1;
      return (
        gap >= 0 &&
        gap <= pen &&
        width(piece) < 0.4 * width(body) &&
        height(piece) < 0.4 * height(body) &&
        overlap > 0.4 * height(piece)
      );
    });
    if (candidates.length === 1) attachments.set(g, candidates[0]);
    if (candidates.length > 1) reasons.add('ambiguous-ownership');
  }
  for (const [part, target] of attachments) {
    if (attachments.has(target)) {
      reasons.add('ambiguous-ownership');
      continue;
    }
    target.box = union(target.box, part.box);
    target.members = [...target.members, ...part.members];
    target.strokeIds.push(...part.strokeIds);
    groups.splice(groups.indexOf(part), 1);
  }
  const ordered = groups.flatMap((g) => {
    // Positive gaps between full centre-line envelopes can survive a pen-width contact.
    // Only separate vertically overlapping, body-sized bundles. Keep their original paths.
    const runs: { box: Box; strokeIds: number[] }[] = [];
    for (const id of [...g.strokeIds].sort((a, b) => bounds[a].left - bounds[b].left)) {
      const last = runs[runs.length - 1];
      if (
        !last ||
        last.box.right < bounds[id].left ||
        (last.box.right === bounds[id].left && width(last.box) > 1 && width(bounds[id]) > 1)
      )
        runs.push({ box: bounds[id], strokeIds: [id] });
      else {
        last.box = union(last.box, bounds[id]);
        last.strokeIds.push(id);
      }
    }
    if (runs.length < 2) return [g];
    const substantial = runs.every(({ box }, i) => {
      const prev = runs[i - 1]?.box;
      return (
        width(box) > 1 &&
        height(box) > 1 &&
        (!prev ||
          (Math.min(box.bottom, prev.bottom) - Math.max(box.top, prev.top) + 1 >
            0.4 * Math.max(height(box), height(prev)) &&
            Math.min(width(box) * height(box), width(prev) * height(prev)) >
              0.15 * Math.max(width(box) * height(box), width(prev) * height(prev))))
      );
    });
    if (!substantial) return [g];
    // Quantized centre-lines sharing a column have no proven gap.
    // Keep the proposed groups for diagnostics and ask for spacing.
    if (runs.some((run, i) => i > 0 && runs[i - 1].box.right >= run.box.left))
      reasons.add('overlapping-bodies');
    // Components can touch across the seam. Stroke IDs become the source of truth.
    return runs.map((run) => ({ ...run, kind: 'stroke-body', members: [] as number[] }));
  });
  const described = ordered.map((group, i) => {
    // Only intact components have pixel ownership. After a centre-line split
    // the runs share pixels and V4 must inspect their original paths instead.
    const pieces = group.members.map((id) => result.components[id - 1]).sort((a, b) => b.area - a.area);
    const [body] = pieces;
    const parts = pieces.map((part): InkPart => {
      const gap = Math.max(body.top - part.bottom, part.top - body.bottom);
      const subordinate =
        width(part) < 0.55 * width(body) &&
        height(part) < 0.55 * height(body) &&
        part.area < 0.55 * body.area;
      // The outer edges of a curved body may overhang a mark. Require
      // its centre outside the body and a separate foreground component.
      const detached = (part.cy > body.bottom || part.cy < body.top) && subordinate;
      const supported =
        gap < 0.6 * height(body) &&
        part.cx >= body.left - 0.22 * width(body) &&
        part.cx <= body.right + 0.22 * width(body);
      return {
        component: part.id,
        strokeIds: group.strokeIds.filter((id) => componentsByStroke[id].has(part.id)),
        role: result.disputed.has(part.id)
          ? 'disputed'
          : part === body
            ? 'body'
            : !detached
              ? 'component'
              : !supported
                ? 'unsupported'
                : part.cy > body.bottom
                  ? 'below'
                  : 'above',
      };
    });
    // A distant, narrow, single down/up stroke has no turn back along
    // its long axis. Preserve it for OCR and diagnostics, never as a glyph.
    const box = group.box;
    const neighbours = [ordered[i - 1], ordered[i + 1]].filter(Boolean);
    const isolated =
      group.strokeIds.length === 1 &&
      height(box) > 2.4 * width(box) &&
      neighbours.length > 0 &&
      neighbours.every(
        ({ box: other }) =>
          Math.max(box.left - other.right, other.left - box.right) - 1 > Math.max(width(other), height(other))
      );
    const path = strokes[group.strokeIds[0]];
    const travel = isolated ? path.reduce((sum, p, j) => sum + Math.abs(p.y - (path[j - 1] ?? p).y), 0) : 0;
    const line = isolated && (travel - Math.abs(path[0].y - path[path.length - 1].y)) * h <= pen;
    return { ...group, parts, isolatedLine: line };
  });
  const unresolvedBox = unresolved
    .map((id) => bounds[id])
    .filter((box) => box.left <= box.right && box.top <= box.bottom)
    .reduce<Box | undefined>((all, box) => (all ? union(all, box) : box), undefined);
  return { groups: described, unresolved, unresolvedBox, reasons: [...reasons] };
}
