import {
  createInitialState,
  handleTouchBegin,
  handleTouchMove,
  handleTouchEnd,
  handleUndo,
  getDurationMs,
  validateRecordedStrokes,
} from './recorder.js'

function draw(ctx, { points, strokeWidth }) {
  const start = points[0]
  ctx.beginPath()
  ctx.lineWidth = strokeWidth
  ctx.lineCap = ctx.lineJoin = 'round'
  if (points.every((p) => p.x === start.x && p.y === start.y)) {
    ctx.arc(start.x, start.y, strokeWidth / 2, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.moveTo(start.x, start.y)
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y)
    ctx.stroke()
  }
}

export class Pad {
  state = createInitialState()
  pointer = null
  enabled = false
  constructor(canvas, width, changed, activity) {
    this.canvas = canvas
    this.width = width
    this.changed = changed
    this.activity = activity
    canvas.onpointerdown = (e) => this.start(e)
    canvas.onpointermove = (e) => {
      if (this.pointer !== e.pointerId) return
      const batch = e.getCoalescedEvents?.()
      for (const point of batch?.length ? batch : [e]) this.move(point)
      if (!this.frame) this.frame = requestAnimationFrame(() => this.paint())
    }
    canvas.onpointerup = (e) => this.end(e, false)
    canvas.onpointercancel = canvas.onlostpointercapture = (e) => this.end(e, true)
    canvas.oncontextmenu = (e) => e.preventDefault()
  }

  get busy() {
    return this.pointer !== null
  }
  get count() {
    return this.state.strokes.length
  }
  restore(state) {
    this.state = state || createInitialState()
    if (this.count) {
      this.canvas.width = this.state.imageWidth
      this.canvas.height = this.state.imageHeight
    }
    this.paint()
  }
  undo() {
    this.restore(this.count <= 1 ? null : handleUndo(this.state))
  }

  // Retain the first contact's coordinate system across rotation and draft recovery.
  position(e) {
    const rect = this.canvas.getBoundingClientRect()
    return [
      ((e.clientX - rect.left) * this.state.canvasWidth) / rect.width,
      ((e.clientY - rect.top) * this.state.canvasHeight) / rect.height,
    ]
  }
  time(e) {
    const state = this.state
    const last = state.activeStroke?.points.at(-1).t ?? getDurationMs(state)
    return Math.max(performance.timeOrigin + e.timeStamp, (state.attemptStart ?? 0) + last)
  }
  start(e) {
    if (!this.enabled || this.busy || e.button !== 0) return
    e.preventDefault()
    this.canvas.setPointerCapture(e.pointerId)
    this.pointer = e.pointerId
    if (!this.count) {
      const rect = this.canvas.getBoundingClientRect()
      const imageWidth = (this.canvas.width = Math.round(rect.width * devicePixelRatio))
      const imageHeight = (this.canvas.height = Math.round(rect.height * devicePixelRatio))
      Object.assign(this.state, {
        canvasWidth: rect.width,
        canvasHeight: rect.height,
        imageWidth,
        imageHeight,
        pixelRatio: devicePixelRatio,
        screenWidth: innerWidth,
        screenHeight: innerHeight,
      })
    }
    const { canvasWidth, canvasHeight } = this.state
    this.state = handleTouchBegin(this.state, ...this.position(e), this.time(e), canvasWidth, canvasHeight)
    const stroke = this.state.activeStroke
    stroke.strokeWidth = Number(this.width.value)
    stroke.pointerType = e.pointerType
    stroke.points[0].pressure = e.pressure
    this.paint()
    this.activity()
  }
  move(e) {
    const { canvasWidth, canvasHeight } = this.state
    this.state = handleTouchMove(this.state, ...this.position(e), this.time(e), canvasWidth, canvasHeight)
    this.state.activeStroke.points.at(-1).pressure = e.pressure
  }
  end(e, interrupted) {
    if (e.pointerId !== this.pointer) return
    const [x, y] = this.position(e)
    const last = this.state.activeStroke.points.at(-1)
    if (!interrupted && (x !== last.x || y !== last.y)) this.move(e)
    this.state.activeStroke.interrupted = interrupted
    this.state = handleTouchEnd(this.state, this.time(e))
    this.pointer = null
    this.paint()
    this.changed(interrupted)
  }
  paint() {
    cancelAnimationFrame(this.frame)
    this.frame = null
    const { width, height } = this.canvas
    const ctx = this.canvas.getContext('2d')
    ctx.resetTransform()
    ctx.clearRect(0, 0, width, height)
    const { strokes, activeStroke, canvasWidth, canvasHeight } = this.state
    if (!canvasWidth) return
    ctx.scale(width / canvasWidth, height / canvasHeight)
    for (const stroke of strokes) draw(ctx, stroke)
    if (activeStroke) draw(ctx, activeStroke)
  }

  async capture() {
    if (this.busy || !this.count) throw Error('Finish a stroke before saving.')
    const {
      strokes,
      canvasWidth,
      canvasHeight,
      imageWidth,
      imageHeight,
      pixelRatio,
      screenWidth,
      screenHeight,
      attemptStart,
    } = this.state
    const errors = validateRecordedStrokes(strokes, canvasWidth, canvasHeight)
    if (errors.length) throw Error(errors[0])
    // Only the transparent ink bitmap is copied at native resolution. No DOM or reference layer.
    const raw = document.createElement('canvas')
    raw.width = imageWidth
    raw.height = imageHeight
    const ctx = raw.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, imageWidth, imageHeight)
    ctx.drawImage(this.canvas, 0, 0)
    const png = await new Promise((resolve) => raw.toBlob(resolve, 'image/png'))
    if (!png?.size) throw Error('Could not encode handwriting. Your draft is still here.')
    return {
      png: await png.arrayBuffer(),
      data: {
        strokes,
        canvasWidth,
        canvasHeight,
        imageWidth,
        imageHeight,
        pixelRatio,
        screenWidth,
        screenHeight,
        strokeWidth: strokes[0].strokeWidth,
        durationMs: getDurationMs(this.state),
        capturedAt: new Date(attemptStart).toISOString(),
      },
    }
  }
}
