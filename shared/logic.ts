// Pure functions over the full set of records. No storage or browser code, so all of it is testable.
import { next, addMonths, periodName, periods } from './repeat.ts'
import { ombudsman } from './complain.ts'
import { wantsNominee } from './family.ts'
import { advanceLeft, monthAfter, monthName, monthOf, unpaidMonths } from './helpers.ts'
import { CLAIM_CLOSED, isDate, MODULES, OVER, OWED, type Field, type Op, type Rec, type RecordType } from './schema.ts'

export type Settings = { home?: { name?: string; address?: string }; snoozed?: Record<string, string>; theme?: 'light' | 'dark' | 'system'; last_export?: string; widgets?: { details?: boolean }; remind?: { on?: boolean; at?: string; evening?: boolean } }

// Dates ----------------------------------------------------------------------------------------
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const utc = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
export const addDays = (s: string, n: number) => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10)
export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 864e5)
/** Indian financial year, April to March, e.g. "2026-27". */
export const financialYear = (s: string) => { const y = +s.slice(0, 4) - (+s.slice(5, 7) < 4 ? 1 : 0); return `${y}-${String((y + 1) % 100).padStart(2, '0')}` }

// Index ----------------------------------------------------------------------------------------
export type Index = { all: Rec[]; byId: Map<string, Rec>; byType: Map<RecordType, Rec[]>; kids: Map<string, Rec[]>; back: Map<string, Rec[]> }
export function makeIndex(records: Rec[]): Index {
  const all = records.filter(r => !r.deleted)
  const ix: Index = { all, byId: new Map(), byType: new Map(), kids: new Map(), back: new Map() }
  const push = (m: Map<any, Rec[]>, k: any, r: Rec) => { const a = m.get(k); a ? a.push(r) : m.set(k, [r]) }
  for (const r of all) ix.byId.set(r.id, r)
  for (const r of all) {
    push(ix.byType, r.type, r)
    if (r.parent) push(ix.kids, r.parent, r)
    const seen = new Set<string>()
    for (const f of MODULES[r.type].fields) {
      if (f.type === 'ref' && r[f.key]) seen.add(r[f.key])
      if (f.type === 'refs') for (const id of r[f.key] ?? []) seen.add(id)
    }
    for (const id of seen) if (ix.byId.has(id)) push(ix.back, id, r)
  }
  return ix
}
export const ofType = (ix: Index, t: RecordType) => ix.byType.get(t) ?? []
export const kidsOf = (ix: Index, id: string, t?: RecordType) => (ix.kids.get(id) ?? []).filter(r => !t || r.type === t).sort(byOrder)
export const refsTo = (ix: Index, id: string, t?: RecordType) => (ix.back.get(id) ?? []).filter(r => !t || r.type === t)
export const docsOf = (ix: Index, id: string) => refsTo(ix, id, 'document')
const byOrder = (a: Rec, b: Rec) => (a.order ?? 1e9) - (b.order ?? 1e9) || String(a.date ?? '9999').localeCompare(String(b.date ?? '9999')) || a.created.localeCompare(b.created)
/** The record that has its own page: children resolve to their outermost parent. */
export function rootOf(ix: Index, r: Rec): Rec { let x = r; while (x.parent && ix.byId.has(x.parent)) x = ix.byId.get(x.parent)!; return x }

export function fullTitle(ix: Index, r: Rec): string {
  const root = rootOf(ix, r)
  return root === r ? r.title : `${root.title}: ${r.title}`
}
export const isOver = (r: Rec) => OVER.includes(r.status)
export const rupees = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
/** True when a record must stay on this device: it, something it sits inside, or something a document is attached to is marked Only me. */
export function isPrivate(get: (id: string) => Rec | undefined, r: Rec, depth = 0): boolean {
  if (r.only_me === true || depth > 8) return true
  const up = r.parent ? get(r.parent) : undefined
  if (up && isPrivate(get, up, depth + 1)) return true
  return r.type === 'document' && (r.links ?? []).some((id: string) => { const x = get(id); return !!x && x.type !== 'document' && isPrivate(get, x, depth + 1) })
}

// Pasted cells ----------------------------------------------------------------------------------
const WORDS: Record<string, string[]> = { monthly: ['Every month'], yearly: ['Every year'], annual: ['Every year'], annually: ['Every year'], quarterly: ['Every 3 months'], weekly: ['Every week'], once: ['One time'] }
/** Turns a spreadsheet cell into a field value. Returns undefined when it cannot be understood, so the caller can say so instead of blanking it. */
const SHORT = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** '8', 'aug', 'sept' and 'august' as two digits. A word that is not a month gives '00', which no date accepts. */
const monthNo = (s: string) => /^\d+$/.test(s) ? s.padStart(2, '0') : String(['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'].some(m => m.startsWith(s)) ? SHORT.indexOf(s.slice(0, 3)) + 1 : 0).padStart(2, '0')
export function pasteCell(f: Field, text: string): unknown {
  const v = text.trim(), low = v.toLowerCase()
  if (f.type === 'bool') return /^(yes|y|true|1)$/.test(low) ? true : /^(no|n|false|0|)$/.test(low) ? false : undefined
  if (!v) return ''
  if (f.type === 'select') return f.options!.find(o => o.toLowerCase() === low) ?? WORDS[low]?.find(w => f.options!.includes(w))
  if (f.type === 'date') { const m = /^(\d{1,2})[/. -](\d{1,2}|[a-z]{3,9})[/. -]*(\d{4})$/.exec(low), d = m ? `${m[3]}-${monthNo(m[2])}-${m[1].padStart(2, '0')}` : v; return isDate(d) ? d : undefined }
  if (f.type === 'time') { const m = /^(\d{1,2}):([0-5]\d)(?::\d\d)?\s*(am|pm)?$/.exec(low) ?? /^(\d{1,2})()\s*(am|pm)$/.exec(low); if (!m) return undefined; const h = m[3] ? +m[1] % 12 + (m[3] === 'pm' ? 12 : 0) : +m[1]; return h < 24 && !(m[3] && (+m[1] < 1 || +m[1] > 12)) ? `${String(h).padStart(2, '0')}:${m[2] || '00'}` : undefined }
  if (f.type === 'month') { const m = /^(\d{1,2}|[a-z]{3,9})[/. -]+(\d{4})$/.exec(low), d = m ? `${m[2]}-${monthNo(m[1])}` : v; return /^\d{4}-(0[1-9]|1[0-2])$/.test(d) ? d : undefined }
  if (f.type === 'datetime') {
    if (isDate(v.slice(0, 10)) && /^T([01]\d|2[0-3]):[0-5]\d$/.test(v.slice(10))) return v
    const m = /^(.*?\d{4}|\d{4}-\d\d-\d\d),?\s+(\d{1,2}(?::\d\d)?\s*(?:am|pm)?)$/.exec(low), d = m && pasteCell({ ...f, type: 'date' }, m[1]), t = m && pasteCell({ ...f, type: 'time' }, m[2]); return d && t ? `${d}T${t}` : undefined
  }
  return v
}

// Calendar --------------------------------------------------------------------------------------
export type CalItem = { key: string; date: string; end?: string; time?: string; label: string; title: string; rec: Rec; root: Rec; done: boolean; tentative: boolean; remind?: number }
export const isRepeating = (r: Rec) => r.type === 'bill' || r.type === 'policy'
const LEAD: Partial<Record<RecordType, number>> = { bill: 5, policy: 30 }
export const leadOf = (r: Rec): number => r.remind_days ?? LEAD[r.type] ?? 5
/** The active policy that covers a vehicle, so its own insurance date is not asked for twice. */
export const policyFor = (ix: Index, id: string) => refsTo(ix, id, 'policy').find(p => !isOver(p) && p.kind === 'Vehicle' && p.next_due && (p.for ?? []).includes(id))
/** Every date in the records. With `today`, repeating bills also show each missed period and the coming year, and birthdays appear. */
export function calendar(ix: Index, today?: string): CalItem[] {
  const out: CalItem[] = [], add = (x: Omit<CalItem, 'key'>) => out.push({ key: `${x.rec.id}|${x.label}|${x.date}`, ...x })
  for (const r of ix.all) {
    const root = rootOf(ix, r), base = { title: fullTitle(ix, r), rec: r, root }
    if (r.type === 'person' && r.dob && today) for (const n of [0, 1]) { const y = +today.slice(0, 4) + n - +r.dob.slice(0, 4); if (y > 0) add({ ...base, date: addMonths(r.dob, y * 12), label: 'Birthday', title: `${r.title}, ${y}`, done: false, tentative: false }) }
    const past = r.type === 'payment' || r.type === 'service'
    if (!past && (isOver(r) || isOver(root))) continue
    for (const f of MODULES[r.type].fields) {
      if (!f.cal || !r[f.key]) continue
      if (f.key === 'insurance_until' && policyFor(ix, r.id)) continue
      const date: string = r[f.key], repeats = f.key === 'next_due' && isRepeating(r)
      add({ ...base, date, label: f.cal, done: (past && f.key === 'date') || (f.key === 'follow_up' && !!r.follow_done), tentative: false, remind: repeats ? leadOf(r) : undefined })
      if (repeats && today) for (const d of periods(date, r.every, addDays(today, 366), r.first_due, 80).slice(1)) add({ ...base, date: d, label: f.cal, done: false, tentative: d > today })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
}
export type CalState = 'late' | 'now' | 'next' | 'maybe' | 'done'
/** The states in the order they matter, with the word shown for each. */
export const CAL_STATES: Record<CalState, string> = { late: 'Overdue', now: 'Today', next: 'Upcoming', maybe: 'Repeats later', done: 'Done' }
// These simply take place. Once the day is over there is nothing left to do about them.
const PASSES = ['Birthday', 'Health', 'Warranty ends', 'Extended warranty ends', 'Repair guarantee ends']
/** Where a date stands today. */
export function calState(c: CalItem, today: string): CalState {
  if (c.done) return 'done'
  if ((c.end ?? c.date) < today) return PASSES.includes(c.label) ? 'done' : 'late'
  return c.date <= today ? 'now' : c.tentative ? 'maybe' : 'next'
}

// Finishing something ------------------------------------------------------------------------------
/** A change together with the one that takes it back. */
export type Change = { say: string; ops: Op[]; undo: Op[] }
const change = (r: Rec, to: Record<string, unknown>): { ops: Op[]; undo: Op[] } => ({ ops: [{ op: 'update', id: r.id, data: to }], undo: [{ op: 'update', id: r.id, data: Object.fromEntries(Object.keys(to).map(k => [k, r[k] ?? null])) }] })
const uuid = () => globalThis.crypto.randomUUID()
const inside = (parent: Rec, type: RecordType, data: Record<string, unknown>, move: Record<string, unknown>, say: string): Change => {
  const id = uuid(), m = Object.keys(move).length ? change(parent, move) : { ops: [], undo: [] }
  return { say, ops: [{ op: 'create', type, id, parent: parent.id, data }, ...m.ops], undo: [...m.undo, { op: 'delete', id }, { op: 'purge', id }] }
}
export type PayInput = { title?: string; amount?: number | null; date?: string; reference?: string; how?: string | null; notes?: string; /** False for a payment outside the schedule, which leaves the due date alone. */ covers?: boolean }
/** Saves a payment for the oldest unpaid period and moves the due date on from the date it was due, however late it is paid. */
export function pay(r: Rec, today: string, o: PayInput = {}): Change {
  const due: string | null = o.covers === false ? null : r.next_due ?? null, date = o.date || today
  const amount = o.amount !== undefined ? o.amount : r.varies ? null : r.amount ?? null
  const data = { title: o.title?.trim() || periodName(due ?? date, r.every), date, amount, reference: o.reference ?? null, how: o.how ?? (r.auto_pay ? 'Auto-pay' : null), notes: o.notes ?? null, covers: due }
  const to = due ? next(due, r.every, r.first_due) : null
  return inside(r, 'payment', data, due ? { next_due: to, ...(to && !r.first_due ? { first_due: due } : {}) } : {}, `${r.title} paid${to ? `. Next due ${shortDate(to)}` : ''}`)
}
export type ServeInput = { title?: string; cost?: number | null; date?: string; by?: string | null; odometer?: number | null; kind?: string | null; free?: boolean | null; good_until?: string | null; notes?: string; /** False for a repair, which leaves the service dates alone. */ regular?: boolean }
/** Saves a service. The next one is counted from the day it was done, not from the day it was due. */
export function serve(r: Rec, today: string, o: ServeInput = {}): Change {
  const date = o.date || today, regular = o.regular !== false, move: Record<string, unknown> = {}
  const data = { title: o.title?.trim() || 'Service', date, cost: o.cost ?? null, by: o.by ?? null, odometer: r.type === 'vehicle' ? o.odometer ?? null : null, kind: o.kind ?? (regular ? 'Service' : null), free: o.free || null, good_until: o.good_until ?? null, notes: o.notes ?? null, covers: regular ? r.service_due ?? null : null, covers_km: regular ? r.service_due_km ?? null : null }
  if (regular && (r.service_due || r.service_every)) move.service_due = next(date, r.service_every)
  if (r.type === 'vehicle') {
    if (regular && (r.service_km || r.service_due_km)) move.service_due_km = o.odometer != null && r.service_km ? o.odometer + r.service_km : null
    if (o.odometer != null && (!r.odometer_on || r.odometer_on <= date)) { move.odometer = o.odometer; move.odometer_on = date }
  } else delete (data as Record<string, unknown>).odometer
  return inside(r, 'service', data, move, `Saved for ${r.title}${move.service_due ? `. Next service ${shortDate(move.service_due as string)}` : ''}`)
}
/** When a refill bought today will run out: what is left is used first. */
export const refillUntil = (r: Rec, today: string) => r.lasts ? addDays(r.runs_out && r.runs_out > today ? r.runs_out : today, r.lasts) : null
export function setDate(r: Rec, key: string, value: string | null, say: string): Change { return { say, ...change(r, { [key]: value }) } }

export type Finish = { how: 'pay' | 'serve' | 'refill' | 'done' | 'date'; label: string; key: string; /** True when something has to be asked first, such as an amount that changes. */ ask: boolean }
/** What finishes a date, or null when there is nothing to do about it. */
export function finish(r: Rec, key: string): Finish | null {
  if (key === 'next_due' && isRepeating(r)) return { how: 'pay', key, label: 'Paid', ask: !!r.varies || r.amount == null }
  if (key === 'service_due' || key === 'service_due_km') return { how: 'serve', key, label: 'Serviced', ask: true }
  if (key === 'runs_out') return { how: 'refill', key, label: 'Refilled', ask: !r.lasts }
  if (key === 'follow_up') return { how: 'done', key, label: 'Done', ask: false }
  if (['insurance_until', 'puc_until', 'tax_until', 'rc_until', 'fitness_until', 'valid_until', 'cover_until', 'matures'].includes(key)) return { how: 'date', key, label: 'Renewed', ask: true }
  return null
}
/** Finishes it without asking anything. What is not known, such as a cost, stays empty. */
export function doFinish(r: Rec, f: Finish, today: string): Change | null {
  if (f.how === 'pay') return pay(r, today)
  if (f.how === 'serve') return serve(r, today)
  if (f.how === 'refill') { const to = refillUntil(r, today); return to ? setDate(r, 'runs_out', to, `${r.title} refilled. Lasts until ${shortDate(to)}`) : null }
  if (f.how === 'done') return { say: 'Marked as done', ...change(r, r.type === 'health' ? { follow_done: true } : { follow_up: null }) }
  return null
}
export const finishOf = (c: CalItem) => c.done ? null : finish(c.rec, MODULES[c.rec.type].fields.find(f => f.cal === c.label)?.key ?? '')
/** Removing the latest payment or service puts back the date it had moved. Older ones only leave the history. */
export function putBack(ix: Index, child: Rec): Op[] {
  const p = child.parent ? ix.byId.get(child.parent) : undefined
  if (!p || !child.covers && child.covers_km == null) return []
  if (child.type === 'payment') return (next(child.covers, p.every, p.first_due) ?? null) === (p.next_due ?? null) ? [{ op: 'update', id: p.id, data: { next_due: child.covers } }] : []
  if (child.type !== 'service') return []
  const latest = kidsOf(ix, p.id, 'service').every(s => s.id === child.id || (s.date ?? '') < (child.date ?? '')), data: Record<string, unknown> = {}
  if (latest && child.covers && (next(child.date, p.service_every) ?? null) === (p.service_due ?? null)) data.service_due = child.covers
  if (latest && child.covers_km != null && (child.odometer != null && p.service_km ? child.odometer + p.service_km : null) === (p.service_due_km ?? null)) data.service_due_km = child.covers_km
  return Object.keys(data).length ? [{ op: 'update', id: p.id, data }] : []
}

// About one record ---------------------------------------------------------------------------------
export type Warranty = { until: string; extended: boolean; left: number }
export function warrantyOf(r: Rec, today: string): Warranty | null {
  const extended = !!r.ext_warranty && r.ext_warranty > (r.warranty ?? ''), until = extended ? r.ext_warranty : r.warranty
  return until ? { until, extended, left: daysBetween(today, until) } : null
}
export const servicesOf = (ix: Index, id: string) => kidsOf(ix, id, 'service').sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')) || b.created.localeCompare(a.created))
export const paymentsOf = (ix: Index, id: string) => kidsOf(ix, id, 'payment').sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')) || b.created.localeCompare(a.created))
/** Whoever worked on it last and can be called. */
export function lastFixer(ix: Index, r: Rec): { contact: Rec; on?: string } | null {
  for (const s of servicesOf(ix, r.id)) { const c = s.by && ix.byId.get(s.by); if (c) return { contact: c, on: s.date } }
  const c = r.service_by && ix.byId.get(r.service_by); return c ? { contact: c } : null
}
export const spentOn = (ix: Index, id: string) => kidsOf(ix, id).reduce((n, k) => n + (k.type === 'service' ? k.cost ?? 0 : k.type === 'payment' ? k.amount ?? 0 : 0), 0)
/** Everything a contact has done, newest first. */
export const jobsOf = (ix: Index, id: string) => refsTo(ix, id).filter(r => (r.type === 'service' && r.by === id) || (r.type === 'health' && r.doctor === id)).sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))
/** How far a vehicle is from its next service by distance, using only the last reading entered. */
export function kmLeft(r: Rec, today: string): { left: number; reading: number; age: number | null } | null {
  return r.service_due_km != null && r.odometer != null ? { left: r.service_due_km - r.odometer, reading: r.odometer, age: r.odometer_on ? daysBetween(r.odometer_on, today) : null } : null
}
export const unpaid = (r: Rec, today: string) => r.next_due ? periods(r.next_due, r.every, today, r.first_due) : []

// What needs attention ---------------------------------------------------------------------------
export type Alert = { key: string; level: 'now' | 'soon' | 'tidy'; title: string; detail: string; rec?: Rec; go?: string; date?: string; act?: Finish; /** Can also be told the evening before. */ critical?: boolean }
const inDays = (n: number) => n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n < 0 ? `${-n} days ago` : `in ${n} days`
/** Like inDays, but in months or years when it is far away. */
export function relative(today: string, d: string) {
  const n = daysBetween(today, d), far = Math.abs(n), say = far >= 730 ? `${Math.round(far / 365.25)} years` : `${Math.round(far / 30.44)} months`
  return far < 90 ? inDays(n) : n < 0 ? `${say} ago` : `in ${say}`
}
const cap = (s: string) => s.replace(/^./, m => m.toUpperCase())
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const shortDate = (d: string) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`
const listed = (a: string[]) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`
const km = (n: number) => `${n.toLocaleString('en-IN')} km`

// Each expiry date: how many days before it to speak up, and how many before it is urgent.
const EXPIRY: Partial<Record<RecordType, [key: string, what: string, notice: number, urgent: number][]>> = {
  vehicle: [['insurance_until', 'Vehicle insurance', 30, 3], ['puc_until', 'PUC', 15, 3], ['tax_until', 'Road tax', 30, 3], ['rc_until', 'Registration', 60, 7], ['fitness_until', 'Fitness certificate', 30, 7]],
  policy: [['cover_until', 'Cover', 60, 7]],
  document: [['valid_until', '', 60, 14]],
}
export function attention(ix: Index, settings: Settings, today: string): Alert[] {
  const out: Alert[] = []
  const push = (a: Alert) => { const s = settings.snoozed?.[a.key]; if (!s || s <= today) out.push(a) }
  const has = (r: Rec, ...kinds: string[]) => [r, ...kidsOf(ix, r.id)].some(x => docsOf(ix, x.id).some(d => kinds.includes(d.kind)))

  for (const r of ix.all) {
    // A refused claim is closed, but a complaint about it is not.
    if (r.type === 'claim' && r.complained_on && !['Paid', 'Withdrawn'].includes(r.status) && !isOver(rootOf(ix, r))) {
      const o = ombudsman(r, today)!, ago = daysBetween(o.from, today)
      if (o.open) push({ key: `ombudsman:${r.id}:${o.from}`, level: ago <= 14 || daysBetween(today, o.until) <= 30 ? 'soon' : 'tidy', rec: r, date: ago <= 14 ? o.from : o.until, title: `You can go to the ombudsman: ${fullTitle(ix, r)}`, detail: `${r.answered_on ? 'The insurer refused the complaint' : 'The insurer has had a month to answer'}. Free, until ${shortDate(o.until)}. If it was settled, change the claim to Paid.` })
    }
    if (isOver(r) || isOver(rootOf(ix, r))) continue
    if (r.type === 'account') {
      if (r.matures) { const left = daysBetween(today, r.matures), loan = OWED.includes(r.kind); if (left <= 15) push({ key: `matures:${r.id}:${r.matures}`, level: left <= 3 ? 'now' : 'soon', rec: r, date: r.matures, act: loan ? undefined : finish(r, 'matures')!, title: `${loan ? left < 0 ? 'Ended' : 'Ends' : left < 0 ? 'Matured' : 'Matures'}: ${r.title}`, detail: `${cap(inDays(left))}, on ${shortDate(r.matures)}. ${loan ? 'Ask for the closing letter and any papers they hold.' : 'Renew it or take the money out.'}` }) }
      if (wantsNominee(r) && !r.nominee) push({ key: `nominee:${r.id}`, level: 'tidy', rec: r, title: `Who is the nominee? ${r.title}`, detail: 'Check with the bank or company, then note it here.' })
    }
    if (r.type === 'helper' && r.pay) { const late = unpaidMonths(ix, r, today); if (late.length) push({ key: `wage:${r.id}:${late[0]}:${late.length}`, level: daysBetween(`${monthAfter(late.at(-1)!)}-01`, today) >= 5 || late.length > 1 ? 'now' : 'soon', rec: r, date: `${monthAfter(late[0])}-01`, title: `Pay due: ${r.title}`, detail: `${late.length > 1 ? `${late.length} months, from ${monthName(late[0])}` : monthName(late[0])}.${late.length === 1 ? ` ${rupees(monthOf(ix, r, late[0]).due!)}${advanceLeft(ix, r.id) ? ' before any advance is taken back' : ''}.` : ''}` }) }
    if (isRepeating(r) && r.next_due) {
      const left = daysBetween(today, r.next_due), missed = unpaid(r, today).filter(d => d < today), act = finish(r, 'next_due')!, sum = r.amount != null && !r.varies ? ` ${rupees(r.amount)}.` : ''
      const key = `due:${r.id}:${r.next_due}`, what = r.type === 'policy' ? 'Premium or renewal' : 'Payment'
      if (r.auto_pay) {
        if (left < 0) push({ key, level: 'soon', rec: r, date: r.next_due, act, title: `Did it go through? ${r.title}`, detail: missed.length > 1 ? `Automatic payments were due ${listed(missed.map(shortDate))}.` : `The automatic payment was due ${inDays(left)}.` })
        else if (left <= leadOf(r)) push({ key, level: 'soon', rec: r, date: r.next_due, act, title: `${r.title}: paid automatically`, detail: `${cap(inDays(left))}.${sum}` })
      } else if (missed.length > 1) push({ key, level: 'now', rec: r, date: r.next_due, act, title: `${missed.length} unpaid: ${r.title}`, detail: `Due ${listed(missed.length > 3 ? [...missed.slice(0, 2).map(shortDate), `${missed.length - 2} more`] : missed.map(shortDate))}.` })
      else if (left <= leadOf(r)) push({ key, level: left <= (r.type === 'policy' ? 3 : 1) ? 'now' : 'soon', rec: r, date: r.next_due, act, critical: true, title: `${what} ${left < 0 ? 'was due' : 'due'}: ${r.title}`, detail: `${cap(inDays(left))}.${sum}` })
    }
    for (const [key, what, notice, urgent] of EXPIRY[r.type] ?? []) {
      if (!r[key] || (key === 'insurance_until' && policyFor(ix, r.id))) continue
      const left = daysBetween(today, r[key]); if (left > notice || (r.type === 'document' && left < -180)) continue
      push({ key: `${key}:${r.id}:${r[key]}`, level: left <= urgent ? 'now' : 'soon', rec: r, date: r[key], act: finish(r, key)!, critical: r.type === 'vehicle', title: `${what ? what + ' ' : ''}${left < 0 ? (what ? 'ended' : 'Expired') : what ? 'ends' : 'Expires soon'}: ${r.title}`, detail: `${cap(inDays(left))}, on ${shortDate(r[key])}.` })
    }
    if (r.service_due) { const left = daysBetween(today, r.service_due); if (left <= 14) push({ key: `service:${r.id}:${r.service_due}`, level: left < 0 ? 'now' : 'soon', rec: r, date: r.service_due, act: finish(r, 'service_due')!, title: `Service ${left < 0 ? 'was due' : 'due'}: ${r.title}`, detail: `${cap(inDays(left))}.` }) }
    if (r.type === 'vehicle') {
      const k = kmLeft(r, today), old = k && (k.age == null ? '' : k.age < 1 ? ' today' : ` ${k.age} ${k.age === 1 ? 'day' : 'days'} ago`)
      if (k && k.left <= 500) push({ key: `km:${r.id}:${r.service_due_km}`, level: k.left <= 0 ? 'now' : 'soon', rec: r, act: finish(r, 'service_due_km')!, title: `Service due by distance: ${r.title}`, detail: k.left <= 0 ? `Due at ${km(r.service_due_km)}. It read ${km(k.reading)}${old}.` : `${km(k.left)} left. It read ${km(k.reading)}${old}.` })
      else if (k?.age != null && k.age > 90) push({ key: `read:${r.id}:${r.odometer_on}`, level: 'tidy', rec: r, title: `New odometer reading for ${r.title}?`, detail: `The last one, ${km(k.reading)}, is ${k.age} days old. The service at ${km(r.service_due_km)} is counted from it.` })
      if (!has(r, 'Registration certificate (RC)')) push({ key: `rc:${r.id}`, level: 'tidy', rec: r, title: `No RC saved: ${r.title}`, detail: 'Add a photo of the registration certificate.' })
    }
    if (r.type === 'thing') {
      const w = warrantyOf(r, today)
      if (w && w.left >= 0 && w.left <= 30) push({ key: `warranty:${r.id}:${w.until}`, level: 'soon', rec: r, date: w.until, title: `${w.extended ? 'Extended warranty' : 'Warranty'} ends: ${r.title}`, detail: `${cap(inDays(w.left))}. If anything is wrong with it, get it looked at before then.` })
      if (!has(r, 'Bill / invoice')) push({ key: `bill:${r.id}`, level: 'tidy', rec: r, title: `No bill saved: ${r.title}`, detail: w && w.left >= 0 ? 'A warranty claim usually needs it.' : 'Add a photo of the bill if you still have it.' })
    }
    if (r.type === 'policy' && !has(r, 'Policy document')) push({ key: `paper:${r.id}`, level: 'tidy', rec: r, title: `No policy paper: ${r.title}`, detail: 'Add the policy document, so it is at hand for a claim.' })
    if (isRepeating(r) && !r.next_due && r.every !== 'One time') push({ key: `when:${r.id}`, level: 'tidy', rec: r, title: `When is it due next? ${r.title}`, detail: 'Without a date it cannot remind you.' })
    if (r.type === 'payment' && r.amount == null && r.covers && r.date && daysBetween(r.date, today) <= 60) push({ key: `amount:${r.id}`, level: 'tidy', rec: r, title: `How much was it? ${fullTitle(ix, r)}`, detail: `Marked paid on ${shortDate(r.date)} without an amount.` })
    if (r.type === 'medicine' && r.runs_out) { const left = daysBetween(today, r.runs_out); if (left <= 5 && left >= -30) push({ key: `med:${r.id}:${r.runs_out}`, level: left <= 1 ? 'now' : 'soon', rec: r, date: r.runs_out, act: finish(r, 'runs_out')!, critical: true, title: `${left < 0 ? 'Ran out' : 'Running out'}: ${r.title}`, detail: [ix.byId.get(r.person)?.title, inDays(left)].filter(Boolean).join(', ').replace(/^./, m => m.toUpperCase()) + '.' }) }
    if ((r.type === 'health' && !r.follow_done || r.type === 'claim' && !CLAIM_CLOSED.includes(r.status)) && r.follow_up) { const left = daysBetween(today, r.follow_up); if (left <= 5) push({ key: `follow:${r.id}:${r.follow_up}`, level: left <= 1 ? 'now' : 'soon', rec: r, date: r.follow_up, act: finish(r, 'follow_up')!, critical: r.type === 'health', title: `Follow up: ${fullTitle(ix, r)}`, detail: [ix.byId.get(r.person)?.title, inDays(left)].filter(Boolean).join(', ').replace(/^./, m => m.toUpperCase()) + '.' }) }
    else if (r.type === 'health' && r.date > today) { const left = daysBetween(today, r.date); if (left <= 2) push({ key: `visit:${r.id}:${r.date}`, level: left <= 1 ? 'now' : 'soon', rec: r, date: r.date, critical: true, title: r.title, detail: [ix.byId.get(r.person)?.title, inDays(left)].filter(Boolean).join(', ').replace(/^./, m => m.toUpperCase()) + '.' }) }
    if (r.type === 'claim' && !CLAIM_CLOSED.includes(r.status) && !r.follow_up && r.filed_on && daysBetween(r.filed_on, today) >= 30) push({ key: `quiet:${r.id}`, level: 'tidy', rec: r, title: `Any news? ${fullTitle(ix, r)}`, detail: `Filed ${daysBetween(r.filed_on, today)} days ago.` })
  }
  const owned = ix.all.filter(r => r.type !== 'document' || r.file).length, last = settings.last_export?.slice(0, 10), first = ix.all.reduce((a, r) => r.created < a ? r.created : a, '9999').slice(0, 10)
  const since = last ?? first; if (owned >= 5 && since < '9999' && daysBetween(since, today) > (last ? 30 : 7)) push({ key: 'backup', level: 'tidy', go: 'settings', title: last ? 'Time for a backup' : 'Make your first backup', detail: last ? `The last one was ${daysBetween(last, today)} days ago. A lost phone or broken disk would take everything since.` : 'Everything is on this one device. Save a copy somewhere else.' })
  const rank = { now: 0, soon: 1, tidy: 2 }
  return out.sort((a, b) => rank[a.level] - rank[b.level] || (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.title.localeCompare(b.title))
}
export const inbox = (ix: Index) => ofType(ix, 'document').filter(d => d.file && !d.kind)

// Search -----------------------------------------------------------------------------------------
export function search(ix: Index, q: string, limit = 30): Rec[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const hits: { r: Rec; s: number }[] = []
  for (const r of ix.all) {
    if (r.type === 'absence') continue
    const title = fullTitle(ix, r).toLowerCase()
    let rest = MODULES[r.type].label.toLowerCase() + ' ' + (r.file?.name ?? '').toLowerCase()
    for (const f of MODULES[r.type].fields) if (f.type !== 'ref' && f.type !== 'refs' && r[f.key] != null && typeof r[f.key] !== 'boolean') rest += ' ' + String(r[f.key]).toLowerCase()
    let s = 0
    if (words.every(w => { if (title.startsWith(w)) s += 4; else if (title.includes(w)) s += 3; else if (rest.includes(w)) s += 1; else return false; return true })) hits.push({ r, s: s - (r.parent ? 0.5 : 0) })
  }
  return hits.sort((a, b) => b.s - a.s || b.r.updated.localeCompare(a.r.updated)).slice(0, limit).map(h => h.r)
}

// Calendar file ----------------------------------------------------------------------------------
export function toIcs(items: CalItem[], stamp: Date): string {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
  // Lines longer than 75 bytes must be folded, without splitting a character.
  const fold = (s: string) => { const enc = new TextEncoder(); let out = '', n = 0; for (const ch of s) { const b = enc.encode(ch).length; if (n + b > 74) { out += '\r\n '; n = 1 } out += ch; n += b } return out }
  const day = (s: string) => s.replace(/-/g, '')
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gharbook//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Home dates']
  for (const c of items) {
    L.push('BEGIN:VEVENT', `UID:${c.rec.id}-${c.label.replace(/\W+/g, '-').toLowerCase()}@gharbook.local`, `DTSTAMP:${stamp.toISOString().replace(/[-:]|\.\d+/g, '')}`)
    if (c.time && !c.end) L.push(`DTSTART:${day(c.date)}T${c.time.replace(':', '')}00`, 'DURATION:PT1H')
    else L.push(`DTSTART;VALUE=DATE:${day(c.date)}`, `DTEND;VALUE=DATE:${day(addDays(c.end ?? c.date, 1))}`)
    L.push(`SUMMARY:${esc(`${c.label}: ${c.title}${c.tentative ? ' (tentative)' : ''}`)}`)
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(c.label)}`, `TRIGGER:-P${c.remind ?? 1}D`, 'END:VALARM', 'END:VEVENT')
  }
  L.push('END:VCALENDAR')
  return L.map(fold).join('\r\n') + '\r\n'
}

