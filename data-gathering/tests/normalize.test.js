import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeSample } from '../src/normalize.js'

function capture(scale) {
  return {
    canvasWidth: 600 * scale,
    canvasHeight: 300 * scale,
    pixelRatio: 3 / scale,
    strokeWidth: 6 * scale,
    boxes: [{ x: 300 * scale, y: 0, width: 300 * scale, height: 300 * scale }],
    strokes: [
      { strokeWidth: 6 * scale, points: [{ x: 300 * scale, y: 75 * scale, pressure: 0.7, t: 0 }] },
      { strokeWidth: 9 * scale, points: [{ x: -6 * scale, y: 330 * scale, t: 210 }] },
    ],
  }
}

test('Same relative handwriting on two devices preserves taps, pen changes and edge crossings', () => {
  for (const scale of [1, 2]) {
    const original = capture(scale)
    const result = normalizeSample(original)
    assert.deepEqual(original, capture(scale))
    assert.equal(result.normalizedStrokeWidth, 0.02)
    assert.equal(result.strokes[1].normalizedStrokeWidth, 0.03)
    assert.deepEqual(result.strokes[0].points, [
      { ...original.strokes[0].points[0], normalizedX: 0.5, normalizedY: 0.25 },
    ])
    assert.deepEqual(result.strokes[1].points, [
      { ...original.strokes[1].points[0], normalizedX: -0.01, normalizedY: 1.1 },
    ])
    assert.deepEqual(result.boxes[0], {
      ...original.boxes[0], normalizedX: 0.5, normalizedY: 0, normalizedWidth: 0.5, normalizedHeight: 1,
    })
  }
  assert.throws(() => normalizeSample(capture(0)), /dimensions/)
})
