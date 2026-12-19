import { compareSkeletons, describe, generalizedLimits, structuralFailures } from '../generalizedStructure';

function line(x: number, height = 100) {
  const pixels = new Uint8Array(160 * 160);
  for (let y = 30; y < 30 + height; y++) pixels[y * 160 + x] = 255;
  return describe(pixels);
}

it('applies reference translation in the same direction as the spatial comparison', () => {
  const scores = compareSkeletons(line(43), line(40), 3, 0);
  expect(scores).toMatchObject({extra: 0, missing: 0, localExtra: 0, localMissing: 0});
  expect(structuralFailures(scores, {})).toEqual([]);
});

it('distinguishes missing ink from extra ink and exposes localized differences', () => {
  const long = line(80);
  const short = line(80, 60);
  const removed = compareSkeletons(short, long, 0, 0);
  const added = compareSkeletons(long, short, 0, 0);
  expect(removed.extra).toBe(0);
  expect(removed.missing).toBe(added.extra);
  expect(removed.localMissing).toBeGreaterThan(removed.missing);
  expect(structuralFailures(removed, {})).toContain('localMissing');
  expect(structuralFailures(added, {})).toContain('localExtra');
});

it('requires one reference with all checks satisfied and rejects nonfinite evidence', () => {
  const scores = {...generalizedLimits};
  const pairs = [
    structuralFailures({...scores, missing:scores.missing+1}, {}),
    structuralFailures(scores, {local:{broken:true}}),
    structuralFailures({...scores, extra:NaN}, {}),
  ];
  expect(pairs.some(failures => failures.length === 0)).toBe(false);
  expect(structuralFailures(scores, {})).toEqual([]);
  expect(structuralFailures(scores, {extraBranch:true})).toEqual(['extra-branch']);
});
