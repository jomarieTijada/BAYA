import type { BaybayinClass, HandwritingAttempt, RecordedStroke } from '@baya/shared-types';

export const CAPTURE_VERSION = '1.5.0';
export const NORMALIZED_SIZE = 224;
export const PEN_RATIO = 12 / 350;

export function penWidth(width: number, height: number): number {
  return Math.min(width, height) * PEN_RATIO;
}

export function guideSource(target: BaybayinClass) {
  return ['r', 'ra', 're_ri', 'ro_ru'].includes(target) ? 'collector-a3aa3c8' : 'gavino-png';
}

export function captureInfo(attempt: HandwritingAttempt) {
  const { canvasWidth, canvasHeight, appVersion, targetClass } = attempt;
  if (![canvasWidth, canvasHeight].every(n => Number.isFinite(n) && n > 0)) {
    throw Error('Invalid recorded canvas for ' + attempt.attemptId);
  }
  const current = appVersion === '1.4.0' || appVersion === '1.4.1' || appVersion === CAPTURE_VERSION;
  const width = penWidth(canvasWidth, canvasHeight);
  return {
    // The old collector applied these limits. Never relabel older records as Gavino-guided.
    strokeWidth: current ? width : Math.min(18, Math.max(4, width)),
    guideSource: current ? guideSource(targetClass) : 'legacy',
  };
}

export function normalizeAttempt(attempt: HandwritingAttempt) {
  const { canvasWidth, canvasHeight, attemptId, targetClass, durationMs, strokes } = attempt;
  const { strokeWidth, guideSource } = captureInfo(attempt);
  const shortSide = Math.min(canvasWidth, canvasHeight);
  const normalizedStrokeWidth = strokeWidth / shortSide;
  return {
    attemptId, targetClass, durationMs, guideSource,
    canvasWidth: 1, canvasHeight: 1, sourceWidth: canvasWidth, sourceHeight: canvasHeight,
    imageWidth: NORMALIZED_SIZE, imageHeight: NORMALIZED_SIZE,
    normalizedStrokeWidth,
    strokes: strokes.map(stroke => ({
      ...stroke, normalizedStrokeWidth,
      points: stroke.points.map(point => ({
        ...point, x: point.x / canvasWidth, y: point.y / canvasHeight,
      })),
    })),
  };
}

// Fit the entire original canvas, including margins. Do not fit individual ink bounds.
export function squareProjection(width: number, height: number, size: number) {
  const scale = size / Math.max(width, height);
  const w = width * scale, h = height * scale;
  return { w, h, left: (size - w) / 2, top: (size - h) / 2 };
}

export type InkGeometry = {
  strokes: readonly RecordedStroke[];
  width: number;
  height: number;
  strokeWidth: number;
};

export function projectedInk(sample: ReturnType<typeof normalizeAttempt>): InkGeometry {
  const { w, h, left, top } = squareProjection(sample.sourceWidth, sample.sourceHeight, NORMALIZED_SIZE);
  return {
    width: NORMALIZED_SIZE,
    height: NORMALIZED_SIZE,
    strokeWidth: sample.normalizedStrokeWidth * Math.min(w, h),
    strokes: sample.strokes.map(stroke => ({
      ...stroke,
      points: stroke.points.map(p => ({ ...p, x: left + p.x * w, y: top + p.y * h })),
    })),
  };
}
