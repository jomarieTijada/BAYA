import { generalizedLimits, generalizedProfile } from './generalizedStructure';
import { topologyLimits, topologyProfile } from './v6Topology';
import { MIN_OCR_CONFIDENCE, validityThreshold } from '../content/writingMastery';
import { similarity_policy as policy, reference_embeddings as bank } from './bayaBundle';
import model from './bayaActiveModel.json';
import { assessRecognition } from './recognitionReliability';
import type { BayaPrediction } from './writingRecognition';

// Only called by opt-in developer exports and development logging.
export function recognitionReport(ranked: readonly BayaPrediction[], expected?: string, assessment = false) {
  const decision = assessRecognition(ranked, expected);
  const top = ranked[0];
  const shape = top?.shape;
  const spatial = model.id === 'v6-final' || model.profile === 'v4' || model.profile === 'ocr_snn_ssim_spatial' || model.profile === generalizedProfile;
  const minimumFusion = spatial ? policy.selected_policy.threshold : policy.validation_metrics.ocr_snn_ssim.threshold;
  const limits = policy.selected_policy.spatial_limits;
  const failedLimits = shape && spatial
    ? (Object.keys(limits) as (keyof typeof limits)[]).filter(key => shape[key] > limits[key])
    : [];
  const accepted = decision.status === 'recognized' && decision.accepted;
  const structural = shape?.structure;
  const failures = structural ? Object.entries(structural).filter(([,failed]) => failed).map(([key]) => key) : [];
  if (shape?.localConsensus?.broken) failures.push('broken-connection');
  if (shape?.localConsensus?.flattened) failures.push('flattened-curve');
  if (shape?.localConsensus?.excessiveInk) failures.push('extra_fraction');
  if (shape?.localConsensus?.deficientInk) failures.push('missing_fraction');
  if (shape?.vowelIssue) failures.push(shape.vowelIssue);
  if (shape && shape.fusion < minimumFusion) failures.push('fusion');
  failures.push(...failedLimits, ...(shape?.generalized?.failures ?? []));
  const topology = shape?.topology?.find(check => check.referenceIndex === shape.referenceIndex);
  if (topology) failures.push(...topology.failures);
  return {
    model: model.modelVersion, profile: model.profile, bundle: model.cacheKey,
    expected: expected ?? null, predicted: top?.label, confidence: top?.probability,
    validityProbability: top?.validityProbability, validityThreshold,
    minimumConfidence: MIN_OCR_CONFIDENCE, minimumFusion, weights: policy.fusion_weights,
    spatial, limits: spatial ? limits : null, shape: shape ?? null,
    generalizedLimits: model.profile === generalizedProfile ? generalizedLimits : undefined,
    topologyLimits: model.profile === topologyProfile ? topologyLimits : undefined,
    localLimits: model.profile === 'ocr_snn_ssim_local' || model.profile === generalizedProfile ? {
      tolerance: policy.spatial.tolerance_px, extraFraction: limits.extra_fraction,
      missingFraction: limits.missing_fraction, minimumDepthVoteShare: 0.75,
    } : undefined,
    reference: shape ? bank[top.label as keyof typeof bank]?.[shape.referenceIndex]?.image : null,
    failures, accepted,
    reason: accepted ? null : 'reason' in decision ? decision.reason : shape?.reason ?? decision.status,
    presentation: { action: accepted ? 'next' : 'retry', positive: accepted,
      showPrediction: accepted && !assessment, showConfidence: accepted && !assessment },
  };
}
