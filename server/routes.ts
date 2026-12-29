// Every request that is answered with data. The computer's server and the phone app both use this one list.
import { iso } from '../shared/logic.ts'
import type { Pick } from '../shared/merge.ts'
import type { Op } from '../shared/schema.ts'
import { Bad, type Store } from './store.ts'

const MB = 1024 * 1024
export type Ask = { method: string; url: URL; /** The request's body, up to a size. */ read: (limit: number) => Promise<Uint8Array>; /** A passphrase sent with a file. */ pass?: string }
/** Returns the answer as data, or as bytes for a file to save. */
export async function answer(store: Store, { method, url, read, pass }: Ask): Promise<unknown> {
  const route = `${method} ${url.pathname}`, q = url.searchParams
  const json = async (): Promise<any> => { try { return JSON.parse(new TextDecoder().decode(await read(20 * MB))) ?? {} } catch (e) { if (e instanceof Bad) throw e; throw new Bad('Could not read that request') } }
  if (route === 'GET /api/state') return store.state()
  if (route === 'POST /api/batch') { const b = await json(); if (!Array.isArray(b.ops) || !b.ops.length) throw new Bad('Nothing to save'); return store.batch(b.ops as Op[]) }
  if (route === 'PUT /api/settings') { store.setSettings(await json()); return { settings: store.state().settings } }
  if (method === 'GET' && url.pathname.startsWith('/api/history/')) return store.history(url.pathname.slice(13))
  if (route === 'POST /api/files') return store.addFile(await read(200 * MB), q.get('name') || 'file', { document: q.get('document') ?? undefined, kind: q.get('kind') ?? undefined, title: q.get('title') ?? undefined, links: (q.get('links') ?? '').split(',').filter(Boolean) })
  if (route === 'POST /api/import') return store.importZip(await read(2000 * MB), pass)
  if (route === 'POST /api/restore') return store.restoreBackup(String((await json()).name))
  if (route === 'POST /api/backup') { const bytes = await store.exportWhole(String((await json()).pass ?? '')); store.setSettings({ last_export: iso(new Date()) }); return bytes }
  if (route === 'POST /api/share') { const b = await json(); if (b.pick !== null && !Array.isArray(b.pick)) throw new Bad('Choose what to share'); return (await store.share(b.pick, String(b.pass ?? ''), String(b.from ?? ''))).bytes }
  if (route === 'POST /api/share/open') return store.openShare(await read(2000 * MB), pass)
  if (route === 'POST /api/share/join') { const b = await json(); return store.joinShare(String(b.token), (b.choices ?? {}) as Record<string, Pick>) }
  throw new Bad('Not found', 404)
}
