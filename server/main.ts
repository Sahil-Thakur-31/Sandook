import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import type { RequestListener } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { iso } from '../shared/logic.ts'
import { createApp } from './app.ts'
import { Store } from './store.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), dev = process.argv.includes('--dev'), open = process.argv.includes('--open')
const port = Number(process.env.GHARBOOK_PORT ?? 4700), address = `http://localhost:${port}`
const launch = () => { if (open) execFile('cmd', ['/c', 'start', '', address], () => {}) }

// Double-clicking the launcher twice should open the running app, not fail.
const running = await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(1500) }).then(r => r.ok, () => false)
if (running) { console.log(`Gharbook is already running at ${address}`); launch(); process.exit(0) }

const store = new Store(resolve(process.env.GHARBOOK_DATA ?? join(root, 'data')))
const backup = () => { try { store.dailyBackup(iso(new Date())); store.sweep() } catch (e) { console.error('Daily backup failed:', e) } }
backup(); setInterval(backup, 3600e3).unref()

let fallback: RequestListener | undefined
if (dev) {
  const { createServer } = await import('vite')
  const vite = await createServer({ root, server: { middlewareMode: true, ws: { host: '127.0.0.1', port: port + 1 } as any } })
  fallback = vite.middlewares
} else if (!existsSync(join(root, 'dist', 'index.html'))) { console.error('The app has not been built yet. Run: npm run build'); process.exit(1) }

const server = createApp(store, { dist: join(root, 'dist'), fallback })
server.on('error', (e: NodeJS.ErrnoException) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is used by another program. Set GHARBOOK_PORT to a free one.` : e); process.exit(1) })
server.listen(port, '127.0.0.1', () => { console.log(`Gharbook is running at ${address}\nYour data is in ${store.dir}\nKeep this window open while you use it.`); launch() })
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(s, () => { store.close(); process.exit(0) })
