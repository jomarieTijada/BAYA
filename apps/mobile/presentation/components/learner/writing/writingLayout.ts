import { layoutMetrics } from '../../../hooks/useLayoutMetrics';

/** Reserve space for the reference, writing surface and feedback before placing them side by side. */
export function getWritingLayout(width: number, height: number, fontScale = 1) {
  const { chars, inset, gap, compact, control } = layoutMetrics(width, height, fontScale);
  const available = width - 2 * inset;
  const full = chars(108) + 2 * gap;
  const minimum = chars(14) + chars(37) + chars(22) + 2 * gap;
  let columns: 1 | 2 | 3 = 1;
  if (available >= full || (width > height && available >= minimum)) columns = 3;
  else if (available >= chars(72) + gap) columns = 2;
  return { columns, compact, dense: columns === 3 && (available < full || height < control * 10) } as const;
}
