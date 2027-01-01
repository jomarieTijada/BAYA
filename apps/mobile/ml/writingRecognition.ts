import {standard,v8} from './bayaBundle';
import { isV8Review } from './bayaModelConfig';
import {renderVector} from './shared/vector';
import {softmax} from './bayaOutputs';
import { BAYA_MODEL_CONFIG, isV6 } from './bayaModelConfig';
import type { StrokeData, TouchPoint } from '../content/writingEngine';
import { runHybridInference } from './bayaModel';
import { canonicalTarget, BAYA_OUTPUT_LABELS } from './bayaClassLabels';
import { normalizedInkTensor, preprocessBayaImageWithTransform } from './bayaPreprocessing';
import { recognitionReport } from './recognitionDiagnostics';
import { ocrRejection, validityPasses } from '../content/writingMastery';
import { diagnostics, validateShape } from './referenceBank';
import type { ShapeAssessment } from './handwritingShape';
import { validateBayaProbabilities } from './bayaProbabilities';

export const CAPTURE_SIZE = 512;
export const MIN_RECOGNIZABLE_EXTENT = CAPTURE_SIZE * 0.1;
export const MIN_STROKE_WIDTH = CAPTURE_SIZE * (13 / 1000);
const REFERENCE_INK_WEIGHT = (8.4 * 1.34) / 160;
const MAX_STROKE_WIDTH = CAPTURE_SIZE * 0.07;
export function strokeExtent(
  strokes: StrokeData,
  geometry: WritingCanvasGeometry = DEFAULT_GEOMETRY
): number {
  const scale =
    CAPTURE_SIZE / Math.max(geometry?.width ?? 1, geometry?.height ?? 1, 1);
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  if (Array.isArray(strokes))
    for (const stroke of strokes)
      if (Array.isArray(stroke))
        for (const point of stroke) {
          if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
          const x = point.x * (geometry?.width ?? 1) * scale,
            y = point.y * (geometry?.height ?? 1) * scale;
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
  if (!Number.isFinite(left) || !Number.isFinite(right)) return 0;
  return Math.max(0, right - left, bottom - top);
}

export function captureInkExtent(
  inkOrRgba: any,
  size?: number
): number {
  // mask, or an object { data, width, height }.
  let data: any;
  let width = 0;
  let height = 0;
  let rgba = false;
  if (inkOrRgba && typeof inkOrRgba === 'object' && 'data' in inkOrRgba && 'width' in inkOrRgba) {
    data = inkOrRgba.data;
    width = inkOrRgba.width;
    height = inkOrRgba.height;
    rgba = data instanceof Uint8ClampedArray;
  } else if (inkOrRgba instanceof Uint8ClampedArray) {
    rgba = true;
    width = size ?? Math.round(Math.sqrt(inkOrRgba.length / 4));
    height = width;
    data = inkOrRgba;
  } else if (inkOrRgba instanceof Uint8Array) {
    width = size ?? Math.round(Math.sqrt(inkOrRgba.length));
    height = width;
    data = inkOrRgba;
  } else {
    return 0;
  }
  let left = width, right = -1, top = height, bottom = -1;
  const total = width * height;
  for (let i = 0; i < total; i++) {
    let v = 0;
    if (rgba) {
      const lum = Math.round((19595 * data[4 * i] + 38470 * data[4 * i + 1] + 7471 * data[4 * i + 2]) / 65536);
      v = 255 - lum;
    } else {
      v = data[i];
    }
    if (v < 128) continue;
    const x = i % width;
    const y = Math.floor(i / width);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (right < 0) return 0;
  return Math.max(right - left, bottom - top);
}

export function captureStrokeWidth(
  strokes: StrokeData,
  geometry: WritingCanvasGeometry
) {
  const extent = strokeExtent(strokes, geometry);
  return Math.min(
    MAX_STROKE_WIDTH,
    Math.max(MIN_STROKE_WIDTH, extent * REFERENCE_INK_WEIGHT)
  );
}

export type BayaPrediction = {
  label: string;
  probability: number;
  classIndex: number;
  calibratedConfidence?: number;
  shape?: ShapeAssessment;
  validityProbability?: number;
  rejection?: ReturnType<typeof ocrRejection> | 'invalid-handwriting';
};
export type WritingCanvasGeometry = { width: number; height: number };
export type BayaRecognitionObserver = {
  expectedCharacter?: string;
  assessment?: boolean;
  lessonPreview?: boolean;
  onCaptureStarted?: () => void;
  onCaptureCompleted?: (shapes: { imageShape: readonly number[] }) => void;
  onInferenceStarted?: () => void;
  onInferenceCompleted?: () => void;
};
const DEFAULT_GEOMETRY: WritingCanvasGeometry = { width: 1, height: 1 };

const V6_PATH_EXTENT = 123.4;
// A build-time experiment on the normalized centerline, independent of the visible pen.
const V6_PEN_WIDTH = (BAYA_MODEL_CONFIG as { capture?: string }).capture === 'relative-pen-v2' ? 9 : 7.2;
export function rasterPenWidth(strokes: StrokeData, geometry: WritingCanvasGeometry) {
  return isV6 ? V6_PEN_WIDTH : captureStrokeWidth(strokes, geometry);
}

function rasterFrame(strokes: StrokeData, geometry: WritingCanvasGeometry) {
  if (!isV6) return { scale: CAPTURE_SIZE / Math.max(geometry.width, geometry.height), x: 0, y: 0 };
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const line of strokes) for (const p of line) {
    const x = p.x * geometry.width, y = p.y * geometry.height;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const scale = V6_PATH_EXTENT / Math.max(right - left, bottom - top);
  if (!Number.isFinite(scale)) throw new Error('Insufficient drawing extent.');
  return { scale, x: (CAPTURE_SIZE - (left + right) * scale) / 2, y: (CAPTURE_SIZE - (top + bottom) * scale) / 2 };
}

/** Rasterize active writing strokes to RGBA */
export function captureWritingRgba(
  strokes: StrokeData,
  geometry: WritingCanvasGeometry = DEFAULT_GEOMETRY
): Uint8ClampedArray {
  if (
    !Array.isArray(strokes) ||
    !strokes.some((stroke) => Array.isArray(stroke) && stroke.length > 0)
  ) {
    throw new Error('Write a character before asking BAYA to recognize it.');
  }
  if (
    ![geometry.width, geometry.height].every(
      (value) => Number.isFinite(value) && value >= 1
    ) ||
    strokes.some(
      (stroke) =>
        !Array.isArray(stroke) ||
        stroke.some(
          (point) =>
            !point ||
            !Number.isFinite(point.x) ||
            !Number.isFinite(point.y) ||
            point.x < 0 ||
            point.x > 1 ||
            point.y < 0 ||
            point.y > 1
        )
    )
  ) {
    throw new Error(
      'BAYA drawing capture received invalid canvas geometry or points.'
    );
  }
  if (typeof document === 'undefined')
    throw new Error('BAYA drawing capture is available in the web runtime.');
  const strokeWidth = rasterPenWidth(strokes, geometry);
  const canvas = document.createElement('canvas');
  canvas.width = CAPTURE_SIZE;
  canvas.height = CAPTURE_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context)
    throw new Error('Could not create a 2D context for BAYA drawing capture.');

  context.fillStyle = '#fff';
  context.fillRect(0, 0, CAPTURE_SIZE, CAPTURE_SIZE);
  context.strokeStyle = '#000';
  context.fillStyle = '#000';
  context.lineWidth = strokeWidth;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  const frame = rasterFrame(strokes, geometry);
  for (const stroke of strokes) {
    if (stroke.length === 0) continue;
    const point = stroke[0];
    if (stroke.every((p: TouchPoint) => p.x === point.x && p.y === point.y)) {
      context.beginPath();
      context.arc(
        point.x * geometry.width * frame.scale + frame.x,
        point.y * geometry.height * frame.scale + frame.y,
        strokeWidth / 2,
        0,
        Math.PI * 2
      );
      context.fill();
      continue;
    }
    context.beginPath();
    context.moveTo(
      stroke[0].x * geometry.width * frame.scale + frame.x,
      stroke[0].y * geometry.height * frame.scale + frame.y
    );
    for (let index = 1; index < stroke.length; index += 1) {
      context.lineTo(
        stroke[index].x * geometry.width * frame.scale + frame.x,
        stroke[index].y * geometry.height * frame.scale + frame.y
      );
    }
    context.stroke();
  }
  return context.getImageData(0, 0, CAPTURE_SIZE, CAPTURE_SIZE).data;
}

function prepareCapturedInputs(imageRgba: Uint8ClampedArray) {
  return preprocessBayaImageWithTransform({
    width: CAPTURE_SIZE,
    height: CAPTURE_SIZE,
    data: imageRgba,
  });
}

export function prepareBayaInputs(
  strokes: StrokeData,
  geometry: WritingCanvasGeometry = DEFAULT_GEOMETRY
) {
  if (v8 || standard) {
    const {ink,framed}=renderVector(strokes,geometry);
    return {ink,framed,imageData:normalizedInkTensor(ink)};
  }
  return prepareCapturedInputs(captureWritingRgba(strokes, geometry));
}
// render the strokes to image
export async function recognizeWriting(
  strokes: StrokeData,
  geometry: WritingCanvasGeometry = DEFAULT_GEOMETRY,
  topK = 3,
  observer?: BayaRecognitionObserver
): Promise<BayaPrediction[]> {
  observer?.onCaptureStarted?.();
  const prepared = prepareBayaInputs(strokes, geometry);
  observer?.onCaptureCompleted?.({
    imageShape: BAYA_MODEL_CONFIG.logicalInputs[0].shape,
  });
  return recognizePrepared(prepared, topK, observer);
}

export async function recognizePrepared(
  prepared: ReturnType<typeof preprocessBayaImageWithTransform> & { framed?: import('./shared/features').Point[][] },
  topK = 3,
  observer?: BayaRecognitionObserver
): Promise<BayaPrediction[]> {
  observer?.onInferenceStarted?.();
  const { logits, probabilities, embedding, validityProbability } = await runHybridInference(prepared.imageData);
  validateBayaProbabilities(probabilities);
  observer?.onInferenceCompleted?.();
  const bestIndices = Array.from(probabilities, (_probability, index) => index)
    .sort(
      (left, right) =>
        probabilities[right] - probabilities[left] || left - right
    )
    .slice(0, Math.min(Math.max(1, topK), BAYA_OUTPUT_LABELS.length));
  const predicted = BAYA_OUTPUT_LABELS[bestIndices[0]];
  const target = observer?.expectedCharacter === undefined ? undefined : canonicalTarget(observer.expectedCharacter);
  const rejection = ocrRejection({
    label: predicted, classIndex: bestIndices[0], probability: probabilities[bestIndices[0]],
  }, target, observer?.lessonPreview) ?? (validityPasses(validityProbability) ? undefined : 'invalid-handwriting');
  const shape = rejection ? undefined : await validateShape(
    prepared.ink,
    embedding,
    target ?? predicted,
    __DEV__ && !observer?.expectedCharacter ? {predicted, confidence: probabilities[bestIndices[0]]} : undefined,
    prepared.framed,
    isV8Review && validityProbability !== undefined
      ? { raw: probabilities[bestIndices[0]], validity: validityProbability }
      : undefined,
  );

  const temperature = (v8 ?? standard)?.temperature;
  const calibrated = temperature ? softmax(logits.map(v => v / temperature)) : undefined;
  const ranked: BayaPrediction[] = bestIndices.map((classIndex, index) => ({
    ...(index === 0 ? { shape: shape && validityProbability !== undefined ? { ...shape, validityProbability } : shape, rejection, validityProbability } : {}),
    classIndex,
    label: BAYA_OUTPUT_LABELS[classIndex],
    probability: probabilities[classIndex],
    ...(calibrated ? {calibratedConfidence:calibrated[classIndex]} : {}),
  }));
  if (__DEV__ && (v8 || standard) && shape && ranked[0].shape && diagnostics?.has(shape))
    diagnostics.set(ranked[0].shape,diagnostics.get(shape)!);
  if (__DEV__ && target && !observer?.assessment) console.info('[BAYA validation]', JSON.stringify(recognitionReport(ranked, target, observer?.assessment, observer?.lessonPreview)));
  return ranked;
}
