// IndexedDB is origin-local. One atomic write updates a session and any associated sample.
export function uuid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  return Array.from(
    bytes,
    (b, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + b.toString(16).padStart(2, '0'),
  ).join('')
}

let db
export function openCollection() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('baya-handwriting-standalone', 1)
    request.onupgradeneeded = () => {
      const database = request.result
      database.createObjectStore('sessions', { keyPath: 'sessionId' })
      database.createObjectStore('samples', { keyPath: 'sampleId' }).createIndex('session', 'sessionId')
      database.createObjectStore('images')
    }
    request.onsuccess = () => {
      db = request.result
      resolve()
    }
    request.onerror = () => reject(request.error)
  })
}

function read(store, query) {
  return new Promise((resolve, reject) => {
    const request = query(db.transaction(store).objectStore(store))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
export const sessions = () => read('sessions', (s) => s.getAll())
export const samples = (id) => read('samples', (s) => s.index('session').getAll(id))
export async function imageFor(id) {
  const bytes = await read('images', (s) => s.get(id))
  if (!bytes?.byteLength) throw Error('No saved image for this sample.')
  return new Blob([bytes], { type: 'image/png' })
}

export function createSession(session) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sessions', 'readwrite')
    tx.oncomplete = () => resolve(session)
    tx.onabort = () => reject(tx.error)
    tx.objectStore('sessions').add(session)
  })
}

// Revision checks also protect a draft opened in two browser tabs.
export function commit(session, { add, png, review, remove } = {}) {
  const snapshot = structuredClone(session)
  session.revision++
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['sessions', 'samples', 'images'], 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error || Error('Session changed in another tab. Reload before continuing.'))
    const store = tx.objectStore('sessions')
    const rows = tx.objectStore('samples')
    const images = tx.objectStore('images')
    const current = store.get(snapshot.sessionId)
    current.onsuccess = () => {
      if (current.result?.revision !== snapshot.revision) return tx.abort()
      snapshot.revision++
      store.put(snapshot)
      if (add) {
        if (add.sessionId !== snapshot.sessionId || !png?.byteLength) return tx.abort()
        rows.add(add)
        images.add(png, add.sampleId)
      }
      if (review || remove) {
        const id = review?.sampleId || remove
        const check = rows.get(id)
        check.onsuccess = () => {
          if (check.result?.sessionId !== snapshot.sessionId) return tx.abort()
          if (review) rows.put(review)
          else {
            rows.delete(id)
            images.delete(id)
          }
        }
      }
    }
  })
}

// Take one consistent snapshot, even when another tab is reviewing samples.
export function snapshot(sessionId) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['samples', 'images', 'sessions'])
    const records = tx.objectStore('samples')
    const request = sessionId ? records.index('session').getAll(sessionId) : records.getAll()
    const sessions = tx.objectStore('sessions').getAll()
    const images = new Map()
    request.onsuccess = () => {
      for (const { sampleId } of request.result) {
        const img = tx.objectStore('images').get(sampleId)
        img.onsuccess = () => images.set(sampleId, img.result)
      }
    }
    tx.oncomplete = () =>
      resolve({
        rows: request.result,
        images,
        sessions: sessions.result.filter((s) => !sessionId || s.sessionId === sessionId),
      })
    tx.onabort = () => reject(tx.error)
  })
}
