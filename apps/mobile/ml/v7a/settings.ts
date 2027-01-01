import type history from '../bayaQuizHistory.json';

type Profile = Record<string, { features: Record<string, { median: number; scale: number }> }>;
export type StandardConfig = {
  raster: { width: number; guard_width: number; span: number; size: number };
  rule: typeof history.v7aPolicy;
  structural: Profile;
  curvature: Profile;
  floors: Record<string, number>;
  temperature: number;
};

// Shared raster and Gaussian operators use numeric parameters. The V7A export
// describes these in prose. No legacy grading policy is loaded for this model.
export function parameters({ raster, rule }: StandardConfig | import('../v8/settings').V8Config) {
  const preprocessing = {
    image_size: raster.size,
    ink_threshold: 30 / 255,
    minimum_ink_pixels: 10,
    min_side_px: 10,
    crop_side_multiplier: 1.34,
    rgb_mean: [0.485, 0.456, 0.406].map(Math.fround),
    rgb_std: [0.229, 0.224, 0.225].map(Math.fround),
  };
  const similarity_policy = {
    spatial: { tolerance_px: 7, alignment_limit_px: 6, ink_threshold_uint8: 30 },
    ssim_sigma: 1.5,
    ssim_radius: 5,
    ssim_region_size: 11,
    ssim_k1: 0.01,
    ssim_k2: 0.03,
    ssim_data_range: 1,
    selected_policy: {
      threshold: rule.threshold,
      validity_threshold: rule.validity,
      get spatial_limits(): Record<
        'extra_span' | 'missing_span' | 'extra_fraction' | 'missing_fraction',
        number
      > {
        throw Error('No legacy spatial veto');
      },
    },
    fusion_weights: { ...rule.weights, foreground_ssim_mapped: rule.weights.ssim },
    get validation_metrics(): { ocr_snn_ssim: { threshold: number } } {
      throw Error('Legacy scoring unavailable');
    },
  };
  return { preprocessing, similarity_policy };
}
