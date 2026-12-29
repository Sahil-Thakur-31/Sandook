import { useEffect, useState, useSyncExternalStore } from 'react'
import { addDays, iso, makeIndex, type Index, type Settings } from '../shared/logic.ts'
import type { Rec, RecordType } from '../shared/schema.ts'
import { turnPage } from './motion.ts'

/** True inside the Android app, where everything is stored on the phone itself. */
export const PHONE = import.meta.env.MODE === 'phone'
export const DEVICE = PHONE ? 'phone' : 'computer'
export type HistoryRow = { at: string; record: string; field: string; from: unknown; to: unknown }
export type State = { ready: boolean; failed: string | null; records: Rec[]; settings: Settings; history: HistoryRow[]; backups: { name: string; size: number; at: string }[]; dir: string }
export type Op = { op: 'create'; type: RecordType; id?: string; parent?: string | null; data: Record<string, unknown> } | { op: 'update'; id: string; data: Record<string, unknown> } | { op: 'delete' | 'restore' | 'purge'; id: string }
export class ApiError extends Error { fields: Record<string, string>; constructor(m: string, fields: Record<string, string> = {}) { super(m); this.fields = fields } }

let state: State = { ready: false, failed: null, records: [], settings: {}, history: [], backups: [], dir: '' }
const subs = new Set<() => void>()
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
export const useApp = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => state)
const cache = new WeakMap<Rec[], Index>()
export const indexOf = (r: Rec[]) => { let ix = cache.get(r); if (!ix) cache.set(r, ix = makeIndex(r)); return ix }
export const useIx = () => indexOf(useApp().records)
export const getIx = () => indexOf(state.records)

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let r: Response
  try { r = await fetch(path, { ...init, headers: { 'x-gharbook': '1', ...init.headers } }) } catch { throw new ApiError('Gharbook is not running. Start it again, then retry. Nothing on this page was saved.') }
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new ApiError(data.error ?? 'Something went wrong', data.fields)
  return data
}
const merge = (changed: Rec[], purged: string[] = []) => {
  const m = new Map(state.records.map(r => [r.id, r]))
  for (const r of changed) m.set(r.id, r)
  for (const id of purged) m.delete(id)
  return [...m.values()]
}
export async function load() { try { set({ ...(await call<Omit<State, 'ready' | 'failed'>>('/api/state')), ready: true, failed: null }) } catch (e) { set({ failed: (e as Error).message }) } }
export async function save(ops: Op[]) {
  const r = await call<{ records: Rec[]; purged: string[]; history: HistoryRow[] }>('/api/batch', { method: 'POST', body: JSON.stringify({ ops }) })
  set({ records: merge(r.records, r.purged), history: r.history })
  return r.records
}
export async function saveSettings(s: Partial<Settings>) { set(await call<{ settings: Settings }>('/api/settings', { method: 'PUT', body: JSON.stringify(s) })) }
export async function upload(file: File | Blob, name: string, o: { document?: string; kind?: string; links?: string[]; title?: string } = {}) {
  const q = new URLSearchParams({ name })
  for (const k of ['document', 'kind', 'title'] as const) if (o[k]) q.set(k, o[k]!)
  if (o.links?.length) q.set('links', o.links.join(','))
  const r = await call<{ records: Rec[]; duplicate: boolean; id: string }>('/api/files?' + q, { method: 'POST', body: file })
  set({ records: merge(r.records) })
  return r
}
export const historyOf = (id: string) => call<HistoryRow[]>('/api/history/' + id)
export const importZip = (f: File) => call<{ records: number; files: number; missing: number }>('/api/import', { method: 'POST', body: f })
export const restoreBackup = (name: string) => call<{ records: number; files: number; missing: number }>('/api/restore', { method: 'POST', body: JSON.stringify({ name }) })

// Small shared messages -------------------------------------------------------------------------
export type Toast = { id: number; text: string; bad?: boolean; action?: { label: string; run: () => void } }
let toasts: Toast[] = []; const tsubs = new Set<() => void>(); let tid = 0
const tset = (t: Toast[]) => { toasts = t; tsubs.forEach(f => f()) }
export const useToasts = () => useSyncExternalStore(f => { tsubs.add(f); return () => tsubs.delete(f) }, () => toasts)
export const dismiss = (id: number) => tset(toasts.filter(t => t.id !== id))
export function toast(text: string, o: Omit<Toast, 'id' | 'text'> = {}) { const id = ++tid; tset([...toasts.slice(-2), { id, text, ...o }]); setTimeout(() => dismiss(id), o.bad || o.action ? 9000 : 4000) }
addEventListener('gharbook-reload', () => void load())
// The Android side reports through the same messages.
addEventListener('gharbook-toast', e => { const d = (e as CustomEvent<{ text: string; bad?: boolean }>).detail; toast(d.text, { bad: d.bad }) })

export type Ask = { title: string; text?: string; yes: string; no?: string; bad?: boolean }
let asking: (Ask & { answer: (yes: boolean) => void; result: Promise<boolean> }) | null = null; const asubs = new Set<() => void>()
export const useAsk = () => useSyncExternalStore(f => { asubs.add(f); return () => asubs.delete(f) }, () => asking)
/** Asks a yes or no question in Gharbook's own dialog. While one is open, asking again waits for the same answer. */
export function ask(q: Ask): Promise<boolean> {
  if (asking) return asking.result
  let answer!: (yes: boolean) => void; const result = new Promise<boolean>(r => { answer = yes => { asking = null; asubs.forEach(f => f()); r(yes) } })
  asking = { ...q, answer, result }; asubs.forEach(f => f()); return result
}
export const askDiscard = (text = 'What you entered here has not been saved.') => ask({ title: 'Discard your changes?', text, yes: 'Discard', no: 'Keep editing', bad: true })
/** Runs a save and reports a failure in the corner. For forms, catch the error there instead. */
export async function attempt<T>(p: Promise<T>, ok?: string): Promise<T | undefined> { try { const r = await p; if (ok) toast(ok); return r } catch (e) { toast((e as Error).message, { bad: true }) } }

// Navigation: the address after # ----------------------------------------------------------------
const path = () => decodeURIComponent(location.hash.replace(/^#\/?/, ''))
let here = path(), want = here; const trail = [here], spots = new Map<string, number>(), rsubs = new Set<() => void>()
history.scrollRestoration = 'manual'
addEventListener('hashchange', () => {
  const to = path(), from = want; if (to === from) return; want = to
  const back = trail.at(-2) === to, deep = (p: string) => p.startsWith('r/')
  if (back) trail.pop(); else trail.push(to)
  spots.set(from, scrollY)
  turnPage(from, to, back ? 'back' : deep(to) ? 'forward' : deep(from) ? 'back' : 'side', () => { here = to; rsubs.forEach(f => f()); scrollTo(0, back ? spots.get(to) ?? 0 : 0) })
})
/** Whether going back stays inside Gharbook. */
export const cameFromHere = () => trail.length > 1
export const useRoute = () => useSyncExternalStore(f => { rsubs.add(f); return () => rsubs.delete(f) }, () => here)
export const go = (p: string) => { location.hash = '/' + p }
export const link = (r: Rec | string) => '#/' + (typeof r === 'string' ? r : 'r/' + r.id)

export function useToday() {
  const [t, setT] = useState(() => iso(new Date()))
  useEffect(() => { const f = () => setT(iso(new Date())), i = setInterval(f, 60e3); addEventListener('focus', f); return () => { clearInterval(i); removeEventListener('focus', f) } }, [])
  return t
}
export const snooze = (key: string, today: string, days: number) => {
  const keep = Object.fromEntries(Object.entries(state.settings.snoozed ?? {}).filter(([, d]) => d > today))
  return attempt(saveSettings({ snoozed: { ...keep, [key]: addDays(today, days) } }), `Hidden for ${days} days`)
}
export function remove(r: Rec, then?: () => void) {
  return attempt(save([{ op: 'delete', id: r.id }]).then(() => { then?.(); toast(`Moved to trash: ${r.title}`, { action: { label: 'Undo', run: () => void attempt(save([{ op: 'restore', id: r.id }]), 'Restored') } }) }))
}
