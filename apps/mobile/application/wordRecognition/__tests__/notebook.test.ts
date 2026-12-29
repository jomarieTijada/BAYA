import { lessonWords } from '../language';
import { lineField, lineHeight, lineLayout, wordGuide } from '../notebook';
import { appendTouchPoint } from '../../../content/writingEngine';
import { validWritingCanvas } from '../../../content/writingCanvasValidation';

test('all approved examples have a complete spoken and written guide', () => {
  for (const entry of lessonWords) {
    const { units, pantig } = wordGuide(entry);
    expect(units.map((u) => u.id)).toEqual(entry.tokens);
    expect(units.map((u) => u.sound).join('')).toBe(entry.word);
    expect(pantig.split(' · ').join('').toLowerCase()).toBe(entry.word);
  }
});
test.each([
  ['bata', 'BA · TA', 2],
  ['nanay', 'NA · NAY', 3],
  ['kaibigan', 'KA · I · BI · GAN', 5],
  ['dahon', 'DA · HON', 3],
] as const)('%s distinguishes pantig and grapheme count', (word, pantig, count) => {
  const entry = lessonWords.find((w) => w.word === word)!;
  expect(wordGuide(entry).pantig).toBe(pantig);
  expect(entry.tokens).toHaveLength(count);
});
test.each([
  [641, 379],
  [285, 230],
  [568, 210],
  [390, 450],
  [1024, 768],
])('every tracing example stays centered on one %i by %i canvas', (width, height) => {
  for (const { tokens } of lessonWords) {
    const { step, side, start } = lineLayout(width, height, tokens.length);
    expect(side).toBeGreaterThan(0);
    expect(side).toBeLessThan(height);
    expect(side).toBeLessThan(step);
    expect(start).toBeGreaterThanOrEqual(-0.001);
    expect(2 * start + step * tokens.length).toBeCloseTo(width);
  }
});
test('reframe retains ink near both edges, spacing, time, late taps and pen aspect', () => {
  const strokes = [
    [
      { x: 0.1, y: 0.6, t: 1 },
      { x: 0.12, y: 0.45, t: 2 },
      { x: 0.14, y: 0.65, t: 3 },
    ],
    [
      { x: 0.98, y: 0.3, t: 4 },
      { x: 0.99, y: 0.65, t: 5 },
    ],
    [{ x: 0.12, y: 0.2, t: 6 }],
  ];
  const field = lineField(strokes, { width: 780, height: 300 });
  expect(validWritingCanvas(field.strokes, field.geometry)).toBe(true);
  expect(field.strokes[2]).toHaveLength(1);
  expect(field.geometry.height).toBe(lineHeight);
  field.strokes.flat().forEach((p, i) => {
    expect((p.x - field.strokes[0][0].x) * field.geometry.width).toBeCloseTo(
      (strokes.flat()[i].x - 0.1) * ((lineHeight * 780) / 300)
    );
    expect(p.y).toBe(strokes.flat()[i].y);
    expect(p.t).toBe(i + 1);
  });
  expect(field.geometry.width * lineHeight).toBeLessThan(1100000);
});
test('a short horizontal stroke on a wide canvas is sampled at the same density as a vertical one', () => {
  const ink = [[{ x: 0.2, y: 0.2 }]];
  expect(appendTouchPoint(ink, { x: 0.2003, y: 0.2 }, 10)[0]).toHaveLength(2);
  expect(appendTouchPoint(ink, { x: 0.2, y: 0.203 }, 10)[0]).toHaveLength(2);
});
