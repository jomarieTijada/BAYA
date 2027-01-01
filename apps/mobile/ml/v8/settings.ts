import type history from '../bayaQuizHistory.json';
import type { StandardConfig } from '../v7a/settings';

export type Rule = typeof history.v8Policy;
export type Stats = Record<string, { median: number; scale: number }>;
export type ModifierProfile = { expected: string; ranges: Stats | null };
export type V8Config = {
  raster: StandardConfig['raster'];
  rule: Rule;
  structural: Record<string, Stats>;
  curvature: Record<string, Stats>;
  modifiers: Record<string, ModifierProfile>;
  config: {
    ink_threshold: number;
    tiles: number[];
    modifier_z_limit: number;
    local_quantile: number;
    centerline_quantile: number;
    curvature_smoothing: number[];
  };
  temperature: number;
};
