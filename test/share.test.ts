import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { lock, unlock } from '../shared/crypt.ts'
import type { Pick } from '../shared/merge.ts'
import type { RecordType } from '../shared/schema.ts'
import { Store } from '../server/store.ts'

const dirs: string[] = [], stores: Store[] = [], PASS = 'blue-door-77'
const phone = () => { const d = mkdtempSync(join(tmpdir(), 'gharbook-share-')); dirs.push(d); const s = new Store(d); stores.push(s); return s }
after(() => { stores.forEach(s => s.close()); dirs.forEach(d => rmSync(d, { recursive: true, force: true })) })
const make = (s: Store, type: RecordType, data: Record<string, unknown>, parent?: string, now?: string) => s.batch([{ op: 'create', type, data, parent }], now).records[0]
const set = (s: Store, id: string, data: Record<string, unknown>, now?: string) => s.batch([{ op: 'update', id, data }], now)
/** One phone sends its file to the other. Answers are given by field label. */
async function send(a: Store, b: Store, answers: Record<string, Pick> = {}, pick: string[] | null = null) {
  const p = await b.openShare((await a.share(pick, PASS, '', 1000)).bytes, PASS), choices = Object.fromEntries(p.conflicts.filter(c => answers[c.label]).map(c => [c.key, answers[c.label]]))
  b.joinShare(p.token, choices); return p
}
/** What a person can see, leaving out what may differ between two phones: private marks, file paths and the time of saving. */
const seen = (s: Store) => JSON.stringify(s.state().records.map(({ updated, only_me, file, created, deleted, ...r }) => ({ ...r, links: r.links?.slice().sort(), file: file?.sha, deleted: !!deleted })).map(r => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)).sort())).sort((a, b) => String(a.id).localeCompare(String(b.id))), null, 1)

/** Without the trash: something deleted before it was ever shared is not passed on. */
const live = (s: Store) => JSON.stringify((JSON.parse(seen(s)) as { deleted: boolean }[]).filter(r => !r.deleted), null, 1)

test('a first share brings everything over, with files, and nothing marked Only me', async () => {
  const a = phone(), b = phone(), t = make(a, 'thing', { title: 'Fridge', price: 30000 }), h = make(a, 'health', { title: 'Secret visit' }), secret = make(a, 'thing', { title: 'Hidden gift', only_me: true })
  a.addFile(strToU8('the bill'), 'bill.pdf', { links: [t.id], kind: 'Bill / invoice' }); a.addFile(strToU8('the report'), 'report.pdf', { links: [h.id] }); const c = make(a, 'contact', { title: 'Raju' }); make(a, 'service', { title: 'Repair', by: c.id }, t.id); const both = a.addFile(strToU8('both'), 'both.pdf', { links: [t.id, secret.id] }).id
  const file = (await a.share(null, PASS)).bytes, inside = new TextDecoder().decode(unzipSync(await unlock(file, PASS))['share.json'])
  for (const w of ['Secret visit', 'Hidden gift', 'report', h.id, secret.id, both, 'only_me']) assert.ok(!inside.includes(w), w)
  assert.ok(!Buffer.from(file).includes('Fridge'))
  const p = await send(a, b); assert.equal(p.added.length, 4); assert.equal(p.files, 1); assert.equal(p.skipped, 0)
  const d = b.state().records.find(r => r.type === 'document')!; assert.ok(b.file(d.id)); assert.equal(b.state().records.find(r => r.type === 'service')!.by, c.id)
  const again = await send(a, b); assert.deepEqual([again.added.length, again.changed.length, again.conflicts.length, again.files], [0, 0, 0, 0])
})
test('two phones edit different fields of the same record: both edits survive, nobody is asked', async () => {
  const a = phone(), b = phone(), t = make(a, 'thing', { title: 'Fridge', price: 1 }); await send(a, b)
  set(a, t.id, { price: 2 }); set(b, t.id, { room: 'Kitchen' }); make(a, 'contact', { title: 'From A' }); make(b, 'contact', { title: 'From B' }); make(b, 'service', { title: 'Repair' }, t.id)
  assert.equal((await send(a, b)).conflicts.length, 0); assert.equal((await send(b, a)).conflicts.length, 0); assert.equal(seen(a), seen(b)); assert.deepEqual([a.get(t.id)!.price, a.get(t.id)!.room, a.rows().length], [2, 'Kitchen', 4])
})
test('both changed the same field: the newest is suggested, the choice is kept, and the other phone follows without asking again', async () => {
  for (const pick of ['mine', 'theirs'] as Pick[]) {
    const a = phone(), b = phone(), t = make(a, 'thing', { title: 'Fridge', price: 1 }); await send(a, b)
    set(a, t.id, { price: 2 }, '2027-01-01T10:00:00.000Z'); set(b, t.id, { price: 3 }, '2027-01-02T10:00:00.000Z')
    const p = await send(a, b, { Price: pick }); assert.equal(p.conflicts.length, 1); assert.deepEqual([p.conflicts[0].mine, p.conflicts[0].theirs, p.conflicts[0].pick], [3, 2, 'mine'])
    assert.equal(b.get(t.id)!.price, pick === 'mine' ? 3 : 2); assert.equal((await send(b, a)).conflicts.length, 0); assert.equal(seen(a), seen(b))
  }
})
test('a wrong clock on one phone does not bring an old value back', async () => {
  const a = phone(), b = phone(), t = make(a, 'thing', { title: 'Fridge', price: 1 }, undefined, '2030-01-01T00:00:00.000Z') // A's clock is years ahead.
  await send(a, b); set(b, t.id, { price: 2 }, '2027-01-01T00:00:00.000Z')
  const p = await send(b, a); assert.equal(p.conflicts.length, 0); assert.equal(a.get(t.id)!.price, 2)
  const q = await send(a, b); assert.equal(q.conflicts.length, 0); assert.equal(b.get(t.id)!.price, 2)
})
test('both changed it to the same thing: no question, and later edits still follow', async () => {
  const a = phone(), b = phone(), t = make(a, 'thing', { title: 'Fridge' }); await send(a, b); set(a, t.id, { room: 'Hall' }); set(b, t.id, { room: 'Hall' })
  assert.equal((await send(a, b)).conflicts.length, 0); assert.equal((await send(b, a)).conflicts.length, 0); set(a, t.id, { room: 'Kitchen' }); assert.equal((await send(a, b)).conflicts.length, 0); assert.equal(b.get(t.id)!.room, 'Kitchen')
})
test('deleted on one side, untouched on the other: it goes to the trash there too, and can come back', async () => {
  const a = phone(), b = phone(), t = make(a, 'thing', { title: 'Fridge' }); make(a, 'service', { title: 'Repair' }, t.id); await send(a, b)
  a.batch([{ op: 'delete', id: t.id }]); const p = await send(a, b); assert.equal(p.conflicts.length, 0); assert.equal(p.trashed.length, 2); assert.equal(seen(a), seen(b))
  b.batch([{ op: 'restore', id: t.id }]); await send(b, a); assert.equal(a.get(t.id)!.deleted, null); assert.equal(seen(a), seen(b))
})
test('deleted on one side, changed on the other: the person decides, both ways round', async () => {
  for (const keep of [true, false]) {
    const start = async () => { const a = phone(), b = phone(), t = make(a, 'thing', { title: 'Fridge' }), s = make(a, 'service', { title: 'Old repair' }, t.id); await send(a, b); a.batch([{ op: 'delete', id: t.id }]); make(b, 'service', { title: 'New repair' }, t.id); return { a, b, t, s } }
    const x = await start(), p = await send(x.a, x.b, { 'Changed here, deleted there': keep ? 'mine' : 'theirs' }); assert.equal(p.conflicts.length, 1)
    assert.equal(!x.b.get(x.t.id)!.deleted, keep); assert.equal(!x.b.get(x.s.id)!.deleted, keep); assert.equal((await send(x.b, x.a)).conflicts.length, 0); assert.equal(live(x.a), live(x.b))
    const y = await start(), q = await send(y.b, y.a, { 'Deleted here, changed there': keep ? 'theirs' : 'mine' }); assert.equal(q.conflicts.length, 1)
    assert.equal(!y.a.get(y.t.id)!.deleted, keep); assert.equal((await send(y.a, y.b)).conflicts.length, 0); assert.equal(live(y.a), live(y.b))
  }
})
test('removed for good: a share does not bring it back, unless it has changed since and is wanted', async () => {
  const a = phone(), b = phone(), t = make(a, 'thing', { title: 'Fridge' }); await send(a, b); a.batch([{ op: 'delete', id: t.id }, { op: 'purge', id: t.id }])
  const p = await send(b, a); assert.equal(p.added.length, 0); assert.equal(a.get(t.id), undefined)
  set(b, t.id, { room: 'Hall' }); assert.equal((await send(b, a, { 'Deleted here, changed there': 'mine' })).conflicts.length, 1); assert.equal(a.get(t.id), undefined); assert.equal((await send(b, a)).conflicts.length, 0)
  set(b, t.id, { room: 'Kitchen' }); await send(b, a, { 'Deleted here, changed there': 'theirs' }); assert.equal(a.get(t.id)!.room, 'Kitchen')
  // The other way round it is moved to the trash, never removed.
  const c = phone(), d = phone(), u = make(c, 'thing', { title: 'Fan' }); await send(c, d); c.batch([{ op: 'delete', id: u.id }, { op: 'purge', id: u.id }]); await send(c, d); assert.ok(d.get(u.id)!.deleted)
})
test('links to private or unshared records survive the other phone editing the same list', async () => {
  const a = phone(), b = phone(), t = make(a, 'thing', { title: 'Fridge' }), mine = make(a, 'document', { title: 'Mine', only_me: true }), u = make(a, 'thing', { title: 'Fan' }), p = make(a, 'policy', { title: 'Home', for: [t.id, mine.id, u.id] })
  await send(a, b, {}, [p.id, t.id]); assert.deepEqual(b.get(p.id)!.for, [t.id]); const v = make(b, 'thing', { title: 'Sofa' }); set(b, p.id, { for: [t.id, v.id] })
  await send(b, a); assert.deepEqual([...a.get(p.id)!.for].sort(), [t.id, mine.id, u.id, v.id].sort())
  // Both add to the list: both additions stay.
  const w = make(a, 'thing', { title: 'Lamp' }), x = make(b, 'thing', { title: 'Desk' }); set(a, p.id, { for: [...a.get(p.id)!.for, w.id] }); set(b, p.id, { for: [...b.get(p.id)!.for, x.id] })
  assert.equal((await send(a, b)).conflicts.length, 0); await send(b, a); await send(a, b); assert.ok([w.id, x.id].every(id => a.get(p.id)!.for.includes(id) && b.get(p.id)!.for.includes(id)))
  // Taking one out is passed on too.
  set(a, p.id, { for: a.get(p.id)!.for.filter((i: string) => i !== t.id) }); await send(a, b); assert.ok(!b.get(p.id)!.for.includes(t.id))
})
test('a replaced file is asked about when both sides replaced it, and is stored safely', async () => {
  const a = phone(), b = phone(), d = a.addFile(strToU8('one'), 'x.pdf').id; await send(a, b); b.addFile(strToU8('two'), 'y.pdf', { document: d }); await send(b, a); assert.equal(a.file(d)!.name, 'y.pdf')
  a.addFile(strToU8('A3'), 'a.pdf', { document: d }); b.addFile(strToU8('B3'), 'b.pdf', { document: d }); const p = await send(a, b, { File: 'theirs' }); assert.deepEqual([p.conflicts[0].mine, p.conflicts[0].theirs], ['b.pdf', 'a.pdf']); assert.equal(b.file(d)!.name, 'a.pdf'); await send(b, a); assert.equal(seen(a), seen(b))
})
test('paying the same month on both phones shows both payments, and the due date moves once', async () => {
  const { pay } = await import('../shared/logic.ts'), a = phone(), b = phone(), r = make(a, 'bill', { title: 'Rent', next_due: '2027-01-05', every: 'Every month', amount: 9 }); await send(a, b)
  a.batch(pay(a.get(r.id)!, '2027-01-04').ops); b.batch(pay(b.get(r.id)!, '2027-01-05').ops); const p = await send(a, b); assert.equal(p.conflicts.length, 0); await send(b, a); assert.equal(seen(a), seen(b)); assert.equal(a.get(r.id)!.next_due, '2027-02-05'); assert.equal(a.rows().length, 3)
})
test('a strange or damaged share file changes nothing', async () => {
  const a = phone(); make(a, 'thing', { title: 'Fridge' }); const before = seen(a), wrap = async (o: unknown, extra = {}) => lock(zipSync({ 'share.json': strToU8(JSON.stringify(o)), ...extra }), PASS, 1000)
  await assert.rejects(a.openShare(strToU8('nope')), /not a share file from this app/); await assert.rejects(a.openShare(await a.exportWhole()), /full backup, not a share/); await assert.rejects(a.openShare((await a.share(null, PASS)).bytes, 'wrong one'), /does not open/); await assert.rejects(a.importZip((await a.share(null, PASS)).bytes, PASS), /share file, not a backup/)
  await assert.rejects(a.openShare(await wrap({ app: 'gharbook-share', version: 2, records: [] }), PASS), /newer version/)
  const id = () => crypto.randomUUID(), base = { parent: null, created: '2027-01-01T00:00:00.000Z', updated: '2027-01-01T00:00:00.000Z', deleted: null, clock: {} }
  const p = await a.openShare(await wrap({ app: 'gharbook-share', version: 1, records: [{ ...base, id: '../x', type: 'thing', data: { title: 'x' } }, { ...base, id: id(), type: 'rocket', data: { title: 'x' } }, { ...base, id: id(), type: 'thing', data: { title: '' } }, { ...base, id: id(), type: 'payment', parent: id(), data: { title: 'lost' } },
    { ...base, id: id(), type: 'document', data: { title: 'File', file: { name: '../../evil.exe', sha: 'a'.repeat(64), path: '../../evil.exe' } } }, { ...base, id: id(), type: 'thing', data: { title: 'Good', price: 'lots', junk: 1, website: 'javascript:1' } }] }), PASS)
  assert.deepEqual(p.added.map(x => x.title), ['File', 'Good']); assert.equal(p.skipped, 6); assert.equal(p.files, 0); assert.equal(seen(a), before)
  a.joinShare(p.token, {}); const good = a.state().records.find(r => r.title === 'Good')!; assert.deepEqual([good.price, good.junk], [undefined, undefined]); assert.throws(() => a.joinShare(p.token, {}), /again/)
})
test('three rounds of random edits on two phones always end up the same', async () => {
  let seed = 7; const rnd = (n: number) => (seed = seed * 48271 % 2147483647) % n
  for (let round = 0; round < 12; round++) {
    const a = phone(), b = phone(); for (let i = 0; i < 4; i++) make(a, 'thing', { title: 'T' + i }); await send(a, b)
    for (let k = 0; k < 3; k++) {
      for (const s of [a, b]) for (let i = 0; i < 5; i++) {
        const live = s.state().records.filter(r => !r.deleted && r.type === 'thing'), dead = s.state().records.filter(r => r.deleted && !r.parent), r = live[rnd(Math.max(1, live.length))], at = new Date(Date.UTC(2027, 0, 1 + rnd(300))).toISOString()
        const act = rnd(7)
        if (act < 3 && r) set(s, r.id, { [['room', 'price', 'brand'][rnd(3)]]: rnd(3) + 1 + '' }, at); else if (act === 3 && r) make(s, 'service', { title: 'S' + rnd(99) }, r.id, at); else if (act === 4 && r) s.batch([{ op: 'delete', id: r.id }], at); else if (act === 5 && dead.length) s.batch([{ op: 'restore', id: dead[rnd(dead.length)].id }], at); else make(s, 'thing', { title: 'N' + rnd(99) }, undefined, at)
      }
      await send(a, b); await send(b, a); const again = await send(a, b)
      assert.equal(again.conflicts.length, 0, `round ${round}.${k}`)
      assert.equal(live(a), live(b), `round ${round}.${k}`)
      for (const s of [a, b]) for (const r of s.state().records) if (r.parent && !r.deleted) assert.equal(s.get(r.parent)!.deleted, null)
    }
  }
})
test('accounts and household help: shared, backed up and restored whole; a private account stays behind', async () => {
  const a = phone(), b = phone(), p = make(a, 'person', { title: 'Asha' }), acc = make(a, 'account', { title: 'FD', kind: 'Fixed deposit', number: '0982', nominee: 'Ravi', holder: p.id, matures: '2027-01-05' }); make(a, 'account', { title: 'Hidden account', only_me: true })
  const h = make(a, 'helper', { title: 'Sunita', pay: 6000, days_ok: 2, cut: 200 }); make(a, 'absence', { title: 'Half day off', date: '2026-12-10', half: true }, h.id); make(a, 'wage', { title: 'December 2026', kind: 'Salary', amount: 4000, month: '2026-12', taken_back: 1000, date: '2026-12-31' }, h.id); make(a, 'bill', { title: 'Rent', paid_from: acc.id })
  const sent = await send(a, b); assert.deepEqual([sent.added.length, sent.skipped], [6, 0]); assert.ok(!JSON.stringify(b.state()).includes('Hidden account')); assert.equal((await send(b, a)).changed.length, 0)
  const w = b.state().records.find(r => r.type === 'wage')!; assert.deepEqual([w.parent, w.month, w.taken_back], [h.id, '2026-12', 1000])
  const c = phone(), { readFile } = await import('node:fs/promises'); await c.importZip(new Uint8Array(await readFile(join(a.dir, 'backups', await a.zipToDisk('t.zip'))))); assert.equal(seen(c), seen(a))
})
