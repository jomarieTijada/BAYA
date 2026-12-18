import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { chromium, webkit } from 'playwright-core'
import { unzipSync, strFromU8 } from 'fflate'
import { PNG } from 'pngjs'
import { server } from '../server.js'

async function setup(t, engine = chromium) {
  const s = server().listen(0, '127.0.0.1')
  t.after(() => s.close())
  await once(s, 'listening')
  const browser = await engine.launch(
    engine === chromium
      ? { channel: process.env.CHROME_CHANNEL || 'chrome' }
      : { executablePath: process.env.WEBKIT_PATH },
  )
  t.after(() => browser.close())
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  const p = await context.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('dialog', async (d) => {
    if (d.type() !== 'confirm') errors.push(d.message())
    await d.accept()
  })
  t.after(() => assert.deepEqual(errors, []))
  p.setDefaultTimeout(6000)
  await p.goto('http://127.0.0.1:' + s.address().port + '/')
  await ready(p)
  return p
}
const ready = (p) => p.waitForSelector('main:not([inert])')
const bbox = async (p) => {
  await p.locator('#ink').scrollIntoViewIfNeeded()
  return p.locator('#ink').boundingBox()
}
async function tap(p, x = 0.25, y = 0.25) {
  const r = await bbox(p)
  await p.touchscreen.tap(r.x + r.width * x, r.y + r.height * y)
}
async function line(p) {
  const r = await bbox(p)
  await p.mouse.move(r.x + r.width * 0.05, r.y + r.height * 0.6)
  await p.mouse.down()
  await p.mouse.move(r.x + r.width * 0.95, r.y + r.height * 0.6, { steps: 8 })
  await p.mouse.up()
}
async function save(p, count, next = false) {
  await p.click(next ? '#next' : '#save')
  await p.waitForFunction((n) => document.querySelector('#count').textContent === String(n), count)
}
async function archive(p, scope = 'one') {
  await p.click('#export')
  const pending = p.waitForEvent('download')
  await p.click('#' + scope)
  const download = await pending
  const files = unzipSync(readFileSync(await download.path()))
  const json = (path) => JSON.parse(strFromU8(files[path]))
  const manifest = json('manifest.json')
  assert.equal(json('metadata.json').normalization.version, 1)
  const records = [...json('attempts.json'), ...json('words.json')]
  assert.equal(manifest.length, records.length)
  assert.equal(json('metadata.json').totalImageCount, records.length)
  assert.equal(Object.keys(files).length, 5 + records.length * 2)
  assert.equal(new Set(records.map((r) => r.sampleId)).size, records.length)
  for (const r of records) {
    const { strokes, ...entry } = r
    assert.deepEqual(
      manifest.find((m) => m.sampleId === r.sampleId),
      entry,
    )
    assert.equal(r.imageUri, 'images/attempt_' + r.attemptId + '.png')
    assert.equal(r.sampleId, r.attemptId)
    const trace = json(r.strokeUri)
    assert.deepEqual(trace.strokes, strokes)
    assert.deepEqual(trace.boxes, r.boxes)
    const shortSide = Math.min(r.canvasWidth, r.canvasHeight)
    assert.equal(trace.normalizedStrokeWidth, r.strokeWidth / shortSide)
    assert.equal(r.normalizedStrokeWidth, trace.normalizedStrokeWidth)
    for (const stroke of strokes) {
      assert.equal(stroke.normalizedStrokeWidth, stroke.strokeWidth / shortSide)
      for (const point of stroke.points) {
        assert.equal(point.normalizedX, point.x / r.canvasWidth)
        assert.equal(point.normalizedY, point.y / r.canvasHeight)
      }
    }
    for (const box of r.boxes) {
      assert.equal(box.normalizedX, box.x / r.canvasWidth)
      assert.equal(box.normalizedWidth, box.width / r.canvasWidth)
      assert.equal(box.normalizedHeight, 1)
    }
    const png = PNG.sync.read(Buffer.from(files[r.imageUri]))
    assert.equal(png.width, r.imageWidth)
    assert.equal(png.height, r.imageHeight)
    assert.equal(strokes[0].points[0].t, 0)
    assert.equal(strokes.at(-1).endedAtMs, r.durationMs)
    assert.ok(Date.parse(r.capturedAt) <= r.createdAt + 2)
    assert.ok(r.captureVersion)
  }
  return { files, records, meta: json('metadata.json') }
}

test('Guided touch, refresh, offline, pen widths, human review and exact clean PNG', async (t) => {
  const p = await setup(t)
  await p.waitForFunction(() => navigator.serviceWorker.controller)
  await p.selectOption('#target', 'be_bi')
  await p.selectOption('#category', 'kudlit')
  assert.ok(await p.locator('#guides img').isVisible())
  await tap(p)
  await tap(p, 0.4, 0.7)
  await p.click('#undo')
  await p.click('#clear')
  assert.ok(await p.isDisabled('#save'))
  await tap(p)
  await p.waitForFunction(() => document.querySelector('#strokes').textContent === '1 stroke')
  await p.context().setOffline(true)
  await p.reload()
  await ready(p)
  assert.equal(await p.textContent('#strokes'), '1 stroke')
  assert.equal(await p.inputValue('#target'), 'be_bi')
  const r = await bbox(p)
  await p.setViewportSize({ width: 820, height: 1024 })
  await p.selectOption('#width', '11')
  await tap(p, 0.75, 0.75)
  await save(p, 1, true)
  assert.equal(await p.inputValue('#target'), 'bo_bu')
  const raw = await archive(p)
  const row = raw.records[0]
  assert.equal(row.reviewStatus, 'unreviewed')
  assert.equal(row.observedClass, null)
  assert.equal(row.visualValid, null)
  assert.equal(row.sampleCategory, 'kudlit')
  assert.equal(row.targetClass, 'be_bi')
  assert.equal(row.collectionMode, 'guided')
  assert.equal(row.canvasWidth, r.width)
  assert.equal(row.imageWidth, Math.round(r.width * 2))
  assert.equal(row.strokes.length, 2)
  assert.deepEqual(
    row.strokes.map((s) => s.strokeWidth),
    [7, 11],
  )
  assert.equal(row.strokes[0].pointerType, 'touch')
  assert.equal(row.strokes[0].points.length, 1)
  const { width, height, data } = PNG.sync.read(Buffer.from(raw.files[row.imageUri]))
  const counts = [0, 0]
  for (let i = 0; i < width * height; i++) {
    assert.equal(data[4 * i + 3], 255)
    if (data[4 * i] === 255 && data[4 * i + 1] === 255 && data[4 * i + 2] === 255) continue
    const x = i % width,
      y = Math.floor(i / width)
    const j = x < width / 2 ? 0 : 1
    assert.ok(
      Math.hypot(x - width * (j ? 0.75 : 0.25), y - height * (j ? 0.75 : 0.25)) < 16,
      'Only two taps should be visible',
    )
    counts[j]++
  }
  assert.ok(counts[1] > counts[0] && counts[0] > 100)
  await p.click('#review')
  await p.click('#list button')
  await p.selectOption('#observed', 'ba')
  await p.selectOption('#visual', 'false')
  await p.click('#annotation .primary')
  await p.click('#reviewDialog [data-close]')
  const reviewed = await archive(p)
  assert.equal(reviewed.records[0].observedClass, 'ba')
  assert.equal(reviewed.records[0].targetClass, 'be_bi')
  assert.equal(reviewed.records[0].visualValid, false)
  assert.deepEqual(reviewed.files[row.imageUri], raw.files[row.imageUri])
})

test('Word layouts, isolated sessions, deletion and full ZIP', async (t) => {
  const p = await setup(t)
  const writer = await p.textContent('#writer')
  await p.selectOption('#kind', 'boxes')
  await p.selectOption('#target', 'kaibigan')
  assert.equal(await p.locator('#guides img').count(), 5)
  await line(p)
  await save(p, 1)
  await p.selectOption('#kind', 'continuous')
  await p.click('#independent')
  assert.equal(await p.locator('#guides img').first().isVisible(), false)
  assert.ok(await p.locator('#preview img').first().isVisible())
  await line(p)
  await tap(p)
  await save(p, 2)
  await p.click('#review')
  await p.click('#list button:first-child')
  await p.fill('#tokens', 'a so_su')
  await p.click('#annotation .primary')
  await p.click('#reviewDialog [data-close]')
  await p.click('#sessions')
  await p.click('#create .primary')
  await p.waitForSelector('#sessionDialog', { state: 'hidden' })
  assert.equal(await p.textContent('#count'), '0')
  await tap(p)
  await save(p, 1)
  const second = await archive(p)
  assert.equal(second.records.length, 1)
  assert.equal(second.records[0].participantId, writer)
  const { records, files, meta } = await archive(p, 'all')
  assert.equal(meta.sessions.length, 2)
  assert.equal(new Set(records.map((r) => r.sessionId)).size, 2)
  assert.equal(new Set(records.map((r) => r.participantId)).size, 1)
  assert.equal(records.length, 3)
  const [, boxed, continuous] = records
  assert.equal(boxed.targetClass, null)
  assert.equal(boxed.targetWord, 'kaibigan')
  assert.deepEqual(boxed.canonicalTokens, ['ka', 'e_i', 'be_bi', 'ga', 'n'])
  assert.equal(boxed.boxes.length, 5)
  assert.equal(boxed.strokes.length, 1)
  assert.ok(boxed.strokes[0].points.length >= 8)
  const png = PNG.sync.read(Buffer.from(files[boxed.imageUri]))
  for (let y = 0; y < png.height; y++)
    if (Math.abs(y / png.height - 0.6) > 0.05)
      assert.ok(png.data.subarray(y * png.width * 4, (y + 1) * png.width * 4).every((v) => v === 255))
  assert.equal(continuous.collectionMode, 'independent')
  assert.equal(continuous.boxes.length, 0)
  assert.equal(continuous.strokes.length, 2)
  assert.deepEqual(continuous.observedTokens, ['a', 'so_su'])
  await p.click('#review')
  await p.click('#list button')
  await p.click('#remove')
  await p.click('#reviewDialog [data-close]')
  assert.equal((await archive(p, 'all')).records.length, 2)
  await p.click('#sessions')
  await p.click('#sessionList button:last-child')
  await p.waitForSelector('#sessionDialog', { state: 'hidden' })
  assert.equal(await p.textContent('#count'), '2')
})

test(
  'WebKit touch, mobile widths, reference loading and persistence',
  { skip: !process.env.TEST_WEBKIT },
  async (t) => {
    const p = await setup(t, webkit)
    for (const width of [320, 375, 768, 1024]) {
      await p.setViewportSize({ width, height: 800 })
      for (const kind of ['character', 'continuous', 'boxes']) {
        await p.selectOption('#kind', kind)
        await p.selectOption('#target', kind === 'character' ? 'ro_ru' : 'kaibigan')
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        assert.ok(
          await p
            .locator('#guides img')
            .first()
            .evaluate((e) => e.naturalWidth > 0),
        )
      }
    }
    await tap(p)
    await save(p, 1)
    await p.reload()
    await ready(p)
    assert.equal(await p.textContent('#count'), '1')
  },
)

test('Pen pressure, double submission, competing tabs and insert-only IDs', async (t) => {
  const p = await setup(t)
  const stale = await p.context().newPage()
  stale.setDefaultTimeout(6000)
  await stale.goto(p.url())
  await ready(stale)
  await p.bringToFront()
  const r = await bbox(p)
  const cdp = await p.context().newCDPSession(p)
  const pen = (type, offset, force) =>
    cdp.send('Input.dispatchMouseEvent', {
      type,
      x: r.x + r.width * offset,
      y: r.y + r.height * 0.4,
      button: 'left',
      buttons: force ? 1 : 0,
      clickCount: 1,
      pointerType: 'pen',
      force,
    })
  await pen('mousePressed', 0.25, 0.5)
  await pen('mouseMoved', 0.55, 0.7)
  await pen('mouseReleased', 0.75, 0)
  await p.waitForFunction(() => document.querySelector('#draft').textContent === 'Draft saved')
  await p.evaluate(() => {
    const b = document.querySelector('#save')
    b.click()
    b.click()
  })
  await p.waitForFunction(() => document.querySelector('#count').textContent === '1')
  const { records } = await archive(p)
  const stroke = records[0].strokes[0]
  assert.equal(stroke.pointerType, 'pen')
  assert.ok(stroke.points.some((pt) => pt.pressure > 0.6))
  assert.equal(records.length, 1)
  const outcome = await p.evaluate(async () => {
    const db = await import('/src/storage.js')
    const [s] = await db.sessions()
    const [add] = await db.samples(s.sessionId)
    try {
      await db.commit(s, { add, png: new ArrayBuffer(2) })
    } catch (e) {
      return e.name
    }
  })
  assert.equal(outcome, 'ConstraintError')
  await stale.bringToFront()
  await tap(stale)
  await stale.waitForSelector('#error')
  assert.match(await stale.textContent('#error'), /another tab/)
  await p.bringToFront()
  assert.deepEqual((await archive(p)).records, records)
})

test('All references decode and stay inside the writing area at phone size', async (t) => {
  const p = await setup(t)
  await p.setViewportSize({ width: 360, height: 800 })
  const checked = await p.evaluate(async () => {
    const input = document.querySelector('#target')
    const result = []
    for (const { value } of Array.from(input.options)) {
      input.value = value
      input.dispatchEvent(new Event('change'))
      const img = document.querySelector('#guides img')
      await img.decode()
      const a = img.getBoundingClientRect(),
        b = document.querySelector('#ink').getBoundingClientRect()
      if (
        !img.naturalWidth ||
        !img.src.endsWith('/' + value + '.png') ||
        a.width <= 0 ||
        a.left < b.left ||
        a.top < b.top ||
        a.right > b.right ||
        a.bottom > b.bottom ||
        getComputedStyle(img).objectFit !== 'contain'
      )
        throw Error(value)
      result.push(value)
    }
    return result
  })
  assert.equal(checked.length, 63)
  await p.selectOption('#target', 'ra')
  assert.match(await p.textContent('#source'), /Legacy R/)
  await tap(p)
  await save(p, 1)
  assert.deepEqual((await archive(p)).records[0].referenceSources, ['collector-a3aa3c8'])
})
