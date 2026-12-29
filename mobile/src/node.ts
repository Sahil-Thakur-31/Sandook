// Stands in for the parts of Node that server/store.ts uses, on top of the phone's own files, SQLite and encryption.
// metro.config.js points node:fs, node:path, node:crypto and node:sqlite here, so the storage code is the same on every device.
import { Directory, File, FileMode } from 'expo-file-system'
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite'
import QuickCrypto from 'react-native-quick-crypto'

/** Paths are kept plain, as in Node. Names can hold spaces and any script, so they are escaped on the way out. */
export const uriOf = (p: string) => 'file://' + p.split('/').map(encodeURIComponent).join('/')
export const pathOf = (uri: string) => decodeURIComponent(uri.replace(/^file:\/\//, '')).replace(/\/$/, '')
const file = (p: string) => new File(uriOf(p)), dir = (p: string) => new Directory(uriOf(p))

// node:path
export const join = (...p: string[]) => p.join('/').replace(/\/{2,}/g, '/')
export const dirname = (p: string) => p.slice(0, p.lastIndexOf('/'))
export const basename = (p: string) => p.split(/[\\/]/).pop()!

// node:fs
export const existsSync = (p: string) => file(p).exists || dir(p).exists
export const mkdirSync = (p: string, _?: object) => dir(p).create({ intermediates: true, idempotent: true })
export const readdirSync = (p: string) => dir(p).list().map(x => basename(pathOf(x.uri)))
export const rmSync = (p: string, _?: object) => { const f = file(p); if (f.exists) f.delete() }
export const renameSync = (a: string, b: string) => { rmSync(b); file(a).moveSync(file(b)) }
export const statSync = (p: string) => { const f = file(p); return { size: f.size ?? 0, mtime: new Date(f.lastModified ?? 0) } }
export const readFileSync = (p: string): Uint8Array => { const f = file(p); if (!f.exists) throw new Error('That file is missing'); return f.bytesSync() }
export function writeFileSync(p: string, b: Uint8Array, _?: { flush?: boolean }) { const f = file(p); f.create({ overwrite: true, intermediates: true }); if (b.length) f.writeSync(b) }
export function appendFileSync(p: string, b: Uint8Array) { const h = file(p).open(FileMode.Append); try { h.writeBytesSync(b) } finally { h.close() } }

// node:crypto
export const randomUUID = (): string => QuickCrypto.randomUUID()
export const createHash = (kind: 'sha256') => { const h = QuickCrypto.createHash(kind), o = { update(b: Uint8Array) { h.update(b as never); return o }, digest: (as: 'hex'): string => h.digest(as) as unknown as string }; return o }

// node:sqlite
export class DatabaseSync {
  db: SQLiteDatabase
  constructor(path: string, o: { readOnly?: boolean } = {}) { this.db = openDatabaseSync(basename(path), { useNewConnection: true }, dirname(path)); if (o.readOnly) this.db.execSync('PRAGMA query_only = ON') }
  exec(sql: string) { this.db.execSync(sql) }
  prepare(sql: string) {
    const db = this.db
    return { get: (...a: any[]): unknown => db.getFirstSync(sql, a) ?? undefined, all: (...a: any[]): unknown[] => db.getAllSync(sql, a), run: (...a: any[]) => { db.runSync(sql, a) } }
  }
  close() { this.db.closeSync() }
}
