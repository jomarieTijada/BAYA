import {
  ATTEMPTS_PER_CHARACTER,
  RECOLLECTION_TARGETS,
  HANDWRITING_SCHEMA_VERSION,
  getCollectionProgress,
  type CollectionAttemptIdsByClass,
  type HandwritingAttempt,
} from '@baya/shared-types';
import { captureInfo, NORMALIZED_SIZE, CAPTURE_VERSION } from './geometry';

export function getExportImageFilename(attemptId: string): string {
  return `attempt_${attemptId}.png`;
}

export function buildExportAttemptRecord(attempt: HandwritingAttempt) {
  const filename = getExportImageFilename(attempt.attemptId);
  const info = captureInfo(attempt);
  return {
    ...attempt, ...info,
    imageUri: `images/${filename}`,
    normalizedImageUri: `normalized/images/${filename}`,
    normalizedStrokeUri: `normalized/strokes/attempt_${attempt.attemptId}.json`,
    normalizedStrokeWidth: info.strokeWidth / Math.min(attempt.canvasWidth, attempt.canvasHeight),
  };
}

export function buildDatasetMetadata(
  attemptIdsByClass: CollectionAttemptIdsByClass,
  attemptCount: number,
  imageCount: number,
  exportedAt = Date.now(),
  attemptSchemaVersions: readonly number[] = [HANDWRITING_SCHEMA_VERSION],
) {
  const progress = getCollectionProgress(attemptIdsByClass, RECOLLECTION_TARGETS);
  const schemaVersionsFound = [...new Set(attemptSchemaVersions)].sort((a, b) => a - b);

  return {
    exportedAt,
    schemaVersion: HANDWRITING_SCHEMA_VERSION,
    attemptSchemaVersions: schemaVersionsFound,
    attemptsPerCharacter: ATTEMPTS_PER_CHARACTER,
    targetCharacterCount: RECOLLECTION_TARGETS.length,
    targets: RECOLLECTION_TARGETS,
    expectedAttemptCount: progress.expectedAttemptCount,
    attemptCount,
    imageCount,
    completedAttemptCount: progress.completedAttemptCount,
    completedCharacterCount: progress.completedCharacterCount,
    isComplete: progress.isComplete,
    coordinateSpace: 'raw canvas-local logical pixels',
    exportVersion: CAPTURE_VERSION,
    coordinateNormalization: 'normalized/strokes uses x / canvasWidth and y / canvasHeight. Positions outside the canvas are retained. Time stays in milliseconds.',
    normalizedStrokeWidth: 'strokeWidth / min(canvasWidth, canvasHeight)',
    normalizedImageCount: imageCount,
    normalizedImageSize: [NORMALIZED_SIZE, NORMALIZED_SIZE],
    normalizedImageGeometry: 'Full canvas, aspect preserved, centered with white padding. Black ink from raw strokes. No glyph, centering on ink bounds or cropping.',
    timing: 'Elapsed milliseconds from the first touch; the first point has t=0.',
    pairing: 'Each attempts.json record and images/attempt_<attemptId>.png describe the same independent attempt.',
    attemptNumbering: 'attemptNumber is 1-based within each target class. Legacy version-1 rows are assigned by persisted acceptance order during export.',
    schemaCompatibility: 'attemptSchemaVersions lists the unchanged per-attempt versions included in this export; legacy records are not rewritten.',
    description: 'BAYA Handwriting Dataset Export (Current Session)',
  };
}
