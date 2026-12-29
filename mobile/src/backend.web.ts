// The browser preview on a computer, used only while developing. It talks to the sample records of `npm run demo` through preview.js.
import type { Rec } from '../../shared/schema.ts'
export type Upload = { uri: string; name: string }
export const HOME = '/'
const call = async (path: string, init: RequestInit = {}): Promise<any> => { const r = await fetch(path, { ...init, headers: { 'x-gharbook': '1', ...init.headers } }); const d = await r.json(); if (!r.ok) throw Object.assign(new Error(d.error), { fields: d.fields, status: r.status }); return d }
const post = (path: string, body: unknown, method = 'POST') => call(path, { method, body: JSON.stringify(body) }), head = (pass?: string) => pass ? { headers: { 'x-pass': encodeURIComponent(pass) } } : {}
const blob = async (f: Upload) => (await fetch(f.uri)).blob(), made = async (path: string, body: unknown) => URL.createObjectURL(await (await fetch(path, { method: 'POST', body: JSON.stringify(body), headers: { 'x-gharbook': '1' } })).blob())
export const daily = () => {}
export const state = () => call('/api/state')
export const batch = (ops: unknown[]) => post('/api/batch', { ops })
export const setSettings = (s: unknown) => post('/api/settings', s, 'PUT')
export const history = (id: string) => call('/api/history/' + id)
export const upload = async (f: Upload, o: Record<string, any>) => { const q = new URLSearchParams({ name: f.name }); for (const [k, v] of Object.entries(o)) if (v?.length) q.set(k, String(v)); return call('/api/files?' + q, { method: 'POST', body: await blob(f) }) }
export const restore = (name: string) => post('/api/restore', { name })
export const importZip = async (f: Upload, pass?: string) => call('/api/import', { method: 'POST', body: await blob(f), ...head(pass) })
export const openShare = async (f: Upload, pass?: string) => call('/api/share/open', { method: 'POST', body: await blob(f), ...head(pass) })
export const joinShare = (token: string, choices: unknown) => post('/api/share/join', { token, choices })
export const clearOut = () => {}
export const temp = (_: string, b: Uint8Array | string) => URL.createObjectURL(new Blob([b as BlobPart]))
export const backup = (pass?: string) => made('/api/backup', { pass })
export const share = (pick: string[] | null, pass: string, from: string) => made('/api/share', { pick, pass, from })
export const fileUri = (r: Rec): string | null => r.file ? `/files/${r.id}` : null
export const textOf = async (r: Rec) => (await fetch(`/files/${r.id}`)).text()
export const copyOut = (r: Rec) => `/files/${r.id}`
export const getLocal = <T,>(name: string): T | null => { try { return JSON.parse(localStorage.getItem(name) ?? 'null') } catch { return null } }
export const setLocal = (name: string, v: unknown) => localStorage.setItem(name, JSON.stringify(v))
export const oldLock = () => false
