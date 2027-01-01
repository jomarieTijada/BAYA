import { previewLessons } from '../../../../constants/lessonPolicy';
import { renderVector } from '../../../../ml/shared/vector';
import { diagnostics } from '../../../../ml/referenceBank';
import { vectorCapture } from '../../../../ml/bayaModelConfig';
import { sendDiagnosticCapture } from '../../../../ml/captureReceiver';
import { recognitionReport } from '../../../../ml/recognitionDiagnostics';
import type { StrokeData } from '../../../../content/writingEngine';
import { BAYA_RECOGNITION_MODEL_NAME, BAYA_RECOGNITION_MODEL_VERSION } from '../../../../ml/bayaModelConfig';
import {
  captureWritingRgba,
  prepareBayaInputs,
  CAPTURE_SIZE,
  type BayaPrediction,
  type WritingCanvasGeometry,
} from '../../../../ml/writingRecognition';

const RASTER_SIZE = CAPTURE_SIZE;
export type BayaCaptureDownload = { url: string; filename: string; png?: string };

export function isBayaCaptureEnabled(): boolean {
  return (
    __DEV__ &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location?.search ?? '').get('bayaCapture') === '1'
  );
}

function encodeBase64(bytes: Uint8ClampedArray): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

/** A single opt-in download containing the exact browser input and its source drawing. */
export function downloadBayaCapture(
  targetClass: string,
  strokes: StrokeData,
  geometry: WritingCanvasGeometry,
  predictions: BayaPrediction[],
  elapsedMs?: number,
  inputIssue?: 'empty' | 'too-small',
): BayaCaptureDownload | null {
  if (!isBayaCaptureEnabled() || (!inputIssue && predictions.length === 0)) return null;

  const rgba = vectorCapture ? undefined : captureWritingRgba(strokes, geometry);
  const vector = vectorCapture && !inputIssue ? renderVector(strokes, geometry) : undefined;
  const shape = predictions[0]?.shape;
  const comparison = shape && diagnostics.get(shape);
  let png: string | undefined;
  if (vector) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 160;
    const ctx = canvas.getContext('2d')!;
    const pixels = ctx.createImageData(160, 160);
    vector.ink.forEach((value, i) => pixels.data.set([value, value, value, 255], 4 * i));
    ctx.putImageData(pixels, 0, 0);
    png = canvas.toDataURL('image/png');
  }
  const prepared = inputIssue ? undefined : prepareBayaInputs(strokes, geometry);
  const capturedAt = new Date().toISOString();
  const capture = {
    schemaVersion: 2,
    modelName: BAYA_RECOGNITION_MODEL_NAME,
    modelVersion: BAYA_RECOGNITION_MODEL_VERSION,
    capturedAt,
    targetClass,
    predictions,
    validation: {
      ...recognitionReport(predictions, targetClass, false, previewLessons),
      ...(inputIssue ? { reason: inputIssue } : {}),
    },
    canvas: geometry,
    normalizedStrokes: strokes,
    raster: rgba ? { width: RASTER_SIZE, height: RASTER_SIZE, rgbaBase64: encodeBase64(rgba) } : undefined,
    elapsedMs,
    strokeCount: strokes.length,
    eligible: !inputIssue,
    visiblePen:
      document
        .querySelector('[data-testid="writing-canvas"] svg path[stroke-width]')
        ?.getAttribute('stroke-width') ?? null,
    visibleViewBox: 1000,
    normalizedWidth: vector?.width,
    witness: vector?.witness,
    bbox: vector?.bbox,
    png,
    features: comparison?.features,
    references: comparison?.scores,
    webInputs: prepared ? { image: Array.from(prepared.imageData) } : undefined,
  };
  const blob = new Blob([JSON.stringify(capture)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const filename = `baya-capture-${targetClass}-${capturedAt.replace(/[:.]/g, '-')}.json`;
  // The optional local receiver is for in-app browsers that suppress downloads.
  if (__DEV__ && new URLSearchParams(window.location.search).get('bayaCaptureSink') === '1') {
    sendDiagnosticCapture(capture);
  }
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return { url, filename, png };
}
