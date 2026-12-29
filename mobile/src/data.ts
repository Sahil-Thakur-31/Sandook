// The records in memory, saving, and moving between pages.
import { CommonActions, createNavigationContainerRef, StackActions } from '@react-navigation/native'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Alert, AppState, Platform } from 'react-native'
import { addDays, iso, makeIndex, putBack, type Change, type Index, type Settings } from '../../shared/logic.ts'
import type { Op, Rec } from '../../shared/schema.ts'
import * as back from './backend'
import { plan } from './notify.ts'
import { showWidgets } from './widgets'

export type HistoryRow = { at: string; record: string; field: string; from: unknown; to: unknown }
export type State = { ready: boolean; failed: string | null; records: Rec[]; settings: Settings; backups: { name: string; size: number; at: string }[] }
/** What a failed save says. `fields` names what has to be put right in a form. */
export type Failure = Error & { fields?: Record<string, string>; status?: number }

function live<T>(first: T) { let v = first; const subs = new Set<() => void>(); return { get: () => v, set: (n: T) => { v = n; subs.forEach(f => f()) }, use: () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => v, () => v) } }
export { live }

const app = live<State>({ ready: false, failed: null, records: [], settings: {}, backups: [] })
const set = (p: Partial<State>) => { app.set({ ...app.get(), ...p }); if (app.get().ready) { clearTimeout(soon); soon = setTimeout(() => { plan(getIx(), app.get().settings); showWidgets(getIx(), app.get().settings) }, 400) } }
let soon: ReturnType<typeof setTimeout> | undefined
export const useApp = app.use
const cache = new WeakMap<Rec[], Index>()
export const indexOf = (r: Rec[]) => { let ix = cache.get(r); if (!ix) cache.set(r, ix = makeIndex(r)); return ix }
export const useIx = () => indexOf(useApp().records)
export const getIx = () => indexOf(app.get().records)
export const getSettings = () => app.get().settings

const merge = (changed: Rec[], purged: string[] = []) => {
  const m = new Map(app.get().records.map(r => [r.id, r]))
  for (const r of changed) m.set(r.id, r)
  for (const id of purged) m.delete(id)
  return [...m.values()]
}
export async function load() { try { const s = await back.state(); set({ records: s.records, settings: s.settings as Settings, backups: s.backups, ready: true, failed: null }) } catch (e) { set({ failed: `Your records could not be opened: ${(e as Error).message}` }) } }
export async function save(ops: Op[]): Promise<Rec[]> { const r = await back.batch(ops); set({ records: merge(r.records, r.purged) }); return r.records }
export async function saveSettings(s: Partial<Settings>) { set({ settings: (await back.setSettings(s)).settings as Settings }) }
export async function upload(f: back.Upload, o: { document?: string; kind?: string; links?: string[]; title?: string } = {}) { const r = await back.upload(f, o); set({ records: merge(r.records) }); return r as { records: Rec[]; duplicate: boolean; id: string } }

// Small shared messages -------------------------------------------------------------------------
export type Toast = { id: number; text: string; bad?: boolean; action?: { label: string; run: () => void } }
const toasts = live<Toast[]>([]); let tid = 0
export const useToasts = toasts.use
export const dismiss = (id: number) => toasts.set(toasts.get().filter(t => t.id !== id))
export function toast(text: string, o: Omit<Toast, 'id' | 'text'> = {}) { const id = ++tid; toasts.set([...toasts.get().slice(-1), { id, text, ...o }]); setTimeout(() => dismiss(id), o.bad || o.action ? 9000 : 4000) }

export type Ask = { title: string; text?: string; yes: string; no?: string; bad?: boolean }
/** Asks a yes or no question in the phone's own box. */
export const ask = (q: Ask) => new Promise<boolean>(done => {
  if (Platform.OS === 'web') return done(confirm(`${q.title}\n${q.text ?? ''}`))
  Alert.alert(q.title, q.text, [{ text: q.no ?? 'Cancel', style: 'cancel', onPress: () => done(false) }, { text: q.yes, style: q.bad ? 'destructive' : 'default', onPress: () => done(true) }], { cancelable: true, onDismiss: () => done(false) })
})
export const askDiscard = () => ask({ title: 'Discard your changes?', text: 'What you entered here has not been saved.', yes: 'Discard', no: 'Keep editing', bad: true })
/** Runs a save and reports a failure in the corner. For forms, catch the error there instead. */
export async function attempt<T>(p: Promise<T>, ok?: string): Promise<T | undefined> { try { const r = await p; if (ok) toast(ok); return r } catch (e) { toast((e as Error).message, { bad: true }); return undefined } }

// Navigation: every page is one address, such as "calendar", "list/bill" or "r/<id>" --------------
export type Pages = { page: { route: string } }
export const nav = createNavigationContainerRef<Pages>()
const here = live('')
export const useHere = here.use
export const noteHere = () => here.set((nav.getCurrentRoute()?.params as { route?: string } | undefined)?.route ?? '')
/** A record goes on top of the page it was opened from. The main pages sit side by side, one step from Today. */
export function go(route: string) {
  if (!nav.isReady() || here.get() === route) return
  if (route.startsWith('r/')) nav.dispatch(StackActions.push('page', { route }))
  // Today is kept as it is underneath, so coming back to it finds the same place on the page.
  else nav.dispatch(s => CommonActions.reset({ index: route ? 1 : 0, routes: [s.routes[0], ...(route ? [{ name: 'page', params: { route } }] : [])] } as Parameters<typeof CommonActions.reset>[0]))
}
export const open = (r: Rec) => go('r/' + r.id)
export const goBack = () => { if (nav.canGoBack()) nav.goBack(); else go('') }

const day = live(iso(new Date()))
export const useToday = day.use
const tick = () => { const d = iso(new Date()); if (d !== day.get()) { day.set(d); back.daily(); /* Reminders and widgets move on with the day. */ set({}) } }
export function useClock() { useEffect(() => { const i = setInterval(tick, 60e3), s = AppState.addEventListener('change', a => { if (a === 'active') tick() }); return () => { clearInterval(i); s.remove() } }, []) }
/** Runs again each time the app comes back to the front. */
export function useBack(f: () => void) { useEffect(() => { f(); const s = AppState.addEventListener('change', a => { if (a === 'active') f() }); return () => s.remove() }, []) }
export function useLocal<T>(name: string, first: T): [T, (v: T) => void] { const [v, setV] = useState<T>(() => back.getLocal<T>(name) ?? first); return [v, x => { setV(x); try { back.setLocal(name, x) } catch { /* only means it is asked again */ } }] }

export const snooze = (key: string, today: string, days: number) => {
  const keep = Object.fromEntries(Object.entries(app.get().settings.snoozed ?? {}).filter(([, d]) => d > today))
  return attempt(saveSettings({ snoozed: { ...keep, [key]: addDays(today, days) } }), `Hidden for ${days} days`)
}
/** Saves a change that can be taken back, and says so. */
export const apply = (c: Change) => save(c.ops).then(() => toast(c.say, { action: { label: 'Undo', run: () => void attempt(save(c.undo), 'Undone') } }))
export function remove(r: Rec, then?: () => void) {
  // A payment or service that moved a due date gives it back.
  const put = putBack(getIx(), r), again: Op[] = put.map(o => o.op === 'update' ? { op: 'update', id: o.id, data: Object.fromEntries(Object.keys(o.data).map(k => [k, getIx().byId.get(o.id)?.[k] ?? null])) } : o)
  return attempt(save([...put, { op: 'delete', id: r.id }]).then(() => { then?.(); toast(`Moved to trash: ${r.title}${put.length ? '. The due date is back as it was' : ''}`, { action: { label: 'Undo', run: () => void attempt(save([{ op: 'restore', id: r.id }, ...again]), 'Restored') } }) }))
}
export const update = (r: Rec, data: Record<string, unknown>) => void attempt(save([{ op: 'update', id: r.id, data }]))
