import { gavinoGuides } from './gavinoGuides';

/** The 17 base letters use the same original artwork as the tracing guides. */
export const baybayinAssets = {
  a: gavinoGuides.a.source,
  e_i: gavinoGuides.e_i.source,
  o_u: gavinoGuides.o_u.source,
  ba: gavinoGuides.ba.source,
  ka: gavinoGuides.ka.source,
  da_ra: gavinoGuides.da_ra.source,
  ga: gavinoGuides.ga.source,
  ha: gavinoGuides.ha.source,
  la: gavinoGuides.la.source,
  ma: gavinoGuides.ma.source,
  na: gavinoGuides.na.source,
  nga: gavinoGuides.nga.source,
  pa: gavinoGuides.pa.source,
  sa: gavinoGuides.sa.source,
  ta: gavinoGuides.ta.source,
  wa: gavinoGuides.wa.source,
  ya: gavinoGuides.ya.source,
} as const;

export type BaybayinAssetId = keyof typeof baybayinAssets;

export function getBaybayinAsset(id: BaybayinAssetId): number {
  return baybayinAssets[id];
}
