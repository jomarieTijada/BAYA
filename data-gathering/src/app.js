import * as db from './storage.js'
import { Pad } from './pad.js'
import { byClass, newRecord, download } from './dataset.js'
import { BAYBAYIN_CLASSES, getCollectionProgress } from './protocol.js'

const $ = (id) => document.getElementById(id)
const categories = {
  unspecified: 'Unspecified',
  valid: 'Valid',
  variation: 'Natural variation',
  malformed: 'Malformed',
  extra_connected: 'Extra connected stroke',
  extra_disconnected: 'Extra separate stroke',
  missing: 'Missing element',
  kudlit: 'Incorrect kudlit',
  virama: 'Incorrect or missing virama',
  other: 'Other error',
}
const pretty = (id) => id.replaceAll('_', '/').toUpperCase()
const anon = () => 'P-' + db.uuid().replaceAll('-', '').slice(0, 12).toUpperCase()
const when = (t) => new Date(t).toLocaleString()
const option = (value, text) => new Option(text, value)
const sessionCode = (s) => s.sessionId.slice(0, 8)
const sessionKey = 'baya.collection.session'
const pendingKey = 'baya.collection.pending'
let pendingRevision = 0
let registry,
  session,
  rows,
  busy = false,
  failed = false,
  timer
const art = new Map()
const pad = new Pad(
  $('ink'),
  $('width'),
  (interrupted) => {
    draft()
    if (interrupted) notify('Interrupted stroke kept. Undo to remove it.')
  },
  controls,
)

function notify(text) {
  clearTimeout(timer)
  $('notice').textContent = text
  $('notice').hidden = false
  timer = setTimeout(() => ($('notice').hidden = true), 2600)
}
function report(error, fatal = false) {
  const message = error.message || String(error)
  if (fatal) {
    failed = true
    pad.enabled = false
    document.querySelector('main').inert = true
    document.querySelectorAll('dialog[open]').forEach((d) => d.close())
    $('error').textContent = 'Collection paused. ' + message + ' Export saved data before reloading.'
    $('error').hidden = false
  } else alert(message)
}
function action(task) {
  return async (event) => {
    event?.preventDefault()
    if (busy || pad.busy) return
    busy = true
    controls()
    try {
      await task(event)
    } catch (e) {
      report(e)
    } finally {
      busy = false
      controls()
    }
  }
}
function controls() {
  const locked = busy || failed || !session || pad.busy
  pad.enabled = !locked
  for (const id of ['guided', 'independent', 'kind', 'target']) $(id).disabled = locked || !!pad.count
  for (const id of ['undo', 'clear', 'save', 'next']) $(id).disabled = locked || !pad.count
  for (const id of ['width', 'category', 'review', 'sessions']) $(id).disabled = locked
  $('export').disabled = busy || pad.busy || !session
  $('strokes').textContent = pad.count + ' stroke' + (pad.count === 1 ? '' : 's')
}

async function persist(next, change) {
  try {
    await db.commit(next, change)
  } catch (e) {
    report(e, true)
    throw e
  }
}
function draft() {
  session.draft = pad.count ? pad.state : null
  controls()
  const writing = persist(session)
  const revision = (pendingRevision = session.revision)
  $('draft').textContent = 'Saving…'
  writing
    .then(() => {
      if (pendingRevision !== revision) return
      pendingRevision = 0
      $('draft').textContent = pad.count ? 'Draft saved' : ''
    })
    .catch(() => {})
}

// An immediate reload may interrupt IndexedDB. Keep only the last completed
// stroke state in this tab until startup can compare it with the committed copy.
window.addEventListener('pagehide', () => {
  if (!pendingRevision || failed) return
  try {
    sessionStorage.setItem(pendingKey, JSON.stringify(session))
  } catch {}
})

function targets() {
  return session.kind === 'character' ? BAYBAYIN_CLASSES : registry.words.map((w) => w.word)
}
function showPrompt() {
  const isWord = session.kind !== 'character'
  const guided = session.mode === 'guided'
  const tokens = isWord ? registry.words.find((w) => w.word === session.target).tokens : [session.target]
  const glyphs = tokens.map((id) => registry.glyphs.find((g) => g.id === id))
  for (const id of ['kind', 'width', 'category']) $(id).value = session[id]
  $('target').replaceChildren(...targets().map((t) => option(t, isWord ? t : pretty(t))))
  $('target').value = session.target
  $('title').textContent = isWord ? session.target : pretty(session.target)
  $('hint').textContent = isWord
    ? tokens.map(pretty).join(' · ')
    : {
        above: 'Upper kudlit',
        below: 'Lower kudlit',
        none: 'Consonant',
        virama: 'Virama',
        not_applicable: 'Vowel',
      }[glyphs[0].modifier]
  $('source').textContent =
    glyphs[0].origin === 'gavino-png' ? 'Mini Gavino · PNG reference' : 'Legacy R guide · BAYA collector'
  $('guided').setAttribute('aria-pressed', guided)
  $('independent').setAttribute('aria-pressed', !guided)
  $('sheet').className = [session.kind, isWord ? 'word' : '', session.mode].join(' ')
  $('preview').parentElement.classList.toggle('word-prompt', isWord)
  $('preview').replaceChildren(...tokens.map((id) => art.get(id).cloneNode()))
  $('guides').replaceChildren(
    ...tokens.map((id) => {
      const cell = document.createElement('div')
      cell.append(art.get(id).cloneNode())
      return cell
    }),
  )
  pad.restore(session.draft)
  $('draft').textContent = pad.count ? 'Draft saved' : ''
  progress()
  controls()
}
function progress() {
  $('count').textContent = rows.length
  const ids = byClass(rows)
  const stats = getCollectionProgress(ids)
  const isWord = session.kind !== 'character'
  const words = rows.filter((r) => r.targetWord)
  const done = isWord ? new Set(words.map((r) => r.targetWord)).size : stats.completedAttemptCount
  const goal = isWord ? registry.words.length : stats.expectedAttemptCount
  $('bar').max = goal
  $('bar').value = done
  $('goal').textContent = isWord ? 'Distinct words' : 'Character samples'
  $('total').textContent = done + ' / ' + goal
  $('detail').textContent = isWord
    ? words.length + ' word samples · both layouts'
    : (ids[session.target]?.length || 0) + ' for ' + pretty(session.target) + ' · Goal of 5 per class'
}
function configure(changes) {
  Object.assign(session, changes)
  showPrompt()
  draft()
}
$('kind').onchange = () => {
  session.kind = $('kind').value
  configure({ target: targets()[0] })
}
$('target').onchange = () => configure({ target: $('target').value })
for (const mode of ['guided', 'independent']) $(mode).onclick = () => configure({ mode })
for (const id of ['width', 'category'])
  $(id).onchange = () => {
    session[id] = $(id).value
    draft()
  }
$('clear').onclick = () => {
  pad.restore(null)
  draft()
}
$('undo').onclick = () => {
  pad.undo()
  draft()
}

async function save(advance) {
  const { png, data } = await pad.capture()
  const next = structuredClone(session)
  const add = newRecord(next, registry, data)
  next.draft = null
  next.category = 'unspecified'
  const choices = targets()
  if (advance) next.target = choices[(choices.indexOf(session.target) + 1) % choices.length]
  await persist(next, { add, png })
  session = next
  rows.unshift(add)
  showPrompt()
  notify('Saved ' + (add.targetWord || pretty(add.targetClass)) + ' · ' + rows.length + ' in session')
}
$('save').onclick = action(() => save(false))
$('next').onclick = action(() => save(true))

async function resume(selected) {
  rows = (await db.samples(selected.sessionId)).sort((a, b) => b.createdAt - a.createdAt)
  session = selected
  localStorage.setItem(sessionKey, session.sessionId)
  $('writer').textContent = session.participantId
  $('code').textContent = 'Session ' + sessionCode(session)
  showPrompt()
  $('sessionDialog').close()
}
async function create(participantId) {
  await resume(
    await db.createSession({
      sessionId: db.uuid(),
      participantId,
      revision: 0,
      startedAt: Date.now(),
      mode: 'guided',
      kind: 'character',
      target: 'a',
      category: 'unspecified',
      width: '7',
      draft: null,
      ordinals: {},
    }),
  )
}
function item(title, subtitle, handler) {
  const button = document.createElement('button')
  const body = document.createElement('span')
  const note = document.createElement('small')
  note.textContent = subtitle
  body.append(title, note)
  button.append(body)
  button.onclick = action(handler)
  return button
}
$('generate').onclick = () => ($('participant').value = anon())
$('create').onsubmit = action(() => create($('participant').value))
$('sessions').onclick = action(async () => {
  $('participant').value = session.participantId
  const all = (await db.sessions()).sort((a, b) => b.startedAt - a.startedAt)
  $('sessionList').replaceChildren(
    ...all.map((s) =>
      item(
        s.participantId + ' · ' + sessionCode(s) + (s.sessionId === session.sessionId ? ' (active)' : ''),
        when(s.startedAt) + (s.draft ? ' · Draft saved' : ''),
        () => resume(s),
      ),
    ),
  )
  $('sessionDialog').showModal()
})
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close()

let page = 0,
  selected,
  urls = []
const pageSize = 8
function releaseImages() {
  urls.forEach((url) => URL.revokeObjectURL(url))
  urls = []
}
$('reviewDialog').onclose = releaseImages
async function review() {
  releaseImages()
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  page = Math.max(0, Math.min(page, pages - 1))
  $('prevPage').disabled = page === 0
  $('nextPage').disabled = page === pages - 1
  $('page').textContent = page + 1 + ' / ' + pages
  $('reviewTitle').textContent =
    session.participantId +
    ' · ' +
    rows.length +
    ' saved · ' +
    rows.filter((r) => r.reviewStatus === 'unreviewed').length +
    ' unreviewed'
  const items = await Promise.all(
    rows.slice(page * pageSize, (page + 1) * pageSize).map(async (row) => {
      const url = URL.createObjectURL(await db.imageFor(row.sampleId))
      urls.push(url)
      const title =
        (row.targetWord || pretty(row.targetClass)) + ' · ' + row.collectionMode + ' · ' + row.layoutMode
      const button = item(title, categories[row.sampleCategory] + ' · ' + row.reviewStatus, () =>
        edit(row, url, title),
      )
      const img = new Image()
      img.src = url
      img.alt = ''
      button.prepend(img)
      return button
    }),
  )
  $('list').replaceChildren(...items)
  if (!$('reviewDialog').open) $('reviewDialog').showModal()
}
$('review').onclick = action(async () => {
  page = 0
  await review()
})
$('prevPage').onclick = action(() => {
  page--
  return review()
})
$('nextPage').onclick = action(() => {
  page++
  return review()
})
function edit(row, url, title) {
  selected = row
  $('editTitle').textContent = title
  $('facts').textContent =
    when(row.createdAt) +
    ' · ' +
    row.strokes.length +
    ' strokes · ' +
    row.imageWidth +
    ' × ' +
    row.imageHeight +
    ' px'
  $('saved').src = url
  $('classification').value = row.sampleCategory
  $('observedLabel').hidden = !!row.targetWord
  $('tokensLabel').hidden = !row.targetWord
  $('observed').value = row.observedClass ?? ''
  $('tokens').value = row.observedTokens?.join(' ') ?? ''
  $('visual').value = String(row.visualValid)
  $('sequence').value = String(row.strokeValid)
  $('editDialog').showModal()
}
async function update(change) {
  const next = structuredClone(session)
  await persist(next, change)
  session = next
  rows = change.remove
    ? rows.filter((r) => r !== selected)
    : rows.map((r) => (r === selected ? change.review : r))
  $('editDialog').close()
  progress()
  await review()
}
$('remove').onclick = action(async () => {
  if (confirm('Permanently delete this sample, including its PNG and strokes?'))
    await update({ remove: selected.sampleId })
})
$('annotation').onsubmit = action(async () => {
  const tokens = $('tokens').value.trim()
  const observedTokens = selected.targetWord && tokens ? tokens.split(/\s+/) : null
  if (observedTokens?.some((id) => !BAYBAYIN_CLASSES.includes(id)))
    throw Error('Use registry IDs such as a, be_bi or n.')
  await update({
    review: {
      ...selected,
      sampleCategory: $('classification').value,
      reviewStatus: 'reviewed',
      observedClass: selected.targetClass ? $('observed').value || null : null,
      observedTokens,
      visualValid: JSON.parse($('visual').value),
      strokeValid: JSON.parse($('sequence').value),
      reviewedAt: Date.now(),
      rubricVersion: 'manual-1',
    },
  })
})
$('export').onclick = () => {
  $('one').disabled = !rows.length
  $('exportDialog').showModal()
}
for (const id of ['one', 'all'])
  $(id).onclick = action(async () => {
    const count = await download(id === 'one' ? session.sessionId : null, registry)
    $('exportDialog').close()
    notify('ZIP prepared · ' + count + ' samples')
  })

async function start() {
  controls()
  registry = await (await fetch('/assets/registry.json')).json()
  if (registry.glyphs.map((g) => g.id).join() !== BAYBAYIN_CLASSES.join())
    throw Error('Label registry mismatch.')
  await Promise.all(
    registry.glyphs.map(async (g) => {
      const img = new Image()
      img.alt = pretty(g.id)
      img.src = '/assets/guides/' + g.id + '.png'
      await img.decode()
      art.set(g.id, img)
    }),
  )
  for (const id of ['category', 'classification'])
    $(id).replaceChildren(...Object.entries(categories).map(([k, v]) => option(k, v)))
  $('observed').replaceChildren(option('', 'Unclear / unknown'), ...BAYBAYIN_CLASSES.map((t) => option(t, t)))
  for (const id of ['visual', 'sequence'])
    $(id).replaceChildren(option('null', 'Uncertain'), option('true', 'Valid'), option('false', 'Invalid'))
  await db.openCollection()
  const all = await db.sessions()
  const active = all.find((s) => s.sessionId === localStorage.getItem(sessionKey))
  const pending = JSON.parse(sessionStorage.getItem(pendingKey))
  if (active && pending?.sessionId === active.sessionId && active.revision < pending.revision) {
    // Replay uncommitted draft fields only. Saved samples and ordinals are authoritative.
    for (const key of ['mode', 'kind', 'target', 'category', 'width', 'draft']) active[key] = pending[key]
    await db.commit(active)
  }
  sessionStorage.removeItem(pendingKey)
  if (active) await resume(active)
  else await create(anon())
  document.querySelector('main').inert = false
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('/worker.js')
      .then(() => navigator.serviceWorker.ready)
      .then(() => ($('storage').textContent = 'Offline ready'))
      .catch(() => ($('storage').textContent = 'Online launch only'))
  }
}
start().catch((e) => report(e, true))
