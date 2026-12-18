import fs from 'node:fs';
const { base_modifier_mapping: marks } = JSON.parse(
  fs.readFileSync('apps/mobile/public/assets/models/baybayin/v5-hybrid/labels.json')
);
// Two disjoint training sessions, one drawing per target. Reuse the exact
// same controls on every profile. Edited negatives are stress proxies.
export function* stressCases(rows) {
  for (const row of rows) {
    const strokes = row.strokes.map((line) =>
      line.map(({ x, y }) => ({ x: 0.12 + 0.76 * x, y: 0.12 + 0.76 * y }))
    );
    const length = (line) =>
      line.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - line[i].x, p.y - line[i].y), 0);
    const body = strokes.reduce((a, b) => (length(a) > length(b) ? a : b));
    const edited = (replacement) => strokes.flatMap((line) => (line === body ? replacement : [line]));
    const span = (a, axis) => Math.max(...a.map((p) => p[axis])) - Math.min(...a.map((p) => p[axis]));
    const extent = Math.max(span(strokes.flat(), 'x'), span(strokes.flat(), 'y'));
    const i = Math.floor(body.length / 2),
      { x, y } = body[i];
    const make = (variant, paths) => ({ ...row, variant, strokes: paths });
    yield make('original', row.strokes);
    yield make(
      'variation',
      strokes
        .slice()
        .reverse()
        .map((line) =>
          line
            .slice()
            .reverse()
            .map((p) => ({
              x: 0.53 + 0.996 * (p.x - 0.5) - 0.087 * (p.y - 0.5),
              y: 0.48 + 0.087 * (p.x - 0.5) + 0.996 * (p.y - 0.5),
            }))
        )
    );
    // Remove a continuous interval about an interior point. Keep both ends.
    for (const [variant, radius] of [
      ['touch-gap', 0.05],
      ['cut', 0.16],
    ]) {
      let lo = i,
        hi = i;
      const inside = (p) => Math.hypot(p.x - x, p.y - y) < radius * extent;
      while (lo > 0 && inside(body[lo])) lo--;
      while (hi < body.length - 1 && inside(body[hi])) hi++;
      if (lo > 0 && hi < body.length - 1) {
        const limit = (p) => {
          const ratio = (radius * extent) / Math.hypot(p.x - x, p.y - y);
          return { x: x + (p.x - x) * ratio, y: y + (p.y - y) * ratio };
        };
        yield make(
          variant,
          edited([
            [...body.slice(0, lo + 1), limit(body[lo])],
            [limit(body[hi]), ...body.slice(hi)],
          ])
        );
      }
    }
    yield make('crossing', [
      ...strokes,
      [
        { x: x - 0.1, y: y - 0.08 },
        { x: x + 0.1, y: y + 0.08 },
      ],
    ]);
    yield make('truncated', edited([body.slice(0, Math.ceil(body.length * 0.6))]));
    // Collapse the shorter axis of an elongated path while retaining its bends.
    for (const line of strokes) {
      const w = span(line, 'x'),
        h = span(line, 'y');
      if (Math.max(w, h) < extent * 0.5 || Math.max(w, h) < 2 * Math.min(w, h)) continue;
      const axis = w > h ? 'y' : 'x';
      const center = line.reduce((s, p) => s + p[axis], 0) / line.length;
      yield make(
        'flat',
        strokes.map((l) =>
          l === line ? line.map((p) => ({ ...p, [axis]: center + 0.2 * (p[axis] - center) })) : l
        )
      );
    }
    if (strokes.length > 1 && ['above', 'below'].includes(marks[row.target][1])) {
      const mark = strokes.reduce((a, b) => (length(a) < length(b) ? a : b));
      const lo = Math.min(...body.map((p) => p.y)),
        hi = Math.max(...body.map((p) => p.y));
      if (mark.every((p) => p.y < lo) || mark.every((p) => p.y > hi)) {
        const moved = mark.map((p) => ({ ...p, y: lo + hi - p.y }));
        if (moved.every((p) => p.y > 0 && p.y < 1))
          yield make(
            'misplaced',
            strokes.map((l) => (l === mark ? moved : l))
          );
      }
    }
  }
}

// Two further training sessions. The two-band vowel and the HA family
// have long, arcing ink regions in their references. Include all five
// attempts and shorten the transverse excursion at two severities.
export function* curveCases(rows) {
  for (const row of rows) {
    if (row.target !== 'e_i' && marks[row.target][0] !== 'h') continue;
    yield { ...row, variant: 'curve-original' };
    const lines = row.strokes.map((l) => l.map((p) => ({ x: 0.2 + 0.6 * p.x, y: 0.2 + 0.6 * p.y })));
    const range = (l) => Math.max(...l.map((p) => p.x)) - Math.min(...l.map((p) => p.x));
    const width = Math.max(...lines.map(range));
    for (const line of lines) {
      if (range(line) < width / 2) continue;
      const mid = line.reduce((v, p) => v + p.y, 0) / line.length;
      for (const factor of [0.2, 0.4]) {
        const strokes = lines.map((l) =>
          l === line ? l.map((p) => ({ x: p.x, y: mid + factor * (p.y - mid) })) : l
        );
        yield { ...row, variant: 'compressed-' + factor, strokes };
      }
    }
  }
}
