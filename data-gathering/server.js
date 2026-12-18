import { createServer } from 'node:http'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'

const read = (path) => readFileSync(new URL(path, import.meta.url))
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.json': 'application/json',
  '.html': 'text/html',
}
const registry = JSON.parse(read('assets/registry.json'))
const files = new Map([
  ['/', read('index.html')],
  ['/zip.js', read('node_modules/fflate/esm/browser.js')],
  ['/assets/registry.json', read('assets/registry.json')],
  ['/assets/baya.png', read('assets/baya.png')],
])
for (const name of readdirSync(new URL('./src/', import.meta.url))) {
  if (/^[a-z-]+\.(js|css)$/.test(name)) files.set('/src/' + name, read('src/' + name))
}
for (const { id, sha256 } of registry.glyphs) {
  const path = 'assets/guides/' + id + '.png'
  const bytes = read(path)
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw Error('Guide mismatch: ' + id)
  files.set('/' + path, bytes)
}
const worker = read('worker.js')
const hash = createHash('sha256').update(worker)
for (const [url, data] of files) hash.update(url).update(data)
const cache = 'baya-collection-' + hash.digest('hex').slice(0, 16)
files.set(
  '/worker.js',
  'const cacheName = ' +
    JSON.stringify(cache) +
    ', paths = ' +
    JSON.stringify([...files.keys()]) +
    ';\n' +
    worker,
)

export function server() {
  return createServer((req, res) => {
    const path = req.url.split('?')[0]
    if (!files.has(path) || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, {
      'Content-Type': types[extname(path) || '.html'],
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    })
    res.end(files.get(path))
  })
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lan = process.argv.includes('--lan')
  const port = Number(process.env.PORT || 4176)
  server().listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
    console.log('BAYA collection  http://127.0.0.1:' + port + '/')
    if (lan)
      for (const ip of Object.values(networkInterfaces()).flat()) {
        if (ip.family === 'IPv4' && !ip.internal) console.log('LAN  http://' + ip.address + ':' + port + '/')
      }
  })
}
