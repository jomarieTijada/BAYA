import { assignStrokes, cropGroup, segment } from '../segmentation';
import { preprocessBayaImageWithTransform } from '../../../ml/bayaPreprocessing';
function raster(boxes: number[][]) {
  const width = 80,
    height = 30,
    data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [left, top, w, h] of boxes)
    for (let y = top; y < top + h; y++)
      for (let x = left; x < left + w; x++) data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
  return { width, height, data };
}
test.each(['centroid', 'projection', 'hybrid', 'refined'] as const)(
  '%s groups upper and lower marks in order',
  (method) => {
    const img = raster([
      [7, 8, 13, 14],
      [11, 3, 3, 2],
      [31, 8, 9, 12],
      [34, 23, 3, 3],
      [51, 9, 12, 14],
    ]);
    const result = segment(img, method);
    expect(result.groups.map((g) => g.members.length)).toEqual([2, 2, 1]);
    expect(result.reasons).toEqual([]);
    expect(cropGroup(img, result, 0).data.filter((v, i) => i % 4 === 0 && v === 0)).toHaveLength(188);
  }
);
test('one-column and one-pixel orphans remain visible, attached single-pixel kudlit is preserved', () => {
  const r = segment(
    raster([
      [6, 8, 15, 13],
      [12, 4, 1, 1],
      [45, 4, 1, 16],
      [57, 24, 1, 1],
    ]),
    'refined'
  );
  expect(r.groups.map((g) => g.kind)).toEqual(['character-body', 'degenerate-crop', 'degenerate-crop']);
  expect(r.groups[0].members).toHaveLength(2);
  expect(r.reasons).toContain('degenerate-crop');
});
test('shallow horizontal overlap between disjoint full-sized bodies does not merge them', () => {
  const image = raster([
    [4, 4, 5, 16],
    [4, 4, 14, 3],
    [17, 11, 14, 3],
    [27, 11, 4, 16],
  ]);
  expect(segment(image, 'projection').groups).toHaveLength(1);
  expect(segment(image, 'refined').groups).toHaveLength(2);
});
test('unassigned ink survives segmentation and touching ink is not forced apart', () => {
  expect(segment(raster([]), 'centroid').reasons).toContain('empty');
  expect(
    segment(
      raster([
        [2, 6, 15, 9],
        [32, 1, 1, 1],
      ]),
      'centroid'
    ).reasons
  ).toContain('isolated-mark');
  const joined = segment(
    raster([
      [2, 6, 30, 9],
      [30, 6, 13, 8],
    ]),
    'centroid'
  );
  expect(joined.groups).toHaveLength(1);
  expect(joined.reasons).toContain('wide-component');
});
test('an isolated body and lower mark produce the same input tensor inside a word', () => {
  const bodyAndMark = [
    [7, 8, 13, 14],
    [11, 24, 3, 2],
  ];
  const standalone = raster(bodyAndMark);
  const image = raster([...bodyAndMark, [46, 6, 14, 18]]);
  const groups = segment(image, 'projection');
  const actual = preprocessBayaImageWithTransform(cropGroup(image, groups, 0)).imageData;
  const expected = preprocessBayaImageWithTransform(standalone).imageData;
  expect(actual.length).toBe(expected.length);
  expect(actual.every((v, i) => v === expected[i])).toBe(true);
});

const point = (x: number, y: number) => ({ x: (x + 0.5) / 80, y: (y + 0.5) / 30 });
test('late stationary dots remain with their left body regardless of pen order', () => {
  const img = raster([
    [5, 8, 15, 16],
    [35, 8, 16, 16],
    [11, 3, 2, 2],
  ]);
  const strokes = [
    [point(35, 8), point(50, 23)],
    [point(5, 8), point(19, 23)],
    [point(11, 3), point(11, 3)],
  ];
  const r = assignStrokes(img, segment(img, 'refined'), strokes);
  expect(r.groups.map((g) => g.strokeIds)).toEqual([[1, 2], [0]]);
  expect(r.reasons).toEqual([]);
});
test('crossing an empty gap is unresolved and unowned components are retained', () => {
  const img = raster([
    [5, 8, 15, 16],
    [35, 8, 16, 16],
    [11, 3, 2, 2],
  ]);
  const r = assignStrokes(img, segment(img, 'refined'), [[point(6, 10), point(44, 10)]]);
  expect(r.unresolved).toEqual([0]);
  expect(r.reasons).toContain('ambiguous-ownership');
  expect(r.groups.flatMap((g) => g.members)).toHaveLength(3);
});
test('touching pen edges with disjoint paths keep independent bodies', () => {
  const img = raster([[3, 5, 32, 20]]);
  const r = assignStrokes(img, segment(img, 'refined'), [
    [point(4, 6), point(17, 23)],
    [point(19, 6), point(33, 23)],
  ]);
  expect(r.groups.map((g) => g.strokeIds)).toEqual([[0], [1]]);
  expect(r.reasons).toEqual([]);
});
test('a dot between two plausible owners is not silently resolved', () => {
  const img = raster([
    [3, 10, 20, 16],
    [27, 10, 20, 16],
    [24, 5, 2, 2],
  ]);
  const segmented = segment(img, 'refined');
  expect(segmented.reasons).toContain('ambiguous-mark');
  const r = assignStrokes(img, segmented, [[point(10, 12)], [point(33, 12)], [point(25, 5)]]);
  expect(r.unresolved).toEqual([2]);
  expect(r.groups.flatMap((g) => g.strokeIds)).toEqual([0, 1]);
});

test('a detached side stroke within one pen stays in the crop with its only owner', () => {
  const im = raster([
    [3, 8, 6, 6],
    [10, 6, 18, 20],
    [45, 6, 18, 20],
  ]);
  const lines = [
    [point(3, 8), point(8, 13)],
    [point(10, 6), point(27, 25)],
    [point(45, 6), point(62, 25)],
  ];
  const r = assignStrokes(im, segment(im, 'refined'), lines);
  expect(r.groups.map((g) => [...g.strokeIds].sort())).toEqual([[0, 1], [2]]);
  expect(r.groups[0].box.left).toBe(3);
  expect(r.reasons).toEqual([]);
});
test('a shallow detached arm is not a second body just because its entire height overlaps', () => {
  const im = raster([[4, 5, 32, 20]]);
  const lines = [
    [point(4, 5), point(17, 24)],
    [point(18, 9), point(35, 13)],
  ];
  const r = assignStrokes(im, segment(im, 'refined'), lines);
  expect(r.groups.map((g) => g.strokeIds)).toEqual([[0, 1]]);
});
test('a shared centreline column preserves both groups but asks for spacing', () => {
  const im = raster([[4, 5, 32, 20]]);
  const r = assignStrokes(im, segment(im, 'refined'), [
    [point(4, 6), point(19, 23)],
    [point(19, 6), point(35, 23)],
  ]);
  expect(r.groups.map((g) => g.strokeIds)).toEqual([[0], [1]]);
  expect(r.reasons).toContain('overlapping-bodies');
});
test('a short detached stroke equidistant between two bodies is never assigned by target', () => {
  const im = raster([
    [3, 6, 18, 20],
    [22, 8, 6, 6],
    [29, 6, 18, 20],
  ]);
  const lines = [
    [point(3, 6), point(20, 25)],
    [point(22, 8), point(27, 13)],
    [point(29, 6), point(46, 25)],
  ];
  const r = assignStrokes(im, segment(im, 'refined'), lines);
  expect(r.groups).toHaveLength(3);
  expect(r.reasons).toContain('ambiguous-ownership');
});

test('late stationary marks and distant lines retain distinct ownership', () => {
  const im = raster([
    [3, 9, 22, 17],
    [11, 3, 3, 3],
    [71, 4, 3, 22],
  ]);
  const r = assignStrokes(im, segment(im, 'refined'), [
    [point(4, 10), point(21, 22)],
    [point(72, 24), point(72, 5)],
    [point(12, 4), point(12, 4)],
  ]);
  expect(r.groups[0].parts).toEqual([
    expect.objectContaining({ role: 'body', strokeIds: [0] }),
    expect.objectContaining({ role: 'above', strokeIds: [2] }),
  ]);
  expect(r.groups[1]).toMatchObject({ isolatedLine: true, strokeIds: [1] });
  expect(r.unresolved).toEqual([]);
});
