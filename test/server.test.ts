import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test, type TestContext } from 'node:test'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { pay } from '../shared/logic.ts'
import { createApp } from '../server/app.ts'
import { Store } from '../server/store.ts'

const dirs: string[] = [], stores: Store[] = []
const fresh = () => { const d = mkdtempSync(join(tmpdir(), 'gharbook-')); dirs.push(d); const s = new Store(d); stores.push(s); return s }
after(() => { stores.forEach(s => { try { s.close() } catch { /* already closed */ } }); dirs.forEach(d => rmSync(d, { recursive: true, force: true })) })
const make = (s: Store, type: any, data: object, parent?: string) => s.batch([{ op: 'create', type, data: data as any, parent }]).records[0]
const pdf = (t: string) => strToU8('%PDF-1.4 ' + t)


test('batch is all or nothing', () => {
  const s = fresh(), id = crypto.randomUUID()
  assert.throws(() => s.batch([{ op: 'create', type: 'bill', id, data: { title: 'Rent' } }, { op: 'create', type: 'payment', parent: id, data: { title: '' } }]), /Enter for/)
  assert.equal(s.rows().length, 0)
  assert.equal(s.batch([{ op: 'create', type: 'bill', id, data: { title: 'Rent' } }, { op: 'create', type: 'payment', parent: id, data: { title: 'May' } }]).records.length, 2)
  assert.throws(() => make(s, 'payment', { title: 'orphan' }), /must belong to a bill or a policy/)
  assert.throws(() => make(s, 'medicine', { title: 'm', person: crypto.randomUUID() }), /does not exist/)
})
test('health records and medicines start as Only me, unless told otherwise', () => {
  const s = fresh(); assert.equal(make(s, 'health', { title: 'Fever' }).only_me, true); assert.equal(make(s, 'medicine', { title: 'M' }).only_me, true); assert.equal(make(s, 'health', { title: 'Fever', only_me: false }).only_me, false); assert.equal(make(s, 'thing', { title: 'Fridge' }).only_me, undefined)
})
test('paying through the store: saved, moved on, undone without a trace', () => {
  const s = fresh(), b = make(s, 'bill', { title: 'Rent', next_due: '2027-01-31', every: 'Every month', amount: 10 }), c = pay(b, '2027-02-03')
  s.batch(c.ops); assert.equal(s.get(b.id)!.next_due, '2027-02-28'); assert.equal(s.rows().length, 2)
  s.batch(c.undo); const { updated: _a, ...now } = s.get(b.id)!, { updated: _b, ...was } = b; assert.deepEqual(now, was); assert.equal(s.rows().length, 1)
})
test('updates are recorded and clearing a field removes it', () => {
  const s = fresh(), e = make(s, 'thing', { title: 'Fridge', status: 'In use', price: 2600 })
  s.batch([{ op: 'update', id: e.id, data: { status: 'Sold', price: '' } }])
  assert.ok(!('price' in s.get(e.id)!)); assert.deepEqual(s.history(e.id).map(h => [h.field, h.from, h.to]).slice(0, 2), [['status', 'In use', 'Sold'], ['price', 2600, null]])
})
test('trash: children follow, earlier deletions stay deleted, purge cleans references and files', () => {
  const s = fresh(), e = make(s, 'person', { title: 'E' }), p = make(s, 'policy', { title: 'P', for: [e.id] }), m = make(s, 'medicine', { title: 'M', person: e.id })
  const v = make(s, 'vehicle', { title: 'V' }), a = make(s, 'service', { title: 'A' }, v.id), b = make(s, 'service', { title: 'B' }, v.id)
  s.batch([{ op: 'delete', id: a.id }], '2026-01-01T00:00:00.000Z'); s.batch([{ op: 'delete', id: v.id }], '2026-01-02T00:00:00.000Z')
  assert.throws(() => s.batch([{ op: 'restore', id: b.id }]), /belongs to first/)
  s.batch([{ op: 'restore', id: v.id }]); assert.equal(s.get(b.id)!.deleted, null); assert.ok(s.get(a.id)!.deleted)
  const d = s.addFile(pdf('x'), 'card.pdf', { links: [e.id] }).id, path = s.file(d)!.full
  assert.throws(() => s.batch([{ op: 'purge', id: e.id }]), /in the trash/)
  s.batch([{ op: 'delete', id: e.id }]); s.batch([{ op: 'purge', id: e.id }])
  assert.equal(s.get(m.id)!.person, undefined); assert.deepEqual(s.get(p.id)!.for, []); assert.deepEqual(s.get(d)!.links, []); assert.ok(existsSync(path))
  s.batch([{ op: 'delete', id: d }]); s.batch([{ op: 'purge', id: d }]); assert.ok(!existsSync(path))
})
test('files: readable names, no path escape, duplicates stored once, replacing removes the old copy', () => {
  const s = fresh(), e = make(s, 'thing', { title: 'E' })
  const r = s.addFile(pdf('1'), '..\\..\\प्रवेश पत्र: GATE?.pdf', { kind: 'Bill / invoice' }), f = s.file(r.id)!
  assert.ok(f.full.startsWith(join(s.dir, 'files'))); assert.match(f.path, /प्रवेश पत्र_ GATE_-[0-9a-f]{8}\.pdf$/)
  const again = s.addFile(pdf('1'), 'copy.pdf', { links: [e.id] }); assert.ok(again.duplicate); assert.equal(again.id, r.id); assert.deepEqual(s.get(r.id)!.links, [e.id])
  s.addFile(pdf('2'), 'new.pdf', { document: r.id }); assert.ok(!existsSync(f.full)); assert.equal(s.file(r.id)!.name, 'new.pdf')
  assert.throws(() => s.addFile(new Uint8Array(), 'e.pdf'), /empty/)
})
test('backup: a zip restores everything into an empty copy, and a bad zip changes nothing', async () => {
  const s = fresh(), e = make(s, 'thing', { title: '=SUM(1)', status: 'In use' }), d = s.addFile(pdf('card'), 'admit.pdf', { links: [e.id], kind: 'Bill / invoice' })
  s.setSettings({ home: { name: 'Asha' } }); s.batch([{ op: 'update', id: e.id, data: { status: 'Sold' } }])
  const name = await s.zipToDisk('t.zip'), zip = new Uint8Array(await (await import('node:fs/promises')).readFile(join(s.dir, 'backups', name)))
  const inside = unzipSync(zip); assert.match(new TextDecoder().decode(inside['csv/things.csv']), /'=SUM\(1\)/)
  const t = fresh(); make(t, 'thing', { title: 'old' })
  const r = await t.importZip(zip); assert.deepEqual([r.records, r.files, r.missing], [2, 1, 0])
  assert.deepEqual({ ...t.state(), backups: 0, dir: 0 }, { ...s.state(), backups: 0, dir: 0 }); assert.ok(t.file(d.id)); assert.equal(t.history(e.id).length, 2)
  await t.restoreBackup(r.safety); assert.equal((t.state().records[0] as any).title, 'old')
  const before = JSON.stringify(t.state().records)
  await assert.rejects(t.importZip(strToU8('nope')), /not a readable zip/); await assert.rejects(t.importZip(zipSync({ 'a.txt': strToU8('a') })), /records.json is missing/)
  await assert.rejects(t.importZip(zipSync({ 'records.json': inside['records.json'], 'files/../../evil.txt': strToU8('a') })), /Unexpected file path/)
  assert.equal(JSON.stringify(t.state().records), before)
})
test('a backup without reminder settings leaves the reminders as they are', async () => {
  const from = fresh(), here = fresh(); here.setSettings({ remind: { on: true, at: '09:00' } })
  await here.importZip(await from.exportWhole()); assert.deepEqual(here.state().settings.remind, { on: true, at: '09:00' })
  from.setSettings({ remind: { on: false } }); await here.importZip(await from.exportWhole()); assert.deepEqual(here.state().settings.remind, { on: false })
})

test('daily snapshot is made once and can be restored', async () => {
  const s = fresh(), e = make(s, 'thing', { title: 'kept' })
  for (let i = 1; i <= 16; i++) s.dailyBackup(`2026-12-${String(i).padStart(2, '0')}`)
  s.dailyBackup('2026-12-16'); assert.equal(readdirSync(join(s.dir, 'backups')).length, 14)
  s.batch([{ op: 'delete', id: e.id }, { op: 'purge', id: e.id }]); await s.restoreBackup('auto-2026-12-16.db'); assert.equal(s.get(e.id)!.title, 'kept')
  await assert.rejects(s.restoreBackup('../gharbook.db'), /does not exist/)
})
test('server refuses other sites, other hosts and unmarked writes', async () => {
  const s = fresh(), app = createApp(s); await new Promise<void>(r => app.listen(0, '127.0.0.1', r)); const port = (app.address() as AddressInfo).port
  const call = (path: string, headers: Record<string, string> = {}, method = 'GET', data = '') => new Promise<{ status: number; headers: any; text: string }>((ok, no) => { const q = request({ port, host: '127.0.0.1', path, method, headers }, r => { let t = ''; r.on('data', c => t += c); r.on('end', () => ok({ status: r.statusCode!, headers: r.headers, text: t })) }); q.on('error', no); q.end(data) })
  const ops = JSON.stringify({ ops: [{ op: 'create', type: 'thing', data: { title: 'x' } }] })
  assert.equal((await call('/api/state')).status, 200)
  assert.equal((await call('/api/state', { host: 'evil.example' })).status, 403)
  assert.equal((await call('/api/state', { 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.equal((await call('/api/batch', {}, 'POST', ops)).status, 403)
  assert.equal((await call('/api/batch', { 'x-gharbook': '1' }, 'POST', ops)).status, 200)
  const bad = await call('/api/batch', { 'x-gharbook': '1' }, 'POST', JSON.stringify({ ops: [{ op: 'create', type: 'payment', data: {} }] })); assert.equal(bad.status, 400)
  const html = s.addFile(strToU8('<script>alert(1)</script>'), 'x.html').id, r = await call('/files/' + html)
  assert.match(r.headers['content-disposition'], /^attachment/); assert.equal(r.headers['content-type'], 'application/octet-stream')
  assert.equal((await call('/files/nope')).status, 404); assert.match((await call('/api/calendar.ics')).text, /BEGIN:VCALENDAR/)
  assert.equal((await call('/api/share', { 'x-gharbook': '1' }, 'POST', JSON.stringify({ pick: null, pass: 'short' }))).status, 400); assert.equal((await call('/api/share', { 'x-gharbook': '1' }, 'POST', JSON.stringify({ pick: null, pass: 'long enough' }))).headers['content-type'], 'application/octet-stream')
  const z = await call('/api/export.zip'); assert.equal(z.status, 200); assert.ok(s.state().settings.last_export)
  await new Promise(r => app.close(r))
})

// Regressions found in review ---------------------------------------------------------------------
import { unlinkSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'

/** Holds a file open the way Word does: nobody else may delete it. The holder always ends with the test. */
async function lock(t: TestContext, path: string) {
  const p = spawn('powershell', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${path.replace(/'/g, "''")}','Open','Read','Read'); 'held'; [Console]::In.ReadLine() | Out-Null; $f.Close()`])
  t.after(() => { p.kill() })
  await new Promise<void>((ok, no) => { p.stdout.once('data', () => ok()); p.once('exit', () => no(new Error('could not lock'))) })
  return () => new Promise<void>(r => { p.once('exit', () => r()); p.stdin.end('\n') })
}
test('a locked old file never costs the new one, and is removed later', { skip: process.platform !== 'win32' }, async t => {
  const s = fresh(), d = s.addFile(pdf('old'), 'offer.pdf').id, old = s.file(d)!.full, free = await lock(t, old)
  s.addFile(pdf('new'), 'offer2.pdf', { document: d }); assert.equal(s.file(d)!.name, 'offer2.pdf'); assert.ok(existsSync(old))
  await free(); s.sweep(); assert.ok(!existsSync(old)); assert.ok(s.file(d))
  const cur = s.file(d)!.full, free2 = await lock(t, cur)
  s.batch([{ op: 'delete', id: d }]); assert.deepEqual(s.batch([{ op: 'purge', id: d }]).purged, [d]); await free2(); s.sweep(); assert.ok(!existsSync(cur))
})
test('odd file names survive storage, backup and restore', async () => {
  const s = fresh(), long = 'x'.repeat(130) + '.pdf'
  const ids = ['GATE 2027... admit card.pdf', long, '..pdf', 'no extension', 'weird.p/d?f', 'CON.pdf'].map((n, i) => s.addFile(pdf('n' + i), n).id)
  for (const id of ids) assert.ok(s.file(id), id)
  assert.equal(s.file(ids[1])!.mime, 'application/pdf'); assert.match(s.file(ids[1])!.path, /\.pdf$/)
  const name = await s.zipToDisk('n.zip'), t = fresh(), r = await t.importZip(await (await import('node:fs/promises')).readFile(join(s.dir, 'backups', name)))
  assert.deepEqual([r.files, r.missing], [6, 0])
})
test('adding a file again repairs a document whose file has gone', () => {
  const s = fresh(), e = make(s, 'thing', { title: 'E' }), d = s.addFile(pdf('a'), 'a.pdf').id; unlinkSync(s.file(d)!.full); assert.equal(s.file(d), null)
  const r = s.addFile(pdf('a'), 'a.pdf', { kind: 'Bill / invoice', links: [e.id] }); assert.equal(r.id, d); assert.equal(r.duplicate, false); assert.ok(s.file(d)); assert.deepEqual([s.get(d)!.kind, s.get(d)!.links], ['Bill / invoice', [e.id]])
})
test('a file edited in the data folder is served whole', async t => {
  const s = fresh(), d = s.addFile(strToU8('short'), 'n.txt').id, app = createApp(s); await new Promise<void>(r => app.listen(0, '127.0.0.1', r))
  t.after(() => { app.close(); app.closeAllConnections() })
  const url = `http://127.0.0.1:${(app.address() as AddressInfo).port}/files/${d}`
  for (const text of ['a much longer text', 'x']) { writeFileSync(s.file(d)!.full, text); assert.equal(await (await fetch(url)).text(), text) }
})
test('a locked backup opens only with its passphrase, and a changed one not at all', async () => {
  const s = fresh(), e = make(s, 'thing', { title: 'Fridge' }); s.addFile(pdf('bill'), 'bill.pdf', { links: [e.id] }); const b = await s.exportWhole('कमरा number 5'), t = fresh()
  assert.ok(!Buffer.from(b).includes('records.json')); await assert.rejects(t.importZip(b), (x: any) => x.status === 401 && /Enter its passphrase/.test(x.message)); await assert.rejects(t.importZip(b, 'कमरा number 6'), (x: any) => x.status === 401 && /does not open/.test(x.message))
  const bent = b.slice(); bent[bent.length - 5] ^= 1; await assert.rejects(t.importZip(bent, 'कमरा number 5'), /does not open/); assert.equal(t.rows().length, 0)
  assert.equal((await t.importZip(b, ' कमरा number 5 ')).records, 2); await assert.rejects(s.exportWhole('short'), /at least 8/)
})
