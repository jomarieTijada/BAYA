import { fitColumns, layoutMetrics } from '../useLayoutMetrics';

it('fits the available content width without device-specific breakpoints', () => {
  for (const fontScale of [1, 1.25, 2]) {
    for (let width = 240; width < 2400; width += 37) {
      const { chars, gap, inset } = layoutMetrics(width, 375, fontScale);
      const available = width - inset * 2;
      const min = chars(27);
      const { columns, itemWidth } = fitColumns(available, min, gap, 4);
      expect(columns).toBeGreaterThanOrEqual(1);
      expect(columns).toBeLessThanOrEqual(4);
      expect(itemWidth * columns + gap * (columns - 1)).toBeCloseTo(available);
      if (columns > 1) expect(itemWidth).toBeGreaterThanOrEqual(min);
    }
  }
});
it('responds to height changes and reserves space for larger type', () => {
  const small = layoutMetrics(850, 320);
  const large = layoutMetrics(850, 1000);
  expect(small.gap).toBeLessThan(large.gap);
  expect(small.control).toBeLessThan(large.control);
  expect(small.control).toBeGreaterThanOrEqual(36);
  expect(layoutMetrics(850, 320, 2).chars(28)).toBeGreaterThan(small.chars(28));
});
it('handles an empty grid and the initial layout before measurement', () => {
  expect(fitColumns(0, 160, 8, 0)).toEqual({columns: 1, itemWidth: 0});
});
