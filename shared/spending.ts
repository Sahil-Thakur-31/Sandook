// The numbers behind the Spending page. Only money that was actually noted down is counted.
import { addDays, financialYear, fullTitle, kidsOf, ofType, rootOf, type Index } from './logic.ts'
import type { Rec } from './schema.ts'

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
const tally = <T,>(items: T[], key: (t: T) => string | null | undefined, n: (t: T) => number) => { const m = new Map<string, number>(); for (const t of items) { const k = key(t); if (k) m.set(k, (m.get(k) ?? 0) + n(t)) } return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value) }
const weekday = (d: string) => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7
const month = (ym: string, n: number) => { const m = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n; return `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}` }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const day = (d: string) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`

/** Round guide values from 0 to just past the largest one: 435 gives 0, 100 … 500 and 4700 gives 0, 1000 … 5000. */
export function ticks(max: number, unit: 'number' | 'count' = 'number'): number[] {
  const p = 10 ** Math.floor(Math.log10(Math.max(max, 1e-9)))
  const fit = max <= 0 ? 1 : [.1, .2, .5, 1, 2, 5].map(k => k * p).find(s => max / s <= 5.0001) ?? max, step = unit === 'count' ? Math.max(1, Math.ceil(fit)) : fit
  return Array.from({ length: Math.max(1, Math.ceil(max / step - 1e-9)) + 1 }, (_, i) => +(i * step).toPrecision(12))
}

export type Period = '90' | '365' | 'fy' | 'all'
export const fromOf = (p: Period, today: string) => p === 'all' ? '' : p === 'fy' ? `${financialYear(today).slice(0, 4)}-04-01` : p === '365' ? month(today.slice(0, 7), -11) + '-01' : addDays(addDays(today, -weekday(today)), -84)
export type Bucket = { label: string; long: string; from: string; to: string }
/** Weeks, months or years, whichever suits the period. The first one starts where the period starts, so the bars add up to the total. */
export function buckets(p: Period, today: string, first = today): Bucket[] {
  if (p === '90') { const mon = addDays(today, -weekday(today)); return Array.from({ length: 13 }, (_, i) => { const a = addDays(mon, (i - 12) * 7), b = addDays(a, 6); return { label: day(a), long: `${day(a)} to ${day(b)}`, from: a, to: b } }) }
  const start = p === 'all' ? first.slice(0, 7) : fromOf(p, today).slice(0, 7), months = (+today.slice(0, 4) - +start.slice(0, 4)) * 12 + +today.slice(5, 7) - +start.slice(5, 7) + 1, n = p === 'all' ? Math.max(6, months) : p === 'fy' ? 12 : months
  if (n > 24) return Array.from({ length: +today.slice(0, 4) - +first.slice(0, 4) + 1 }, (_, i) => { const y = `${+first.slice(0, 4) + i}`; return { label: y, long: y, from: `${y}-01-01`, to: `${y}-12-31` } })
  const base = p === 'fy' ? start : month(today.slice(0, 7), 1 - n)
  return Array.from({ length: n }, (_, i) => { const m = month(base, i), name = MONTHS[+m.slice(5) - 1]; return { label: name, long: `${name} ${m.slice(0, 4)}`, from: `${m}-01`, to: `${m}-31` } })
}
export const fill = (bs: Bucket[], items: { date: string; n: number }[]) => bs.map(b => ({ label: b.label, long: b.long, value: sum(items.filter(x => x.date >= b.from && x.date <= b.to).map(x => x.n)) }))

export type Spend = { id: string; date: string; n: number; kind: string; of: Rec; rec: Rec }
/** Every amount spent: payments, services and repairs, things and vehicles bought, and health costs. Those without a date or an amount are left out. */
export function spends(ix: Index, today = '9999-12-31'): Spend[] {
  const out: Spend[] = [], add = (rec: Rec, date: unknown, n: unknown, kind: string) => { if (typeof date === 'string' && date <= today && typeof n === 'number' && n > 0) out.push({ id: rec.id, date, n, kind, of: rootOf(ix, rec), rec }) }
  for (const r of ix.all) {
    if (r.type === 'payment') { const p = ix.byId.get(r.parent!); add(r, r.date, r.amount, p?.type === 'policy' ? 'Insurance' : p?.kind ?? 'Other bills') }
    if (r.type === 'service') add(r, r.date, r.cost, 'Service and repair')
    if (r.type === 'thing' || r.type === 'vehicle') add(r, r.bought_on, r.price, r.type === 'thing' ? 'Things bought' : 'Vehicles bought')
    if (r.type === 'wage') add(r, r.date, r.amount, 'Household help')
    if (r.type === 'health') add(r, r.date, r.cost, 'Health')
  }
  return out.sort((a, b) => b.date.localeCompare(a.date))
}
export function spendStats(ix: Index, from: string, today: string) {
  const all = spends(ix, today), now = all.filter(x => x.date >= from), fy = financialYear(today)
  const claims = ofType(ix, 'claim').filter(c => c.received > 0), blank = ofType(ix, 'payment').filter(p => p.amount == null && p.date >= from).length
  return {
    items: now, first: all.at(-1)?.date ?? today, total: sum(now.map(x => x.n)), count: now.length, fy, year: sum(all.filter(x => financialYear(x.date) === fy).map(x => x.n)),
    kinds: tally(now, x => x.kind, x => x.n), of: tally(now, x => fullTitle(ix, x.of), x => x.n), claimed: sum(claims.filter(c => (c.received_on ?? c.filed_on ?? '') >= from).map(c => c.received)), blank,
    // What each thing has cost to keep, whenever it was: its own price is not counted.
    upkeep: [...ofType(ix, 'thing'), ...ofType(ix, 'vehicle')].map(r => ({ label: r.title as string, value: sum(kidsOf(ix, r.id, 'service').map(s => s.cost ?? 0)) })).filter(x => x.value > 0).sort((a, b) => b.value - a.value),
  }
}
