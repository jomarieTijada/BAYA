// Derive dimensions from the original capture, even when exporting on a resized screen.
// Keep excursions beyond the edges so crossings and off-canvas motion remain measurable.
export function normalizeSample(sample) {
  const { canvasWidth: w, canvasHeight: h } = sample
  if (![w, h].every((size) => Number.isFinite(size) && size > 0)) {
    throw Error('Invalid canvas dimensions for sample ' + sample.sampleId)
  }
  const shortSide = Math.min(w, h)
  const position = ({ x, y }) => ({ normalizedX: x / w, normalizedY: y / h })
  return {
    ...sample,
    normalizedStrokeWidth: sample.strokeWidth / shortSide,
    boxes: sample.boxes.map((box) => ({
      ...box,
      ...position(box),
      normalizedWidth: box.width / w,
      normalizedHeight: box.height / h,
    })),
    strokes: sample.strokes.map((stroke) => ({
      ...stroke,
      normalizedStrokeWidth: stroke.strokeWidth / shortSide,
      points: stroke.points.map((point) => ({ ...point, ...position(point) })),
    })),
  }
}
