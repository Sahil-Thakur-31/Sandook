import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { addDays, makeIndex } from '../shared/logic.ts'
import { emergencyHtml, familyHtml } from '../shared/paper.ts'
import type { Rec } from '../shared/schema.ts'
import { bodyOf, waiting } from '../shared/waiting.ts'

const rec = (type: string, id: string, data: object) => ({ id, type, created: '2026-12-01T00:00:00.000Z', updated: '2026-12-01T00:00:00.000Z', deleted: null, parent: null, ...data }) as unknown as Rec
const now = new Date('2026-12-29T09:00:00'), on = { remind: { on: true, at: '08:00', evening: true } }

test('messages wait in order, none in the past, and nothing when reminders are off', () => {
  const ix = makeIndex([rec('bill', 'b', { title: 'Rent', status: 'Active', every: 'Every month', next_due: '2027-01-05', amount: 100 })]), w = waiting(ix, on, now, 60)
  assert.ok(w.length > 0); assert.ok(w.every(x => x.when > now)); assert.deepEqual(w.map(x => +x.when), w.map(x => +x.when).sort((a, b) => a - b))
  assert.equal(new Set(w.map(x => x.id)).size, w.length); assert.deepEqual(waiting(ix, {}, now, 60), [])
  const due = w.find(x => x.id === 'm-2027-01-05'); assert.ok(due); assert.equal(due.when.getHours(), 8); assert.equal(w.find(x => x.id === 'e-2027-01-04')?.when.getHours(), 19)
})
test('a phone that holds few messages is told to open the app at the end', () => {
  const ix = makeIndex(Array.from({ length: 90 }, (_, i) => rec('bill', 'b' + i, { title: 'Bill ' + i, status: 'Active', every: 'One time', next_due: addDays('2026-12-30', i), amount: 1 }))), w = waiting(ix, on, now, 60)
  assert.equal(w.length, 60); assert.match(w[59].m.title, /Open the app/); assert.doesNotMatch(w[58].m.title, /Open the app/)
})
test('a long message is cut and says how much more there is', () => {
  const m = { day: '2027-01-01', n: 15, title: '15 things', lines: Array.from({ length: 15 }, (_, i) => 'Line ' + i) } as Parameters<typeof bodyOf>[0]
  assert.equal(bodyOf(m).split('\n').length, 13); assert.match(bodyOf(m), /and 3 more$/)
})
test('printed pages hold what was typed as text, never as page code', () => {
  const ix = makeIndex([rec('person', 'p', { title: '<img src=x onerror=1>', blood: 'O+', allergies: 'A & "B"', dob: '1960-01-01' }), rec('account', 'a', { title: '</td><script>', kind: 'Savings', company: 'Bank' })])
  const e = emergencyHtml(ix, { name: '<b>Home</b>', address: 'One\nTwo' }, '2026-12-29', () => 66), f = familyHtml(ix, {}, '2026-12-29')
  assert.ok(e.includes('&lt;img src=x onerror=1&gt;') && e.includes('A &amp; &quot;B&quot;') && e.includes('&lt;b&gt;Home') && e.includes('112') && e.includes('O+')); assert.ok(!/<img|<script/.test(e + f)); assert.ok(f.includes('Not noted'))
})
test('no plain file hides the Android or iPhone version of itself', () => {
  // The bundler tries every .ts name before any .tsx name, so layouts.ts would be used instead of layouts.android.tsx.
  const src = new URL('../mobile/src/', import.meta.url), own = readdirSync(src).filter(f => /\.(android|ios|web)\.tsx$/.test(f)); assert.ok(own.length > 0)
  for (const f of own) assert.ok(!existsSync(new URL(f.replace(/\.\w+\.tsx$/, '.ts'), src)), `${f} would never be used`)
})
test('every widget has a picture for the phone’s list, in light and dark, and its icons are packed', () => {
  const read = (p: string) => readFileSync(new URL('../mobile/' + p, import.meta.url), 'utf8'), names = [...read('app.config.js').matchAll(/widget\('(\w+)'/g)].map(m => m[1]), android = read('src/layouts.android.tsx'), ios = read('src/layouts.ios.tsx'); assert.ok(names.length >= 5)
  for (const n of names) { for (const t of ['light', 'dark']) assert.ok(existsSync(new URL(`../mobile/assets/widgets/${t}/gharbook_${n.toLowerCase()}_preview.png`, import.meta.url)), `${n}, ${t}`); for (const s of [android, ios]) assert.ok(s.includes(`'Gharbook${n}'`), n) }
  for (const i of new Set(android.match(/\bi_\w+/g))) assert.ok(read('plugins/widgets.js').includes(`'${i}'`), i)
})
test('the Android build notices changes in the shared folder', () => {
  const read = (p: string) => readFileSync(new URL('../mobile/' + p, import.meta.url), 'utf8'); assert.ok(read('app.config.js').includes("'./plugins/shared.js'")); assert.match(read('plugins/shared.js'), /inputs\.dir\(sandookShared\)[^]*layouts\.android\.tsx/)
})
