import { gavinoGuides } from './gavinoGuides';

const sources = new Map(Object.entries(gavinoGuides).map(([id, guide]) => [id, guide.source]));
const bounds = new Map(Object.values(gavinoGuides).map(guide => [guide.source, guide.bounds]));

// Traditional D/R share one drawing for each modifier. Display aliases never
// change the selected recognition model or the identity of an answer.
for (const [alias, id] of Object.entries({ r: 'd', ra: 'da_ra', re_ri: 'de_di', ro_ru: 'do_du' } as const)) {
  sources.set(alias, gavinoGuides[id].source);
}

export function findBaybayinTracingGuide(characterId: string): number | undefined {
  return sources.get(characterId);
}

export function getBaybayinTracingGuide(characterId: string): number {
  const guide = findBaybayinTracingGuide(characterId);
  if (guide === undefined) throw new Error(`Missing Baybayin tracing guide: ${characterId}`);
  return guide;
}

/** Place the center of the entire ink box, including disconnected marks, at
 * the center of the available frame. Only transparent padding may overhang. */
export function guidePlacement(source: number, width: number, height: number) {
  const box = bounds.get(source);
  if (!box) return { x: 0, y: 0, width, height };
  const [w, h, left, top, right, bottom] = box;
  const scale = 0.84 * Math.min(width, height) / Math.max(right - left, bottom - top);
  return {
    x: (width - (left + right) * scale) / 2,
    y: (height - (top + bottom) * scale) / 2,
    width: w * scale,
    height: h * scale,
  };
}
