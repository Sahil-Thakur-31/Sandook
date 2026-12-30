import { createHash, randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { strFromU8, strToU8, unzipSync, Zip, ZipDeflate, ZipPassThrough, zipSync } from 'fflate'
import { isLocked, lock, unlock, WrongPassphrase } from '../shared/crypt.ts'
import { isPrivate } from '../shared/logic.ts'
import { add, merge, readShare, strip, TRASH, type Clock, type Gone, type Mine, type Pick, type Plan, type Share, type Shared } from '../shared/merge.ts'
import { clean, MODULES, TYPES, type Op, type Rec, type RecordType } from '../shared/schema.ts'
export type { Op }

export class Bad extends Error {
  status: number; fields?: Record<string, string>
  constructor(message: string, status = 400, fields?: Record<string, string>) { super(message); this.status = status; this.fields = fields }
}
type FileMeta = { path: string; name: string; size: number; mime: string; sha: string }
type Row = { id: string; type: string; parent: string | null; data: string; created: string; updated: string; deleted: string | null; clock: string }
type GoneRow = { id: string; at: string; seen: string; private: number }
type Dump = { app: 'gharbook'; version: 1; exported: string; records: Row[]; history: any[]; settings: { key: string; value: string }[]; gone?: GoneRow[] }
export type Preview = Omit<Plan, 'creates' | 'updates' | 'back' | 'gone'> & { token: string; from: string; made: string; files: number }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const FILE_PATH = /^\d{4}\/[\p{L}\p{M}\p{N} ()_.,-]+$/u
const MIME: Record<string, string> = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.txt': 'text/plain; charset=utf-8',
  '.doc': 'application/msword', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.zip': 'application/zip' }
const toRec = (r: Row): Rec => ({ ...JSON.parse(r.data), id: r.id, type: r.type, parent: r.parent, created: r.created, updated: r.updated, deleted: r.deleted })
/** The one rule for a stored path, used when serving, exporting and importing. */
const okPath = (p: unknown): p is string => typeof p === 'string' && FILE_PATH.test(p) && !p.split('/').includes('..')
/** Splits a name into a safe stem and extension. The extension is taken first, so shortening a long name never costs it. */
function safeName(name: string) {
  const s = basename(name).normalize('NFC').replace(/[^\p{L}\p{M}\p{N} ()_.,-]/gu, '_').replace(/\.{2,}/g, '.').trim(), ext = /\.[\p{L}\p{N}]{1,10}$/u.exec(s)?.[0] ?? ''
  const stem = [...s.slice(0, s.length - ext.length).replace(/^[. ]+/, '')].slice(0, 80).join('').replace(/[. ]+$/, '') || 'file'
  return { stem, ext }
}

const lockUp = async (b: Uint8Array, pass: string, rounds?: number) => { try { return await lock(b, pass, rounds) } catch (e) { throw new Bad((e as Error).message) } }
/** A locked file opened with its passphrase, or the file as it is when it was never locked. */
async function openUp(b: Uint8Array, pass?: string) {
  if (!isLocked(b)) return b
  if (!pass) throw new Bad('This file is locked. Enter its passphrase.', 401)
  try { return await unlock(b, pass) } catch (e) { throw new Bad((e as Error).message, e instanceof WrongPassphrase ? 401 : 400) }
}

export class Store {
  dir: string
  db: DatabaseSync
  constructor(dir: string) {
    this.dir = dir
    for (const d of ['files', 'backups']) mkdirSync(join(dir, d), { recursive: true })
    this.db = new DatabaseSync(join(dir, 'gharbook.db'))
    this.db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, type TEXT NOT NULL, parent TEXT, data TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL, deleted TEXT, clock TEXT NOT NULL DEFAULT '{}') STRICT;
      CREATE TABLE IF NOT EXISTS gone (id TEXT PRIMARY KEY, at TEXT NOT NULL, seen TEXT NOT NULL, private INTEGER NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS records_parent ON records(parent);
      CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY, at TEXT NOT NULL, record TEXT NOT NULL, field TEXT NOT NULL, "from" TEXT, "to" TEXT) STRICT;
      CREATE INDEX IF NOT EXISTS history_record ON history(record);
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS trash_files (path TEXT PRIMARY KEY) STRICT;`)
    this.sweep()
  }
  close() { this.db.close() }
  // New each time the app starts, so a copy restored on a second device can never reuse a stamp.
  private mark = randomUUID().slice(0, 8); private count = 0
  private stamp(now = new Date().toISOString()) { return `${now}~${this.mark}${(this.count++).toString(36)}` }

  tx<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try { const r = fn(); this.db.exec('COMMIT'); return r } catch (e) { this.db.exec('ROLLBACK'); throw e }
  }
  /** Marks a stored file for removal. Runs inside the transaction that stops using it, so a crash cannot forget it. */
  private drop(path: string) { this.db.prepare('INSERT OR IGNORE INTO trash_files VALUES (?)').run(path) }
  /** Removes files no record uses any more. A file still open in another program stays listed and is tried again later. */
  sweep() {
    const list = this.db.prepare('SELECT path FROM trash_files').all() as { path: string }[]
    if (!list.length) return
    const used = new Set(this.rows().map(r => JSON.parse(r.data).file?.path))
    for (const { path } of list) {
      if (okPath(path) && !used.has(path)) try { rmSync(join(this.dir, 'files', path), { force: true }) } catch { continue }
      this.db.prepare('DELETE FROM trash_files WHERE path = ?').run(path)
    }
  }
  row(id: string) { return this.db.prepare('SELECT * FROM records WHERE id = ?').get(id) as Row | undefined }
  get(id: string): Rec | undefined { const r = this.row(id); return r && toRec(r) }
  rows() { return this.db.prepare('SELECT * FROM records ORDER BY created, rowid').all() as Row[] }

  state() {
    return {
      records: this.rows().map(toRec),
      settings: Object.fromEntries((this.db.prepare('SELECT * FROM settings').all() as { key: string; value: string }[]).map(s => [s.key, JSON.parse(s.value)])),
      backups: this.backups(), dir: this.dir,
    }
  }
  history(record: string) {
    const rows = this.db.prepare('SELECT * FROM history WHERE record = ? ORDER BY id DESC').all(record) as any[]
    return rows.map(h => ({ at: h.at, record: h.record, field: h.field, from: JSON.parse(h.from ?? 'null'), to: JSON.parse(h.to ?? 'null') }))
  }
  setSettings(values: Record<string, unknown>) {
    const allowed = ['home', 'snoozed', 'theme', 'last_export', 'widgets', 'remind']
    this.tx(() => { for (const [k, v] of Object.entries(values)) { if (!allowed.includes(k)) throw new Bad(`Unknown setting ${k}`); this.db.prepare('INSERT INTO settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v ?? null)) } })
  }

  /** Applies all operations or none, and returns every record that changed. */
  batch(ops: Op[], now = new Date().toISOString()): { records: Rec[]; purged: string[] } {
    const changed = new Set<string>(), purged: string[] = []
    this.tx(() => {
      for (const op of ops) {
        if (op.op === 'create') changed.add(this.create(op, now))
        else if (op.op === 'update') { this.update(op.id, op.data, now); changed.add(op.id) }
        else if (op.op === 'delete') for (const id of this.remove(op.id, now)) changed.add(id)
        else if (op.op === 'restore') for (const id of this.restore(op.id, now)) changed.add(id)
        else if (op.op === 'purge') { const p = this.purge(op.id, now); purged.push(...p.ids); for (const id of p.touched) changed.add(id) }
        else throw new Bad('Unknown operation')
      }
    })
    if (purged.length) this.sweep()
    return { records: [...changed].filter(id => !purged.includes(id)).map(id => this.get(id)!), purged }
  }
  private checkRefs(type: RecordType, data: Record<string, any>, self: string) {
    for (const f of MODULES[type].fields) {
      const v = data[f.key]
      if (!v || (f.type !== 'ref' && f.type !== 'refs')) continue
      for (const id of f.type === 'ref' ? [v] : v) {
        const t = this.row(id)
        if (!t || (f.to && t.type !== f.to) || id === self) throw new Bad(`${f.label} points to a record that does not exist`, 400, { [f.key]: 'Choose an existing record' })
      }
    }
  }
  private create(op: Extract<Op, { op: 'create' }>, now: string, extra: Record<string, unknown> = {}) {
    if (!TYPES.includes(op.type)) throw new Bad('Unknown record type')
    const mod = MODULES[op.type], id = op.id ?? randomUUID()
    if (!UUID.test(id) || this.row(id)) throw new Bad('Invalid record id')
    if (mod.parents) { const p = op.parent && this.row(op.parent); if (!p || p.deleted || !mod.parents.includes(p.type as RecordType)) throw new Bad(`${mod.label} must belong to ${mod.parents.map(x => { const l = MODULES[x].label.toLowerCase(); return `${/^[aeio]/.test(l) ? 'an' : 'a'} ${l}` }).join(' or ')}`) }
    else if (op.parent) throw new Bad(`${mod.label} cannot belong to another record`)
    const { data, errors } = clean(op.type, op.data ?? {})
    if (Object.keys(errors).length) throw new Bad(Object.values(errors)[0], 400, errors)
    this.checkRefs(op.type, data, id)
    for (const k in data) if (data[k] === null) delete data[k]
    if (mod.private && !('only_me' in (op.data ?? {}))) data.only_me = true
    const all = { ...data, ...extra }, stamp = this.stamp(now)
    this.db.prepare('INSERT INTO records VALUES (?, ?, ?, ?, ?, ?, NULL, ?)').run(id, op.type, op.parent ?? null, JSON.stringify(all), now, now, JSON.stringify(Object.fromEntries(Object.keys(all).map(k => [k, [stamp]]))))
    this.db.prepare('DELETE FROM gone WHERE id = ?').run(id)
    if (data.status) this.log(id, 'status', null, data.status, now)
    return id
  }
  private log(id: string, field: string, from: unknown, to: unknown, now: string) {
    this.db.prepare('INSERT INTO history (at, record, field, "from", "to") VALUES (?, ?, ?, ?, ?)').run(now, id, field, JSON.stringify(from ?? null), JSON.stringify(to ?? null))
  }
  private update(id: string, input: Record<string, unknown>, now: string) {
    const row = this.row(id)
    if (!row || row.deleted) throw new Bad('That record no longer exists', 404)
    const { data, errors } = clean(row.type as RecordType, input ?? {}, true)
    if (Object.keys(errors).length) throw new Bad(Object.values(errors)[0], 400, errors)
    this.checkRefs(row.type as RecordType, data, id)
    const old = JSON.parse(row.data), next = { ...old }, clock = JSON.parse(row.clock) as Clock, stamp = this.stamp(now)
    for (const [k, v] of Object.entries(data)) {
      if (JSON.stringify(old[k] ?? null) === JSON.stringify(v)) continue
      this.log(id, k, old[k], v, now); clock[k] = add(clock[k], stamp)
      if (v === null) delete next[k]; else next[k] = v
    }
    this.db.prepare('UPDATE records SET data = ?, updated = ?, clock = ? WHERE id = ?').run(JSON.stringify(next), now, JSON.stringify(clock), id)
  }
  private tree(id: string): Row[] {
    return this.db.prepare('WITH RECURSIVE t(id) AS (SELECT ? UNION SELECT r.id FROM records r JOIN t ON r.parent = t.id) SELECT r.* FROM records r JOIN t ON r.id = t.id').all(id) as Row[]
  }
  private remove(id: string, now: string) {
    const rows = this.tree(id).filter(r => !r.deleted)
    if (!rows.length) throw new Bad('That record no longer exists', 404)
    this.trash(rows, now, now)
    return rows.map(r => r.id)
  }
  private trash(rows: Row[], deleted: string | null, now: string) {
    const stamp = this.stamp(now)
    for (const r of rows) { const clock = JSON.parse(r.clock) as Clock; clock[TRASH] = add(clock[TRASH], stamp); this.db.prepare('UPDATE records SET deleted = ?, clock = ? WHERE id = ?').run(deleted, JSON.stringify(clock), r.id) }
  }
  private restore(id: string, now: string) {
    const row = this.row(id)
    if (!row?.deleted) throw new Bad('That record is not in the trash', 404)
    if (row.parent && this.row(row.parent)?.deleted !== null) throw new Bad('Restore the record it belongs to first')
    // Only what went to the trash together comes back together.
    const rows = this.tree(id).filter(r => r.deleted === row.deleted)
    this.trash(rows, null, now)
    return rows.map(r => r.id)
  }
  /** Removes a record for good. Its id, the time and the change stamps are kept, so a share file from another phone does not bring it back. */
  private purge(id: string, now: string) {
    if (!this.row(id)?.deleted) throw new Bad('Only records in the trash can be removed for good')
    const rows = this.tree(id), ids = rows.map(r => r.id), gone = new Set(ids), touched: string[] = [], hidden = new Set(rows.filter(r => isPrivate(x => this.get(x), toRec(r))).map(r => r.id))
    for (const r of rows) {
      const file = (JSON.parse(r.data) as { file?: FileMeta }).file
      if (file) this.drop(file.path)
      this.db.prepare('DELETE FROM records WHERE id = ?').run(r.id)
      this.db.prepare('DELETE FROM history WHERE record = ?').run(r.id)
      this.db.prepare('INSERT OR REPLACE INTO gone VALUES (?, ?, ?, ?)').run(r.id, now, JSON.stringify([...new Set(Object.values(JSON.parse(r.clock) as Clock).flat())]), hidden.has(r.id) ? 1 : 0)
    }
    for (const r of this.rows()) {
      const data = JSON.parse(r.data), clock = JSON.parse(r.clock) as Clock, stamp = this.stamp(now); let hit = false
      for (const f of MODULES[r.type as RecordType].fields) {
        if (f.type === 'ref' && gone.has(data[f.key])) { delete data[f.key]; clock[f.key] = add(clock[f.key], stamp); hit = true }
        if (f.type === 'refs' && data[f.key]?.some((x: string) => gone.has(x))) { data[f.key] = data[f.key].filter((x: string) => !gone.has(x)); clock[f.key] = add(clock[f.key], stamp); hit = true }
      }
      if (hit) { this.db.prepare('UPDATE records SET data = ?, clock = ? WHERE id = ?').run(JSON.stringify(data), JSON.stringify(clock), r.id); touched.push(r.id) }
    }
    return { ids, touched }
  }

  // Files ----------------------------------------------------------------------------------------
  /** Saves a file as a document, or as the file of an existing document. The same file is stored only once. */
  addFile(bytes: Uint8Array, name: string, o: { document?: string; kind?: string; links?: string[]; title?: string } = {}, now = new Date().toISOString()): { records: Rec[]; duplicate: boolean; id: string } {
    if (!bytes.length) throw new Bad('That file is empty')
    const sha = createHash('sha256').update(bytes).digest('hex'), { stem, ext } = safeName(name), mimeExt = ext.toLowerCase()
    let into = o.document
    if (!into) {
      const same = (this.db.prepare(`SELECT * FROM records WHERE type = 'document' AND deleted IS NULL AND json_extract(data, '$.file.sha') = ?`).get(sha)) as Row | undefined
      if (same) {
        const d = toRec(same), links = [...new Set([...(d.links ?? []), ...(o.links ?? [])])]
        const data: Record<string, unknown> = { links }
        if (!d.kind && o.kind) data.kind = o.kind
        const saved = this.batch([{ op: 'update', id: d.id, data }], now)
        if (this.file(d.id)) return { ...saved, duplicate: true, id: d.id }
        into = d.id // Its stored copy has gone missing: this upload repairs it.
      }
    } else { const d = this.get(into); if (!d || d.deleted || d.type !== 'document') throw new Bad('That document no longer exists', 404) }
    const id = into ?? randomUUID()
    const path = `${now.slice(0, 4)}/${stem}-${randomUUID().slice(0, 8)}${mimeExt}`, full = join(this.dir, 'files', path)
    const file: FileMeta = { path, name: stem + ext, size: bytes.length, mime: MIME[mimeExt] ?? 'application/octet-stream', sha }
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, bytes, { flush: true })
    try {
      this.tx(() => {
        if (!into) { this.create({ op: 'create', type: 'document', id, data: { title: o.title || stem, kind: o.kind ?? null, links: o.links ?? [] } }, now, { file }); return }
        const row = this.row(id)!, data = JSON.parse(row.data), before = data.file as FileMeta | undefined
        const clock = JSON.parse(row.clock) as Clock; clock.file = add(clock.file, this.stamp(now))
        this.db.prepare('UPDATE records SET data = ?, updated = ?, clock = ? WHERE id = ?').run(JSON.stringify({ ...data, file }), now, JSON.stringify(clock), id)
        this.log(id, 'file', before?.name, file.name, now)
        if (before) this.drop(before.path)
      })
    } catch (e) { rmSync(full, { force: true }); throw e }
    this.sweep()
    return { records: [this.get(id)!], duplicate: false, id }
  }
  file(id: string): (FileMeta & { full: string }) | null {
    const file = this.get(id)?.file as FileMeta | undefined
    if (!file || !okPath(file.path)) return null
    const full = join(this.dir, 'files', file.path)
    return existsSync(full) ? { ...file, full } : null
  }

  // Backup and restore ---------------------------------------------------------------------------
  dump(): Dump {
    return { app: 'gharbook', version: 1, exported: new Date().toISOString(), records: this.rows(), history: this.db.prepare('SELECT * FROM history ORDER BY id').all(), settings: this.db.prepare('SELECT * FROM settings').all() as Dump['settings'], gone: this.db.prepare('SELECT * FROM gone').all() as GoneRow[] }
  }
  csv(type: RecordType): string {
    const recs = this.rows().filter(r => r.type === type && !r.deleted).map(toRec)
    const names = new Map(this.rows().map(r => [r.id, JSON.parse(r.data).title as string])), fields = MODULES[type].fields
    // A leading = + - @ would run as a formula when the file is opened in a spreadsheet.
    const cell = (v: unknown) => { let s = v == null ? '' : Array.isArray(v) ? v.join('; ') : String(v); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
    const value = (r: Rec, f: (typeof fields)[number]) => f.type === 'ref' ? names.get(r[f.key]) : f.type === 'refs' ? (r[f.key] ?? []).map((x: string) => names.get(x) ?? '') : r[f.key]
    return '\uFEFF' + [['Belongs to', ...fields.map(f => f.label), 'File'].map(cell).join(','), ...recs.map(r => [r.parent ? names.get(r.parent) : '', ...fields.map(f => value(r, f)), r.file?.path ?? ''].map(cell).join(','))].join('\r\n')
  }
  /** Streams a zip holding records.json, one CSV per module and every file. */
  async exportZip(write: (chunk: Uint8Array) => Promise<void>) {
    const queue: Uint8Array[] = []; let failed: Error | null = null
    const zip = new Zip((err, chunk) => { if (err) failed = err; else queue.push(chunk) })
    const flush = async () => { if (failed) throw failed; while (queue.length) await write(queue.shift()!) }
    const put = async (name: string, bytes: Uint8Array, squeeze: boolean) => { const e = squeeze ? new ZipDeflate(name, { level: 6 }) : new ZipPassThrough(name); zip.add(e); e.push(bytes, true); await flush() }
    await put('records.json', strToU8(JSON.stringify(this.dump(), null, 1)), true)
    for (const t of TYPES) if (this.rows().some(r => r.type === t && !r.deleted)) await put(`csv/${MODULES[t].plural.toLowerCase().replace(/[^a-z]+/g, '-')}.csv`, strToU8(this.csv(t)), true)
    for (const r of this.rows()) { const f = this.file(r.id); if (f) await put(`files/${f.path}`, readFileSync(f.full), false) }
    zip.end(); await flush()
  }
  /** The whole backup in one piece, locked with a passphrase when one is given. */
  async exportWhole(pass?: string): Promise<Uint8Array> {
    const parts: Uint8Array[] = []; await this.exportZip(async c => { parts.push(c) })
    const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length }
    return pass ? lockUp(all, pass) : all
  }
  async zipToDisk(name: string) {
    // Written piece by piece under another name, so a half-made copy never looks like a backup.
    const path = join(this.dir, 'backups', name), part = path + '.part'
    writeFileSync(part, new Uint8Array())
    try { await this.exportZip(async c => { appendFileSync(part, c) }); renameSync(part, path) } catch (e) { rmSync(part, { force: true }); throw e }
    return name
  }
  /** One database snapshot a day, keeping the last 14. */
  dailyBackup(today: string) {
    const name = `auto-${today}.db`, dir = join(this.dir, 'backups')
    if (!existsSync(join(dir, name))) this.db.prepare('VACUUM INTO ?').run(join(dir, name))
    for (const old of readdirSync(dir).filter(f => /^auto-\d{4}-\d\d-\d\d\.db$/.test(f)).sort().slice(0, -14)) rmSync(join(dir, old))
  }
  backups() {
    const dir = join(this.dir, 'backups')
    return readdirSync(dir).filter(f => /^[\w-]+\.(db|zip)$/.test(f)).map(name => { const s = statSync(join(dir, name)); return { name, size: s.size, at: s.mtime.toISOString() } }).sort((a, b) => b.at.localeCompare(a.at))
  }
  async restoreBackup(name: string) {
    if (!this.backups().some(b => b.name === name)) throw new Bad('That backup does not exist', 404)
    const path = join(this.dir, 'backups', name)
    if (name.endsWith('.zip')) return this.importZip(readFileSync(path))
    const db = new DatabaseSync(path, { readOnly: true })
    let dump: Dump
    try { dump = { app: 'gharbook', version: 1, exported: '', records: db.prepare('SELECT * FROM records').all() as Row[], history: db.prepare('SELECT * FROM history ORDER BY id').all(), settings: db.prepare('SELECT * FROM settings').all() as Dump['settings'], gone: db.prepare('SELECT * FROM gone').all() as GoneRow[] } } finally { db.close() }
    return this.replaceAll(dump, {})
  }
  async importZip(input: Uint8Array, pass?: string) {
    const bytes = await openUp(input, pass)
    let entries: Record<string, Uint8Array>
    try { entries = unzipSync(bytes) } catch { throw new Bad('That is not a readable zip file') }
    if (entries['share.json']) throw new Bad('That is a share file, not a backup. Open it under Share with family.')
    if (!entries['records.json']) throw new Bad('That zip is not a backup from this app: records.json is missing')
    let dump: Dump
    try { dump = JSON.parse(strFromU8(entries['records.json'])) } catch { throw new Bad('records.json in that backup is damaged') }
    const files: Record<string, Uint8Array> = {}
    for (const [k, v] of Object.entries(entries)) if (k.startsWith('files/') && !k.endsWith('/')) {
      const p = k.slice(6)
      if (!okPath(p)) throw new Bad(`Unexpected file path in backup: ${p}`)
      files[p] = v
    }
    return this.replaceAll(dump, files)
  }
  private async replaceAll(dump: Dump, files: Record<string, Uint8Array>) {
    if (dump?.app !== 'gharbook' || !Array.isArray(dump.records)) throw new Bad('That is not a backup from this app')
    if (dump.version > 1) throw new Bad('That backup was made by a newer version of the app')
    for (const r of dump.records) {
      if (!UUID.test(r.id) || !TYPES.includes(r.type as RecordType) || typeof r.data !== 'string') throw new Bad('That backup contains a record this version does not understand')
      const file = JSON.parse(r.data).file
      if (file && !okPath(file.path)) throw new Bad('That backup contains an invalid file path')
    }
    const safety = await this.zipToDisk(`before-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.zip`)
    for (const [p, b] of Object.entries(files)) { const full = join(this.dir, 'files', p); mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, b, { flush: true }) }
    // A backup that says nothing about reminders, such as one from the computer, must not turn them off here.
    const remind = dump.settings?.some(x => x.key === 'remind') ? undefined : this.db.prepare("SELECT * FROM settings WHERE key = 'remind'").get() as Dump['settings'][number] | undefined
    this.tx(() => {
      this.db.exec('DELETE FROM records; DELETE FROM history; DELETE FROM settings; DELETE FROM gone;')
      const rec = this.db.prepare('INSERT INTO records (id, type, parent, data, created, updated, deleted, clock) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      for (const r of dump.records) rec.run(r.id, r.type, r.parent ?? null, r.data, r.created, r.updated, r.deleted ?? null, r.clock ?? '{}')
      const h = this.db.prepare('INSERT INTO history (at, record, field, "from", "to") VALUES (?, ?, ?, ?, ?)')
      for (const x of dump.history ?? []) h.run(x.at, x.record, x.field, x.from ?? null, x.to ?? null)
      const s = this.db.prepare('INSERT INTO settings VALUES (?, ?)')
      for (const x of [...dump.settings ?? [], ...remind ? [remind] : []]) s.run(x.key, x.value)
      const g = this.db.prepare('INSERT OR REPLACE INTO gone VALUES (?, ?, ?, ?)')
      for (const x of dump.gone ?? []) if (UUID.test(x.id)) g.run(x.id, x.at, x.seen, x.private ? 1 : 0)
    })
    this.mark = randomUUID().slice(0, 8)
    const missing = this.rows().filter(r => !r.deleted && JSON.parse(r.data).file && !this.file(r.id)).length
    return { records: dump.records.length, files: Object.keys(files).length, missing, safety }
  }

  // Sharing with family --------------------------------------------------------------------------
  /** Everything chosen, locked with a passphrase. `pick` lists top-level records; null means all. Nothing marked Only me is ever included. */
  async share(pick: string[] | null, pass: string, from = '', rounds?: number): Promise<{ bytes: Uint8Array; records: number; files: number }> {
    const rows = this.rows(), all = new Map(rows.map(r => [r.id, toRec(r)])), get = (id: string) => all.get(id), chosen = pick && new Set(pick)
    const open = rows.filter(r => !isPrivate(get, all.get(r.id)!)), ids = new Set(open.map(r => r.id))
    const root = (r: Rec): string => { let x = r; while (x.parent && all.has(x.parent)) x = all.get(x.parent)!; return x.id }
    const wanted = (r: Rec): boolean => !chosen || !!r.deleted || chosen.has(root(r)) || (r.type === 'document' && (r.links ?? []).some((l: string) => all.has(l) && chosen.has(root(all.get(l)!))))
    const files: Record<string, Uint8Array> = {}, records: Shared[] = [], others: string[] = []
    for (const row of open) {
      const r = all.get(row.id)!; if (!wanted(r)) { others.push(r.id); continue }
      const clock = JSON.parse(row.clock) as Clock; delete clock.only_me
      let data: Record<string, any> | null = null
      if (!row.deleted) {
        data = strip(JSON.parse(row.data))
        for (const f of MODULES[row.type as RecordType].fields) {
          if (f.type === 'ref' && data[f.key] && !ids.has(data[f.key])) { delete data[f.key]; delete clock[f.key] }
          if (f.type === 'refs' && data[f.key]) data[f.key] = data[f.key].filter((id: string) => ids.has(id))
        }
        if (data.file) { const f = this.file(r.id); if (f) { files[`files/${f.sha}`] = readFileSync(f.full); data.file = { name: f.name, sha: f.sha } } else { delete data.file; delete clock.file } }
      }
      records.push({ id: r.id, type: r.type, parent: r.parent, data, created: r.created, updated: r.updated, deleted: r.deleted, clock })
    }
    const gone = (this.db.prepare('SELECT * FROM gone WHERE private = 0').all() as GoneRow[]).map((g): Gone => ({ id: g.id, at: g.at, seen: JSON.parse(g.seen) }))
    const live = records.filter(r => !r.deleted).length; if (!records.length && !gone.length) throw new Bad('There is nothing to share yet')
    const share: Share = { app: 'gharbook-share', version: 1, made: new Date().toISOString(), from, records, gone, others }
    // Photos and PDFs hardly get smaller, so only the records are squeezed.
    const zip = zipSync({ 'share.json': [strToU8(JSON.stringify(share)), { level: 6 }], ...Object.fromEntries(Object.entries(files).map(([k, v]) => [k, [v, { level: 0 }]])) } as Parameters<typeof zipSync>[0])
    return { bytes: await lockUp(zip, pass, rounds), records: live, files: Object.keys(files).length }
  }
  private opened: { token: string; share: Share; files: Record<string, Uint8Array>; odd: number } | null = null
  private mine(): Mine {
    return { records: new Map(this.rows().map(r => [r.id, { ...toRec(r), clock: JSON.parse(r.clock) as Clock }])), gone: new Map((this.db.prepare('SELECT * FROM gone').all() as GoneRow[]).map(g => [g.id, { id: g.id, at: g.at, seen: JSON.parse(g.seen) }])) }
  }
  /** Reads a share file and says what it would change. Nothing is changed until `joinShare`. */
  async openShare(input: Uint8Array, pass?: string): Promise<Preview> {
    const bytes = await openUp(input, pass)
    let entries: Record<string, Uint8Array>, raw: unknown
    try { entries = unzipSync(bytes) } catch { throw new Bad('That is not a share file from this app') }
    if (!entries['share.json']) throw new Bad(entries['records.json'] ? 'That is a full backup, not a share file. Restore it in Settings.' : 'That is not a share file from this app')
    try { raw = JSON.parse(strFromU8(entries['share.json'])) } catch { throw new Bad('That share file is damaged') }
    if ((raw as Share)?.app === 'gharbook-share' && (raw as Share).version > 1) throw new Bad('That share file was made by a newer version of the app. Update this one first.')
    const read = readShare(raw); if (!read) throw new Bad('That is not a share file from this app')
    const files: Record<string, Uint8Array> = {}
    for (const r of read.share.records) if (r.data?.file) {
      const sha = r.data.file.sha as string, b = entries[`files/${sha}`]
      if (b && createHash('sha256').update(b).digest('hex') === sha) files[sha] = b; else { delete r.data.file; delete r.clock.file; read.odd++ }
    }
    this.opened = { token: randomUUID(), share: read.share, files, odd: read.odd }
    return this.previewShare({})
  }
  private plan(choices: Record<string, Pick>, now: string) { const o = this.opened!, p = merge(this.mine(), o.share, choices, now, () => this.stamp(now)); p.skipped += o.odd; return p }
  previewShare(choices: Record<string, Pick>): Preview {
    if (!this.opened) throw new Bad('Open the share file again', 409)
    const { creates, updates, back, gone, ...p } = this.plan(choices, new Date().toISOString()), files = creates.filter(c => c.data?.file).length + updates.filter(u => u.data.file).length
    return { token: this.opened.token, from: this.opened.share.from, made: this.opened.share.made, files, ...p }
  }
  /** Joins the opened share file into these records. A copy of the database is kept from just before. */
  joinShare(token: string, choices: Record<string, Pick>): { added: number; changed: number; trashed: number; safety: string } {
    const o = this.opened; if (!o || o.token !== token) throw new Bad('Open the share file again', 409)
    const now = new Date().toISOString(), safety = `before-share-${now.replace(/[:.]/g, '-')}.db`
    this.db.prepare('VACUUM INTO ?').run(join(this.dir, 'backups', safety))
    const p = this.plan(choices, now), written: string[] = []
    const store = (f: { name: string; sha: string }): FileMeta => {
      const { stem, ext } = safeName(f.name), x = ext.toLowerCase(), path = `${now.slice(0, 4)}/${stem}-${randomUUID().slice(0, 8)}${x}`, full = join(this.dir, 'files', path), b = o.files[f.sha]
      mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, b, { flush: true }); written.push(full)
      return { path, name: stem + ext, size: b.length, mime: MIME[x] ?? 'application/octet-stream', sha: f.sha }
    }
    try {
      this.tx(() => {
        const put = this.db.prepare('INSERT INTO records VALUES (?, ?, ?, ?, ?, ?, ?, ?)'), log = (id: string, c: { field: string; from: unknown; to: unknown; at: string }) => this.log(id, c.field, c.from, c.to, c.at)
        for (const id of p.back) this.db.prepare('DELETE FROM gone WHERE id = ?').run(id)
        for (const c of p.creates) {
          const data = { ...c.data! }; if (data.file) data.file = store(data.file)
          put.run(c.id, c.type, c.parent, JSON.stringify(data), c.created, c.updated, c.deleted, JSON.stringify(c.clock)); if (data.status) log(c.id, { field: 'status', from: null, to: data.status, at: c.created })
        }
        for (const u of p.updates) {
          const row = this.row(u.id)!, data = JSON.parse(row.data), old = data.file as FileMeta | undefined
          for (const [k, v] of Object.entries(u.data)) if (k !== 'file') { if (v === null) delete data[k]; else data[k] = v }
          if ('file' in u.data) { if (old) this.drop(old.path); if (u.data.file) data.file = store(u.data.file); else delete data.file }
          this.db.prepare('UPDATE records SET data = ?, updated = ?, deleted = ?, clock = ? WHERE id = ?').run(JSON.stringify(data), u.changes.length ? now : row.updated, u.deleted, JSON.stringify(u.clock), u.id)
          for (const c of u.changes) log(u.id, c)
        }
        for (const g of p.gone) this.db.prepare('INSERT OR REPLACE INTO gone VALUES (?, ?, ?, 0)').run(g.id, g.at, JSON.stringify(g.seen))
      })
    } catch (e) { for (const f of written) rmSync(f, { force: true }); throw e }
    this.opened = null; this.sweep()
    // The copies from before each share are only for a mistake noticed soon after.
    for (const old of readdirSync(join(this.dir, 'backups')).filter(f => f.startsWith('before-share-')).sort().slice(0, -5)) rmSync(join(this.dir, 'backups', old))
    return { added: p.added.length, changed: p.changed.length, trashed: p.trashed.length, safety }
  }
}
