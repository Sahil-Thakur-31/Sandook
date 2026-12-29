import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as L from '../shared/logic.ts'
import { reminders } from '../shared/reminders.ts'
import { clean, DOC_TYPES, MODULES, TYPES, type Op, type Rec, type RecordType } from '../shared/schema.ts'
import { buckets, fill, fromOf, spendStats, ticks, type Period } from '../shared/spending.ts'
import { snapshot, tapped } from '../shared/widgets.ts'

let n = 0
const rec = (type: RecordType, data: object, parent: string | null = null): Rec => ({ id: `r${++n}`, type, parent, created: `2026-12-20T00:00:${String(n % 60).padStart(2, '0')}Z`, updated: '', deleted: null, title: type, ...data }) as Rec
const T = '2026-12-29', at = (...r: Rec[]) => L.makeIndex(r), alerts = (r: Rec[], day = T, s: L.Settings = {}) => L.attention(at(...r), s, day).filter(a => a.level !== 'tidy')
/** Applies operations to plain records, the way the store does. */
function apply(rs: Rec[], ops: Op[]): Rec[] {
  let out = rs.map(r => ({ ...r }))
  for (const o of ops) {
    if (o.op === 'create') { const d = clean(o.type, o.data); assert.deepEqual(d.errors, {}); out.push({ ...rec(o.type, {}, o.parent ?? null), ...Object.fromEntries(Object.entries(d.data).filter(([, v]) => v !== null)), id: o.id! } as Rec) }
    if (o.op === 'update') { const d = clean(out.find(r => r.id === o.id)!.type, o.data, true); assert.deepEqual(d.errors, {}); out = out.map(r => { if (r.id !== o.id) return r; const x: any = { ...r, ...d.data }; for (const k in x) if (x[k] === null && k !== 'parent' && k !== 'deleted') delete x[k]; return x }) }
    if (o.op === 'purge') out = out.filter(r => r.id !== o.id)
  }
  return out
}
const bare = (r: Rec) => { const { id, created, updated, ...x } = r; return x }

test('schema: every reference in it resolves', () => {
  for (const t of TYPES) {
    const m = MODULES[t], keys = m.fields.map(f => f.key)
    assert.equal(new Set(keys).size, keys.length, `${t} has duplicate fields`)
    for (const k of [m.titleKey, m.statusKey, m.dateKey, ...(m.subtitle ?? [])]) if (k) assert.ok(keys.includes(k), `${t}.${k}`)
    for (const s of m.slots ?? []) assert.ok(DOC_TYPES.includes(s), `${t} slot ${s}`)
    for (const f of m.fields) { if (f.type === 'select') assert.ok(f.options?.length); if (f.type === 'ref') assert.ok(f.to && TYPES.includes(f.to)); assert.ok(!['id', 'type', 'parent', 'created', 'updated', 'deleted', 'file', 'clock'].includes(f.key)) }
    if (m.group !== 'Child') assert.ok(keys.includes('only_me'), `${t} cannot be kept private`)
    assert.deepEqual(m.fields.filter(f => f.required).map(f => f.key), ['title'], `${t} asks for more than a title`)
  }
  assert.equal(new Set(DOC_TYPES).size, DOC_TYPES.length)
})
test('clean: validates, tidies and refuses unknown fields', () => {
  assert.deepEqual(clean('thing', { title: ' Fridge ', price: '32,500.50', warranty: '2028-02-29' }), { data: { title: 'Fridge', price: 32500.5, warranty: '2028-02-29' }, errors: {} })
  assert.deepEqual(Object.keys(clean('bill', { title: '', next_due: '2027-02-30', every: 'Sometimes', typo: 1, remind_days: 400 }).errors).sort(), ['every', 'next_due', 'remind_days', 'title', 'typo'])
  assert.equal(clean('bill', { title: 'x', website: 'example.in' }).data.website, 'https://example.in'); assert.ok(clean('bill', { title: 'x', website: 'javascript:alert(1)' }).errors.website)
  assert.equal(L.pasteCell(MODULES.bill.fields.find(f => f.key === 'every')!, 'Monthly'), 'Every month'); assert.equal(L.pasteCell(MODULES.bill.fields.find(f => f.key === 'next_due')!, '5 Jan 2027'), '2027-01-05')
})

test('paying moves on from the due date, however late, and can be undone', () => {
  const b = rec('bill', { title: 'Rent', next_due: '2026-12-31', every: 'Every month', amount: 15000 }), late = L.pay(b, '2027-01-20')
  const [b2, p] = apply([b], late.ops)
  assert.equal(b2.next_due, '2027-01-31'); assert.equal(b2.first_due, '2026-12-31'); assert.deepEqual([p.title, p.amount, p.date, p.covers, p.parent], ['December 2026', 15000, '2027-01-20', '2026-12-31', b.id])
  const [b3] = apply([b2, p], L.pay(b2, '2027-01-31').ops), [b4] = apply([b3], L.pay(b3, '2027-02-28').ops); assert.deepEqual([b3.next_due, b4.next_due], ['2027-02-28', '2027-03-31'])
  assert.deepEqual(apply([b2, p], late.undo).map(bare), [bare(b)])
})
test('an amount that changes is never guessed, and a payment outside the schedule leaves the date alone', () => {
  const b = rec('bill', { title: 'Electricity', next_due: '2027-01-05', every: 'Every month', amount: 900, varies: true })
  assert.equal(apply([b], L.pay(b, T).ops)[1].amount, undefined); assert.equal(L.finish(b, 'next_due')!.ask, true); assert.equal(L.finish({ ...b, varies: false }, 'next_due')!.ask, false)
  const [same, extra] = apply([b], L.pay(b, T, { covers: false, amount: 50 }).ops); assert.equal(same.next_due, '2027-01-05'); assert.equal(extra.covers, undefined)
  const once = rec('bill', { title: 'Deposit', next_due: '2026-12-30', every: 'One time' }); assert.equal(apply([once], L.pay(once, T).ops)[0].next_due, undefined)
})
test('servicing counts from the day it was done; a repair leaves the dates alone', () => {
  const v = rec('vehicle', { title: 'Swift', service_every: 'Every 6 months', service_due: '2026-11-01', service_km: 10000, service_due_km: 40000, odometer: 40200, odometer_on: '2026-12-01' })
  const done = L.serve(v, T, { odometer: 41000, cost: 4200 }), [v2, s] = apply([v], done.ops)
  assert.deepEqual([v2.service_due, v2.service_due_km, v2.odometer, v2.odometer_on], ['2027-06-29', 51000, 41000, T]); assert.deepEqual([s.covers, s.covers_km, s.cost], ['2026-11-01', 40000, 4200])
  assert.deepEqual(apply([v2, s], done.undo).map(bare), [bare(v)])
  const [v3] = apply([v], L.serve(v, T, { title: 'Puncture', regular: false }).ops); assert.deepEqual(bare(v3), bare(v))
  // No reading taken: the next distance is unknown, not invented.
  assert.equal(apply([v], L.serve(v, T).ops)[0].service_due_km, undefined)
  // An old bill entered later does not turn the odometer back.
  assert.equal(apply([v], L.serve(v, T, { date: '2026-06-01', odometer: 30000, regular: false }).ops)[0].odometer, 40200)
})
test('removing the latest payment or service puts its date back; removing an older one does not', () => {
  const b = rec('bill', { next_due: '2026-11-05', every: 'Every month' }), one = apply([b], L.pay(b, T).ops), two = apply(one, L.pay(one[0], T).ops), [old, latest] = two.filter(r => r.type === 'payment')
  assert.equal(two[0].next_due, '2027-01-05'); assert.deepEqual(L.putBack(at(...two), latest), [{ op: 'update', id: b.id, data: { next_due: '2026-12-05' } }]); assert.deepEqual(L.putBack(at(...two), old), [])
  const t = rec('thing', { service_every: 'Every year', service_due: '2026-12-01' }), s = apply([t], L.serve(t, T).ops); assert.deepEqual(L.putBack(at(...s), s[1]), [{ op: 'update', id: t.id, data: { service_due: '2026-12-01' } }])
})
test('a refill uses up what is left first', () => {
  const m = rec('medicine', { runs_out: '2027-01-02', lasts: 30 }); assert.equal(L.refillUntil(m, T), '2027-02-01'); assert.equal(L.refillUntil({ ...m, runs_out: '2026-12-01' }, T), '2027-01-28'); assert.equal(L.refillUntil({ ...m, lasts: undefined }, T), null)
})

test('alerts: two missed months are said as two', () => {
  const b = rec('bill', { title: 'Internet', next_due: '2026-11-05', every: 'Every month', amount: 799 }), [a] = alerts([b])
  assert.equal(a.level, 'now'); assert.equal(a.title, '2 unpaid: Internet'); assert.equal(a.detail, 'Due 5 Nov 2026 and 5 Dec 2026.'); assert.equal(a.act!.how, 'pay')
})
test('alerts: notice, urgency and silence', () => {
  const bill = (d: string, x = {}) => alerts([rec('bill', { title: 'B', next_due: d, every: 'Every month', ...x })])[0]
  assert.equal(bill('2027-01-04'), undefined); assert.equal(bill('2027-01-03')?.level, 'soon'); assert.equal(bill('2026-12-30')?.level, 'now'); assert.equal(bill('2026-12-30').detail, 'Tomorrow.'); assert.equal(bill('2027-01-10', { remind_days: 15 })?.level, 'soon'); assert.equal(bill('2026-12-01', { status: 'Stopped' }), undefined)
  assert.match(bill('2026-12-28', { auto_pay: true }).title, /Did it go through/); assert.equal(bill('2026-12-28', { auto_pay: true }).level, 'soon')
  assert.match(bill('2026-12-28').title, /was due/)
  assert.equal(alerts([rec('policy', { next_due: '2027-01-25', every: 'Every year' })]).length, 1); assert.equal(alerts([rec('policy', { next_due: '2027-02-25', every: 'Every year' })]).length, 0)
  assert.equal(alerts([rec('vehicle', { puc_until: '2026-12-20' })])[0].level, 'now'); assert.equal(alerts([rec('vehicle', { puc_until: '2026-12-20', status: 'Sold' })]).length, 0)
  assert.equal(alerts([rec('thing', { warranty: '2027-01-15' })]).length, 1); assert.equal(alerts([rec('thing', { warranty: '2027-01-15', ext_warranty: '2028-01-15' })]).length, 0); assert.equal(alerts([rec('thing', { warranty: '2026-12-01' })]).length, 0)
})
test('alerts: distance uses the last reading and says how old it is', () => {
  const [a] = alerts([rec('vehicle', { title: 'Swift', odometer: 39700, odometer_on: '2026-12-01', service_due_km: 40000 })]); assert.equal(a.detail, '300 km left. It read 39,700 km 28 days ago.')
  const old = L.attention(at(rec('vehicle', { title: 'Swift', odometer: 30000, odometer_on: '2026-06-01', service_due_km: 40000 })), {}, T); assert.ok(old.some(a => a.title === 'New odometer reading for Swift?'))
})
test('a vehicle covered by a policy is not reminded twice', () => {
  const v = rec('vehicle', { insurance_until: '2027-01-05' }), p = rec('policy', { kind: 'Vehicle', next_due: '2027-01-05', every: 'Every year', for: [v.id] })
  assert.equal(alerts([v]).length, 1); assert.deepEqual(alerts([v, p]).map(a => a.rec!.type), ['policy'])
})
test('worth tidying: papers, blanks and the monthly backup', () => {
  const tidy = (r: Rec[], s: L.Settings = {}) => L.attention(at(...r), s, T).filter(a => a.level === 'tidy').map(a => a.key.split(':')[0])
  const t = rec('thing', {}), d = rec('document', { kind: 'Bill / invoice', links: [t.id], file: { name: 'b.pdf' } }); assert.deepEqual(tidy([t]), ['bill']); assert.deepEqual(tidy([t, d]), [])
  assert.deepEqual(tidy([rec('bill', { every: 'Every month' })]), ['when']); assert.deepEqual(tidy([rec('payment', { covers: '2026-12-05', date: T }, rec('bill', {}).id)]), ['amount'])
  const five = Array.from({ length: 5 }, () => rec('contact', {})); assert.deepEqual(tidy(five), ['backup']); assert.deepEqual(tidy(five, { last_export: '2026-12-01T00:00:00Z' }), []); assert.deepEqual(tidy(five, { last_export: '2026-11-20T00:00:00Z' }), ['backup'])
})
test('a snoozed alert comes back on its day', () => {
  const b = rec('bill', { next_due: '2026-12-29', every: 'Every month' }), key = alerts([b])[0].key; assert.equal(alerts([b], T, { snoozed: { [key]: '2026-12-31' } }).length, 0); assert.equal(alerts([b], '2026-12-31', { snoozed: { [key]: '2026-12-31' } }).length, 1)
})

test('calendar: missed periods are separate, later ones are marked, birthdays come round', () => {
  const b = rec('bill', { next_due: '2026-11-05', every: 'Every month' }), items = L.calendar(at(b), T), st = (d: string) => L.calState(items.find(c => c.date === d)!, T)
  assert.deepEqual([st('2026-11-05'), st('2026-12-05'), st('2027-01-05')], ['late', 'late', 'maybe']); assert.equal(L.calendar(at(b)).length, 1)
  const p = rec('person', { title: 'Asha', dob: '1996-02-29' }); assert.deepEqual(L.calendar(at(p), T).map(c => [c.date, c.title]), [['2026-02-28', 'Asha, 30'], ['2027-02-28', 'Asha, 31']])
})
test('calendar file: escaped, folded and ends cleanly', () => {
  const ics = L.toIcs(L.calendar(at(rec('bill', { title: 'Rent; flat, 2nd floor ' + 'क'.repeat(60), next_due: '2027-01-05', every: 'Every month' }))), new Date('2026-12-29T00:00:00Z'))
  assert.match(ics, /DTSTART;VALUE=DATE:20270105/); assert.match(ics, /Rent\\; flat\\,/); assert.match(ics, /TRIGGER:-P5D/); assert.ok(ics.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)); assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
})
test('only me: passes down to what is inside and to papers attached to it', () => {
  const h = rec('health', { only_me: true }), d = rec('document', { links: [h.id] }), p = rec('policy', { only_me: true }), c = rec('claim', {}, p.id), t = rec('thing', {}), e = rec('document', { links: [t.id] }), all = at(h, d, p, c, t, e), get = (id: string) => all.byId.get(id)
  assert.deepEqual([h, d, p, c, t, e].map(r => L.isPrivate(get, r)), [true, true, true, true, false, false])
})
test('the last person to fix something, and what it has cost', () => {
  const a = rec('contact', { title: 'Raju' }), b = rec('contact', { title: 'Old' }), t = rec('thing', { price: 30000, service_by: b.id }), s1 = rec('service', { date: '2025-01-01', by: b.id, cost: 500 }, t.id), s2 = rec('service', { date: '2026-01-01', by: a.id, cost: 700 }, t.id), s3 = rec('service', { date: '2026-02-01' }, t.id), ix = at(a, b, t, s1, s2, s3)
  assert.equal(L.lastFixer(ix, t)!.contact.title, 'Raju'); assert.equal(L.spentOn(ix, t.id), 1200); assert.deepEqual(L.jobsOf(ix, b.id).map(r => r.id), [s1.id]); assert.equal(L.lastFixer(at(b, t), t)!.contact.title, 'Old')
})

test('reminders: one summary a morning, no nagging, and the evening before for what matters', () => {
  const s = { remind: { on: true, at: '07:30', evening: true } }, b = rec('bill', { title: 'Rent', next_due: '2027-01-05', every: 'Every month', amount: 10 }), r = reminders(at(b), s, T, 20)
  // Notice at 5 days, urgent the day before, on the day, then 1, 3, 7 and 14 days late.
  assert.deepEqual(r.mornings.map(m => m.day), ['2026-12-31', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-08', '2027-01-12', '2027-01-19']); assert.deepEqual(r.evenings.map(m => m.day), ['2027-01-04'])
  assert.equal(r.mornings.at(-1)!.title, 'Open Gharbook to keep reminders coming')
  assert.equal(reminders(at(b), {}, T).mornings.length, 0)
  const f = rec('health', { title: 'Dr. Rao visit', follow_up: '2026-12-30' }), one = reminders(at(f), { ...s, widgets: { details: true } }, T).mornings[0]; assert.ok(one.title.includes('Dr. Rao visit'), one.title); assert.ok(one.lines[0].startsWith(one.title))
  const m = rec('medicine', { title: 'Metformin', runs_out: '2026-12-30', only_me: true }); assert.ok(!JSON.stringify(reminders(at(m), s, T)).includes('Metformin')); assert.ok(JSON.stringify(reminders(at(m), { ...s, widgets: { details: true } }, T)).includes('Metformin'))
})
test('widget: a tick is one change, and a tick that no longer fits does nothing', () => {
  const b = rec('bill', { title: 'Rent', next_due: '2026-11-30', every: 'Every month', amount: 10 }), v = rec('bill', { title: 'Power', next_due: '2027-01-02', varies: true }), ix = at(b, v), s = snapshot(ix, {}, T)
  assert.deepEqual(s.due.map(d => [d.on, d.act]), [['2026-11-30', { label: 'Paid', ask: false, key: 'next_due' }], ['2027-01-02', { label: 'Paid', ask: true, key: 'next_due' }]])
  const t = { key: s.due[0].key, day: T }, [b2] = apply([b], tapped(ix, t)!.ops); assert.equal(b2.next_due, '2026-12-30'); assert.equal(tapped(at(b2), t), null); assert.equal(tapped(ix, { key: s.due.at(-1)!.key, day: T }), null)
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s)
})
test('spending: the bars add up to the total in every period', () => {
  const b = rec('bill', { kind: 'Rent' }), rows = ['2019-05-01', '2025-12-29', '2026-03-31', '2026-04-01', '2026-10-05', '2026-12-29'].map(date => rec('payment', { date, amount: 100 }, b.id)), t = rec('thing', { bought_on: '2026-12-01', price: 1000 }), ix = at(b, t, ...rows, rec('payment', { date: '2027-05-01', amount: 9 }, b.id), rec('payment', { date: '2026-12-02' }, b.id))
  for (const p of ['90', '365', 'fy', 'all'] as Period[]) { const s = spendStats(ix, fromOf(p, T), T); assert.equal(fill(buckets(p, T, s.first), s.items).reduce((a, x) => a + x.value, 0), s.total, p) }
  const fy = spendStats(ix, fromOf('fy', T), T); assert.equal(fy.total, 1300); assert.equal(fy.year, 1300); assert.equal(fy.blank, 1); assert.deepEqual(fy.kinds, [{ label: 'Things bought', value: 1000 }, { label: 'Rent', value: 300 }])
  assert.deepEqual(ticks(435), [0, 100, 200, 300, 400, 500]); assert.deepEqual(ticks(0), [0, 1])
})
