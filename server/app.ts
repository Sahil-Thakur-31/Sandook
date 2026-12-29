import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type RequestListener, type ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { addDays, calendar, iso, makeIndex, toIcs } from '../shared/logic.ts'
import type { Rec } from '../shared/schema.ts'
import { answer } from './routes.ts'
import { Bad, Store } from './store.ts'

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json', '.json': 'application/json' }
/** Only types the browser shows without running anything may open in a tab. Everything else downloads. */
const INLINE = /^(application\/pdf|image\/(png|jpeg|webp|gif)|text\/plain)/
const MB = 1024 * 1024

async function body(req: IncomingMessage, limit: number) {
  const parts: Buffer[] = []; let n = 0
  for await (const c of req) { n += c.length; if (n > limit) throw new Bad(`That file is larger than ${Math.round(limit / MB)} MB`, 413); parts.push(c) }
  return Buffer.concat(parts)
}

export function createApp(store: Store, o: { dist?: string; fallback?: RequestListener } = {}) {
  const send = (res: ServerResponse, data: unknown, status = 200) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)) }

  async function api(req: IncomingMessage, res: ServerResponse, url: URL) {
    const route = `${req.method} ${url.pathname}`
    if (route === 'GET /api/export.zip') {
      res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="gharbook-${iso(new Date())}.zip"`, 'cache-control': 'no-store' })
      await store.exportZip(c => new Promise((ok, no) => { if (res.destroyed) return no(new Error('Download cancelled')); res.write(c, e => e ? no(e) : ok()) }))
      store.setSettings({ last_export: iso(new Date()) })
      return res.end()
    }
    if (route === 'GET /api/calendar.ics') {
      const from = addDays(iso(new Date()), -1), items = calendar(makeIndex(store.state().records as Rec[]), iso(new Date())).filter(c => (c.end ?? c.date) >= from && !c.done && !c.tentative)
      res.writeHead(200, { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="gharbook.ics"', 'cache-control': 'no-store' })
      return res.end(toIcs(items, new Date()))
    }
    const pass = req.headers['x-pass'], out = await answer(store, { method: req.method ?? 'GET', url, read: limit => body(req, limit), pass: typeof pass === 'string' ? decodeURIComponent(pass) : undefined })
    if (!(out instanceof Uint8Array)) return send(res, out)
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': out.length, 'cache-control': 'no-store' }); res.end(out)
  }

  function file(res: ServerResponse, url: URL) {
    const f = store.file(url.pathname.slice(7))
    if (!f) throw new Bad('That file is missing from the data folder', 404)
    const inline = INLINE.test(f.mime) && !url.searchParams.has('download')
    res.writeHead(200, { 'content-type': f.mime, 'content-length': statSync(f.full).size, 'cache-control': 'private, no-cache', 'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}` })
    createReadStream(f.full).on('error', () => res.destroy()).pipe(res)
  }

  function asset(res: ServerResponse, url: URL) {
    const root = o.dist!, wanted = normalize(join(root, decodeURIComponent(url.pathname)))
    const ok = wanted.startsWith(root + sep) && extname(wanted) && existsSync(wanted)
    if (!ok && extname(url.pathname)) throw new Bad('Not found', 404)
    const path = ok ? wanted : join(root, 'index.html')
    if (!existsSync(path)) throw new Bad('The app has not been built yet. Run: npm run build', 503)
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'content-security-policy': "default-src 'self'; img-src 'self' blob: data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" })
    res.end(readFileSync(path))
  }

  return createServer(async (req, res) => {
    try {
      // Personal records live here, so other websites must not reach this server through the browser:
      // the Host check stops DNS rebinding, the custom header and Sec-Fetch-Site stop cross-site requests.
      const host = req.headers.host ?? ''
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) throw new Bad('Gharbook only answers on this computer', 403)
      const url = new URL(req.url ?? '/', `http://${host}`), site = req.headers['sec-fetch-site']
      const isPrivate = url.pathname.startsWith('/api/') || url.pathname.startsWith('/files/')
      if (isPrivate && (site === 'cross-site' || site === 'same-site')) throw new Bad('Blocked a request from another site', 403)
      if (isPrivate && req.method !== 'GET' && req.headers['x-gharbook'] !== '1') throw new Bad('Blocked a request from outside the app', 403)
      res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer')
      if (url.pathname.startsWith('/api/')) return await api(req, res, url)
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new Bad('Not found', 404)
      if (url.pathname.startsWith('/files/')) return file(res, url)
      if (o.fallback) return o.fallback(req, res)
      asset(res, url)
    } catch (e) {
      const known = e instanceof Bad
      if (!known) console.error(e)
      if (res.headersSent) return res.destroy()
      // Unread upload data would otherwise stall the connection.
      if (!req.readableEnded) res.setHeader('connection', 'close')
      send(res, { error: known ? e.message : 'Something went wrong on the server. Details are in its window.', fields: known ? e.fields : undefined }, known ? e.status : 500)
    }
  })
}
