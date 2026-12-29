// Stands in for the parts of Node that server/store.ts uses, on top of the Android side (android/java).
// Vite points node:fs, node:path, node:crypto and node:sqlite here in phone builds, so the storage code is the same everywhere.
type Bridge = {
  root(): string; call(name: string, args: string): string
  hash(b64: string, first: boolean, last: boolean): string
}
declare global { interface Window { Android: Bridge } }

const CHUNK = 3 * 256 * 1024 // A multiple of 3, so pieces of base64 can be decoded one by one.
export const toB64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s) }
const fromB64 = (s: string) => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b }
/** Calls the Android side. Errors come back as text, because exceptions lose their message on the way. */
export function native<T = any>(name: string, ...args: unknown[]): T {
  const r = JSON.parse(window.Android.call(name, JSON.stringify(args)))
  if (r.error) throw new Error(r.error)
  return r.value
}
export function* pieces(b: Uint8Array) { for (let i = 0; i === 0 || i < b.length; i += CHUNK) yield { b64: toB64(b.subarray(i, i + CHUNK)), first: i === 0, last: i + CHUNK >= b.length } }

// node:path
export const join = (...p: string[]) => p.join('/').replace(/\/{2,}/g, '/')
export const dirname = (p: string) => p.slice(0, p.lastIndexOf('/'))
export const basename = (p: string) => p.split(/[\\/]/).pop()!

// node:fs
export const existsSync = (p: string) => native<boolean>('exists', p)
export const mkdirSync = (p: string, _: object) => native('mkdir', p)
export const readdirSync = (p: string) => native<string[]>('list', p)
export const rmSync = (p: string, _?: object) => native('remove', p)
export const renameSync = (a: string, b: string) => native('rename', a, b)
export const statSync = (p: string) => { const s = native('stat', p); return { size: s.size as number, mtime: new Date(s.mtime) } }
export const appendFileSync = (p: string, b: Uint8Array) => { for (const x of pieces(b)) native('write', p, x.b64, true, false) }
export const writeFileSync = (p: string, b: Uint8Array, o: { flush?: boolean } = {}) => { for (const x of pieces(b)) native('write', p, x.b64, !x.first, x.last && !!o.flush) }
export function readFileSync(p: string) {
  const out = new Uint8Array(statSync(p).size)
  for (let at = 0; at < out.length;) { const b = fromB64(native('read', p, at, CHUNK)); if (!b.length) throw new Error('The file changed while it was being read'); out.set(b, at); at += b.length }
  return out
}

// node:crypto
export const randomUUID = () => crypto.randomUUID()
export const createHash = (_: 'sha256') => { let out = ''; const h = { update(b: Uint8Array) { for (const x of pieces(b)) out = window.Android.hash(x.b64, x.first, x.last); return h }, digest: (_: 'hex') => out }; return h }

// node:sqlite. Android sets journal and sync modes when it opens the database, so PRAGMAs are skipped.
export class DatabaseSync {
  id: number
  constructor(path: string, o: { readOnly?: boolean } = {}) { this.id = native('dbOpen', path, !!o.readOnly) }
  exec(sql: string) { for (const s of sql.split(';')) if (s.trim() && !/^\s*PRAGMA/i.test(s)) native('sql', this.id, s, []) }
  prepare(sql: string) { const q = (a: unknown[]) => native<any[]>('sql', this.id, sql, a); return { get: (...a: unknown[]) => q(a)[0], all: (...a: unknown[]) => q(a), run: (...a: unknown[]) => { q(a) } } }
  close() { native('dbClose', this.id) }
}
