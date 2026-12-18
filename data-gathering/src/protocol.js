// Recovered from feature/data-collection at a3aa3c8. See README for source paths.
export const BAYBAYIN_CLASSES = [
  'a',
  'b',
  'ba',
  'be_bi',
  'bo_bu',
  'd',
  'da_ra',
  'de_di',
  'do_du',
  'e_i',
  'g',
  'ga',
  'ge_gi',
  'go_gu',
  'h',
  'ha',
  'he_hi',
  'ho_hu',
  'k',
  'ka',
  'ke_ki',
  'ko_ku',
  'l',
  'la',
  'le_li',
  'lo_lu',
  'm',
  'ma',
  'me_mi',
  'mo_mu',
  'n',
  'na',
  'ne_ni',
  'ng',
  'nga',
  'nge_ngi',
  'ngo_ngu',
  'no_nu',
  'o_u',
  'p',
  'pa',
  'pe_pi',
  'po_pu',
  'r',
  'ra',
  're_ri',
  'ro_ru',
  's',
  'sa',
  'se_si',
  'so_su',
  't',
  'ta',
  'te_ti',
  'to_tu',
  'w',
  'wa',
  'we_wi',
  'wo_wu',
  'y',
  'ya',
  'ye_yi',
  'yo_yu',
]
export const ATTEMPTS_PER_CHARACTER = 5
export const HANDWRITING_SCHEMA_VERSION = 2
export function getAcceptedAttemptCount(attemptIdsByClass, targetClass) {
  return attemptIdsByClass[targetClass]?.length ?? 0
}
export function getNextIncompleteTarget(attemptIdsByClass, targets = BAYBAYIN_CLASSES) {
  return (
    targets.find((target) => getAcceptedAttemptCount(attemptIdsByClass, target) < ATTEMPTS_PER_CHARACTER) ??
    null
  )
}
export function getCollectionProgress(attemptIdsByClass, targets = BAYBAYIN_CLASSES) {
  let completedAttemptCount = 0
  let completedCharacterCount = 0
  for (const target of targets) {
    const acceptedCount = getAcceptedAttemptCount(attemptIdsByClass, target)
    completedAttemptCount += Math.min(acceptedCount, ATTEMPTS_PER_CHARACTER)
    if (acceptedCount >= ATTEMPTS_PER_CHARACTER) completedCharacterCount += 1
  }
  const targetCharacterCount = targets.length
  return {
    targetCharacterCount,
    expectedAttemptCount: targetCharacterCount * ATTEMPTS_PER_CHARACTER,
    completedAttemptCount,
    completedCharacterCount,
    isComplete: completedCharacterCount === targetCharacterCount,
  }
}

export function getExportImageFilename(attemptId) {
  return `attempt_${attemptId}.png`
}
export function buildExportAttemptRecord(attempt) {
  const filename = getExportImageFilename(attempt.attemptId)
  return { ...attempt, imageUri: `images/${filename}` }
}
export function buildDatasetMetadata(
  attemptIdsByClass,
  attemptCount,
  imageCount,
  exportedAt = Date.now(),
  attemptSchemaVersions = [HANDWRITING_SCHEMA_VERSION],
) {
  const progress = getCollectionProgress(attemptIdsByClass)
  const schemaVersionsFound = [...new Set(attemptSchemaVersions)].sort((a, b) => a - b)
  return {
    exportedAt,
    schemaVersion: HANDWRITING_SCHEMA_VERSION,
    attemptSchemaVersions: schemaVersionsFound,
    attemptsPerCharacter: ATTEMPTS_PER_CHARACTER,
    targetCharacterCount: BAYBAYIN_CLASSES.length,
    expectedAttemptCount: progress.expectedAttemptCount,
    attemptCount,
    imageCount,
    completedAttemptCount: progress.completedAttemptCount,
    completedCharacterCount: progress.completedCharacterCount,
    isComplete: progress.isComplete,
    coordinateSpace: 'Raw canvas-local logical pixels and unit canvas fractions',
    coordinateNormalization:
      'Use normalizedX, normalizedY and normalizedStrokeWidth directly. Raw x, y and strokeWidth are retained.',
    timing: 'Elapsed milliseconds from the first touch; the first point has t=0.',
    pairing:
      'Each attempts.json record and images/attempt_<attemptId>.png describe the same independent attempt.',
    attemptNumbering: '1-based per session and target. Deleted ordinals are reserved.',
    schemaCompatibility:
      'attempts.json stores schema 2 character records. Word records are separate in words.json.',
    description: 'BAYA handwriting collection session',
  }
}
