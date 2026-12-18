// Recovered from feature/data-collection at a3aa3c8. See README for source paths.
function elapsed(attemptStart, now) {
  return Math.max(0, now - attemptStart)
}
function nextStrokeId(state) {
  return state.strokes.length + (state.activeStroke !== null ? 1 : 0)
}
export function createInitialState() {
  return {
    strokes: [],
    activeStroke: null,
    attemptStart: null,
    canvasWidth: null,
    canvasHeight: null,
    isCancelled: false,
  }
}
export function handleTouchBegin(state, x, y, now, canvasWidth, canvasHeight) {
  if (state.isCancelled) return state
  if (!hasValidCanvasDimensions(canvasWidth, canvasHeight)) {
    return handleTouchCancel(state)
  }
  if (!canvasDimensionsMatch(state, canvasWidth, canvasHeight)) {
    return handleTouchCancel(state)
  }
  const attemptStart = state.attemptStart ?? now
  const elapsedMs = elapsed(attemptStart, now)
  const activeStroke = {
    strokeId: nextStrokeId({ ...state, attemptStart }),
    startedAtMs: elapsedMs,
    points: [{ x, y, t: elapsedMs }],
  }
  return {
    ...state,
    activeStroke,
    attemptStart,
    canvasWidth: state.canvasWidth ?? canvasWidth,
    canvasHeight: state.canvasHeight ?? canvasHeight,
  }
}
export function handleTouchMove(state, x, y, now, canvasWidth, canvasHeight) {
  if (state.isCancelled || state.activeStroke === null || state.attemptStart === null) {
    return state
  }
  if (!canvasDimensionsMatch(state, canvasWidth, canvasHeight)) {
    return handleTouchCancel(state)
  }
  const point = {
    x,
    y,
    t: elapsed(state.attemptStart, now),
  }
  return {
    ...state,
    activeStroke: {
      ...state.activeStroke,
      points: [...state.activeStroke.points, point],
    },
  }
}
export function handleTouchEnd(state, now) {
  if (state.isCancelled || state.activeStroke === null || state.attemptStart === null) {
    return state
  }
  if (state.activeStroke.points.length === 0) {
    console.warn(
      '[StrokeRecorder] handleTouchEnd: active stroke has 0 points — abnormal state. ' +
        'Stroke discarded. (A normal tap has 1 point from handleTouchBegin.)',
    )
    return {
      ...state,
      activeStroke: null,
    }
  }
  const endedAtMs = elapsed(state.attemptStart, now)
  const completedStroke = {
    ...state.activeStroke,
    endedAtMs,
    points: state.activeStroke.points,
  }
  return {
    ...state,
    strokes: [...state.strokes, completedStroke],
    activeStroke: null,
  }
}
export function handleTouchCancel(state) {
  if (state.isCancelled) return state
  return {
    ...state,
    isCancelled: true,
    activeStroke: null,
  }
}
export function handleReset() {
  return createInitialState()
}
export function handleUndo(state) {
  if (state.strokes.length === 0) return state
  const nextStrokes = state.strokes.slice(0, -1)
  const isNowEmpty = nextStrokes.length === 0 && state.activeStroke === null
  return {
    ...state,
    strokes: nextStrokes,
    attemptStart: isNowEmpty ? null : state.attemptStart,
    canvasWidth: isNowEmpty ? null : state.canvasWidth,
    canvasHeight: isNowEmpty ? null : state.canvasHeight,
  }
}
export function getDurationMs(state) {
  if (state.strokes.length === 0) {
    return 0
  }
  return state.strokes[state.strokes.length - 1].endedAtMs
}
export function getCompletedStrokes(state) {
  return [...state.strokes]
}
const CANVAS_DIMENSION_TOLERANCE = 0.01
function hasValidCanvasDimensions(width, height) {
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
}
function canvasDimensionsMatch(state, width, height) {
  if (!hasValidCanvasDimensions(width, height)) return false
  if (state.canvasWidth === null || state.canvasHeight === null) return true
  return (
    Math.abs(state.canvasWidth - width) <= CANVAS_DIMENSION_TOLERANCE &&
    Math.abs(state.canvasHeight - height) <= CANVAS_DIMENSION_TOLERANCE
  )
}
export function validateRecordedStrokes(strokes, canvasWidth, canvasHeight, coordinateTolerance = 0.5) {
  const errors = []
  if (!hasValidCanvasDimensions(canvasWidth, canvasHeight)) {
    return ['Canvas dimensions must be finite positive numbers.']
  }
  let previousStrokeEnd = 0
  strokes.forEach((stroke, strokeIndex) => {
    if (stroke.strokeId !== strokeIndex) {
      errors.push(`Stroke ${strokeIndex} has non-sequential strokeId ${stroke.strokeId}.`)
    }
    if (stroke.points.length === 0) {
      errors.push(`Stroke ${stroke.strokeId} has no points.`)
    }
    if (!Number.isFinite(stroke.startedAtMs) || !Number.isFinite(stroke.endedAtMs)) {
      errors.push(`Stroke ${stroke.strokeId} has non-finite boundary timing.`)
    } else {
      if (strokeIndex === 0 && Math.abs(stroke.startedAtMs) > coordinateTolerance) {
        errors.push('The first stroke must start at t=0.')
      }
      if (stroke.startedAtMs < previousStrokeEnd - coordinateTolerance) {
        errors.push(`Stroke ${stroke.strokeId} starts before the previous stroke ended.`)
      }
      if (stroke.endedAtMs < stroke.startedAtMs - coordinateTolerance) {
        errors.push(`Stroke ${stroke.strokeId} ends before it starts.`)
      }
      previousStrokeEnd = stroke.endedAtMs
    }
    let previousPointTime = stroke.startedAtMs
    stroke.points.forEach((point, pointIndex) => {
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.t)) {
        errors.push(`Stroke ${stroke.strokeId} point ${pointIndex} contains a non-finite value.`)
        return
      }
      if (strokeIndex === 0 && pointIndex === 0 && Math.abs(point.t) > coordinateTolerance) {
        errors.push('The first actual touch point must have t=0.')
      }
      // Pointer capture can leave and re-enter the canvas. Retain those raw segments.
      if (
        pointIndex === 0 &&
        (point.x < -coordinateTolerance ||
          point.x > canvasWidth + coordinateTolerance ||
          point.y < -coordinateTolerance ||
          point.y > canvasHeight + coordinateTolerance)
      ) {
        errors.push(`Stroke ${stroke.strokeId} point ${pointIndex} is outside the canvas.`)
      }
      if (point.t < previousPointTime - coordinateTolerance) {
        errors.push(`Stroke ${stroke.strokeId} point ${pointIndex} has non-monotonic time.`)
      }
      if (
        point.t < stroke.startedAtMs - coordinateTolerance ||
        point.t > stroke.endedAtMs + coordinateTolerance
      ) {
        errors.push(`Stroke ${stroke.strokeId} point ${pointIndex} is outside its stroke timing bounds.`)
      }
      previousPointTime = point.t
    })
  })
  return errors
}
