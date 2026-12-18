import { buildDatasetMetadata, buildExportAttemptRecord, HANDWRITING_SCHEMA_VERSION } from './protocol.js'
import { uuid, snapshot } from './storage.js'
import { normalizeSample } from './normalize.js'
import { strToU8, zipSync } from '/zip.js'

export const captureVersion = 'baya-web-3.0.0'

export function byClass(rows) {
  const ids = {}
  for (const row of rows) if (row.targetClass) (ids[row.targetClass] ??= []).push(row.sampleId)
  return ids
}

export function newRecord(session, registry, data) {
  const { participantId, sessionId, kind, target, mode, category } = session
  const word = kind === 'character' ? null : registry.words.find((w) => w.word === target)
  const tokens = word?.tokens ?? [target]
  const referenceSources = tokens.map((id) => registry.glyphs.find((g) => g.id === id).origin)
  const sampleId = uuid()
  const key = (word ? 'word:' : 'char:') + target
  const attemptNumber = (session.ordinals[key] = (session.ordinals[key] ?? 0) + 1)
  const width = data.canvasWidth / tokens.length
  const boxes =
    kind === 'boxes'
      ? tokens.map((token, i) => ({ index: i, token, x: i * width, y: 0, width, height: data.canvasHeight }))
      : []
  return buildExportAttemptRecord({
    schemaVersion: word ? 3 : HANDWRITING_SCHEMA_VERSION,
    captureVersion,
    appVersion: captureVersion,
    sampleId,
    attemptId: sampleId,
    attemptNumber,
    participantId,
    sessionId,
    activityId: null,
    sampleType: word ? 'word' : 'character',
    layoutMode: kind,
    collectionMode: mode,
    sampleCategory: category,
    targetClass: word ? null : target,
    targetWord: word?.word ?? null,
    canonicalTokens: tokens,
    orthographyVersion: registry.orthographyVersion,
    referenceSources,
    boxes,
    reviewStatus: 'unreviewed',
    observedClass: null,
    observedTokens: null,
    visualValid: null,
    strokeValid: null,
    rubricVersion: null,
    createdAt: Date.now(),
    strokeUri: 'strokes/attempt_' + sampleId + '.json',
    ...data,
  })
}

const json = (value) => [strToU8(JSON.stringify(value)), { level: 6 }]
export async function download(sessionId, registry) {
  const { rows: saved, images, sessions } = await snapshot(sessionId)
  if (!saved.length) throw Error('No saved samples in this selection.')
  const rows = saved.map(normalizeSample)
  const files = {}
  const manifest = []
  rows.sort((a, b) => a.createdAt - b.createdAt)
  for (const row of rows) {
    const png = images.get(row.sampleId)
    if (!png?.byteLength || files[row.imageUri]) throw Error('Missing or duplicate PNG. Export stopped.')
    files[row.imageUri] = new Uint8Array(png)
    const { strokes, ...entry } = row
    manifest.push(entry)
    files[row.strokeUri] = json({
      sampleId: row.sampleId,
      canvasWidth: row.canvasWidth,
      canvasHeight: row.canvasHeight,
      strokeWidth: row.strokeWidth,
      normalizedStrokeWidth: row.normalizedStrokeWidth,
      boxes: row.boxes,
      strokes,
    })
  }
  const characters = rows.filter((r) => r.targetClass)
  const words = rows.filter((r) => r.targetWord)
  const exportedAt = Date.now()
  const summaries = sessions.map(({ participantId, sessionId, startedAt }) => {
    const samples = characters.filter((r) => r.sessionId === sessionId)
    const wordCount = words.filter((r) => r.sessionId === sessionId).length
    return {
      ...buildDatasetMetadata(byClass(samples), samples.length, samples.length, exportedAt),
      participantId,
      sessionId,
      startedAt,
      wordCount,
    }
  })
  const metadata = {
    ...(summaries.length === 1 ? summaries[0] : { exportedAt, attemptCount: characters.length }),
    captureVersion,
    collectionSchemaVersion: 3,
    normalization: {
      version: 1,
      origin: 'top left',
      normalizedX: 'x / canvasWidth',
      normalizedY: 'y / canvasHeight',
      normalizedStrokeWidth: 'strokeWidth / min(canvasWidth, canvasHeight)',
      normalizedWidth: 'box.width / canvasWidth',
      normalizedHeight: 'box.height / canvasHeight',
      clamped: false,
    },
    sessions: summaries,
    wordCount: words.length,
    totalSampleCount: rows.length,
    totalImageCount: images.size,
    attemptNumbering: '1-based per session and target, including deleted ordinals.',
    labels: 'Targets are prompts. Only human reviews can set observations. Group splits by participantId.',
  }
  files['attempts.json'] = json(characters)
  files['words.json'] = json(words)
  files['manifest.json'] = json(manifest)
  files['metadata.json'] = json(metadata)
  files['registry.json'] = json(registry)
  const archive = new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(archive)
  link.download = 'BAYA_dataset_' + exportedAt + '_' + uuid() + '.zip'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
  return rows.length
}
