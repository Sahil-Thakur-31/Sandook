// Household help: days off, advances and what is left to pay for a month. Nothing is cut or taken back unless it was asked for.
import { kidsOf, rupees, type Change, type Index } from './logic.ts'
import { isDate, type Rec } from './schema.ts'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const monthName = (m: string) => `${MONTHS[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`
export const monthAfter = (m: string, n = 1) => { const x = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return `${Math.floor(x / 12)}-${String(x % 12 + 1).padStart(2, '0')}` }
const total = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) * 100) / 100

export const absences = (ix: Index, id: string) => kidsOf(ix, id, 'absence').filter(a => isDate(a.date)).sort((a, b) => b.date.localeCompare(a.date))
export const wages = (ix: Index, id: string) => kidsOf(ix, id, 'wage').sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')) || b.created.localeCompare(a.created))
/** Days off in a month. The same day noted twice, as on two phones, counts once. */
export function daysOff(ix: Index, id: string, month: string): number {
  const days = new Map<string, number>()
  for (const a of absences(ix, id)) if (a.date.startsWith(month)) days.set(a.date, Math.max(days.get(a.date) ?? 0, a.half ? .5 : 1))
  return total([...days.values()])
}
/** Advance given and not yet taken back. */
export const advanceLeft = (ix: Index, id: string) => Math.max(0, total(wages(ix, id).map(w => (w.kind === 'Advance' ? w.amount ?? 0 : 0) - (w.taken_back ?? 0))))

export type Month = { month: string; pay: number | null; off: number; extra: number; cut: number; due: number | null; paid: boolean }
/** What a month comes to, before any advance is taken back. */
export function monthOf(ix: Index, r: Rec, month: string): Month {
  const off = daysOff(ix, r.id, month), extra = Math.max(0, off - (r.days_ok ?? 0)), pay = r.pay ?? null, cut = pay == null ? 0 : Math.min(pay, total([extra * (r.cut ?? 0)]))
  return { month, pay, off, extra, cut, due: pay == null ? null : total([pay, -cut]), paid: wages(ix, r.id).some(w => w.kind === 'Salary' && w.month === month) }
}
/** Finished months with no salary noted, oldest first. Months before the helper was added here are not asked about. */
export function unpaidMonths(ix: Index, r: Rec, today: string): string[] {
  const added = r.created.slice(0, 7), from = r.started && r.started.slice(0, 7) > added ? r.started.slice(0, 7) : added, out: string[] = [], now = today.slice(0, 7)
  for (let m = from; m < now && out.length < 24; m = monthAfter(m)) if (!monthOf(ix, r, m).paid) out.push(m)
  return out
}
/** The month to settle next: the oldest unpaid one, or this one, or the next if this one is paid already. */
export function nextToPay(ix: Index, r: Rec, today: string): string {
  let m = unpaidMonths(ix, r, today)[0] ?? today.slice(0, 7)
  while (monthOf(ix, r, m).paid) m = monthAfter(m)
  return m
}

const made = (parent: Rec, type: 'absence' | 'wage', data: Record<string, unknown>, say: string): Change => { const id = globalThis.crypto.randomUUID(); return { say, ops: [{ op: 'create', type, id, parent: parent.id, data }], undo: [{ op: 'delete', id }, { op: 'purge', id }] } }
/** Notes a day off, or null when that day is noted already. */
export function dayOff(ix: Index, r: Rec, date: string, half = false): Change | null {
  return absences(ix, r.id).some(a => a.date === date) ? null : made(r, 'absence', { title: half ? 'Half day off' : 'Day off', date, half: half || null }, `${r.title}: ${half ? 'half day' : 'day'} off noted`)
}
export type WageInput = { kind: 'Salary' | 'Advance' | 'Bonus'; amount: number; date: string; month?: string | null; taken_back?: number | null; how?: string | null; notes?: string | null }
export function payHelper(r: Rec, o: WageInput): Change {
  const salary = o.kind === 'Salary', month = salary ? o.month || o.date.slice(0, 7) : null
  return made(r, 'wage', { title: salary ? monthName(month!) : o.kind, kind: o.kind, amount: o.amount, date: o.date, month, taken_back: salary && o.taken_back ? o.taken_back : null, how: o.how || null, notes: o.notes || null }, `${o.kind} noted for ${r.title}: ${rupees(o.amount)}`)
}
