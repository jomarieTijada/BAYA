import fs from 'node:fs';

// Frozen paths and edits shared by the V4 audit and V5 browser replay.
export function* strokeCases() {
  const holdout = JSON.parse(fs.readFileSync(new URL('./fixtures/structural-holdout.json', import.meta.url)));
  for (const {sample, target, paths} of holdout) {
    const points = paths.flat();
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    const left = Math.min(...xs), top = Math.min(...ys);
    const width = Math.max(...xs) - left, height = Math.max(...ys) - top;
    const mark = coords => coords.map(([x, y]) => [left + x * width, top + y * height]);
    const variants = {original: paths};
    if (target === 'a') {
      // Anchor the two crossing edits on opposite sides of the actual body.
      const y = top + height * 0.63;
      const nearby = paths[0].filter(p => Math.abs(p[1] - y) < height * 0.06);
      const xLeft = Math.min(...nearby.map(p => p[0])), xRight = Math.max(...nearby.map(p => p[0]));
      for (const [name, x] of [['third bar', xLeft], ['right bar', xRight]]) {
        variants[name] = [...paths, [[x - width * 0.13, y], [x + width * 0.18, y + height * 0.02]]];
      }
      variants['missing bar'] = paths.slice(0, -1);
      variants['detached cross'] = [...paths, mark([[0.94, 0.65], [1.12, 0.79]]), mark([[1.11, 0.65], [0.94, 0.80]])];
    } else if (target === 'ba') {
      variants['diagonal branch'] = [...paths, mark([[0.70, 0.28], [0.98, 0.10]])];
    } else if (target === 'b') {
      variants['missing virama'] = [paths[0]];
    } else if (target === 'be_bi') {
      variants['misplaced kudlit'] = [paths[0], ...paths.slice(1).map(line => line.map(([x,y]) => [x,y + height * 1.12]))];
      variants['duplicated kudlit'] = [...paths, ...paths.slice(1).map(line => line.map(([x,y]) => [x + width * 0.26,y]))];
    }
    for (const [variant, drawing] of Object.entries(variants)) {
      const strokes = drawing.map(line => line.map(([x,y]) => ({x,y})));
      yield {target, sample, variant, strokes};
    }
  }
}
