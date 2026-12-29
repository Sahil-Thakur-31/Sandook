// Repeating dates. Plain date arithmetic, kept apart from everything else so it can be tested to the day.
// Dates are "YYYY-MM-DD" text and never touch a clock or a time zone.
import { REPEATS } from './schema.ts'

export type Every = typeof REPEATS[number]
const STEP: Record<Every, { days: number } | { months: number } | null> = {
  'Every week': { days: 7 }, 'Every 2 weeks': { days: 14 }, 'Every month': { months: 1 }, 'Every 2 months': { months: 2 }, 'Every 3 months': { months: 3 }, 'Every 6 months': { months: 6 },
  'Every year': { months: 12 }, 'Every 2 years': { months: 24 }, 'Every 3 years': { months: 36 }, 'Every 5 years': { months: 60 }, 'One time': null,
}
const utc = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
const plus = (s: string, n: number) => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10)
const dayOf = (s: string) => +s.slice(8, 10)
export const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()
/** The same day n months on, or the last day of that month when it is shorter. `day` is the day to aim for, which may be later than the one in `s`. */
export function addMonths(s: string, n: number, day = dayOf(s)): string {
  const m = +s.slice(0, 4) * 12 + +s.slice(5, 7) - 1 + n, y = Math.floor(m / 12), mo = m % 12 + 1
  return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(Math.min(day, lastDay(y, mo))).padStart(2, '0')}`
}
/** The day of the month a schedule aims for. The first due date decides it, unless the current date has since been moved off that schedule by hand. */
function aim(due: string, first?: string | null) {
  if (!first) return dayOf(due)
  const want = dayOf(first), short = lastDay(+due.slice(0, 4), +due.slice(5, 7))
  return dayOf(due) === Math.min(want, short) ? want : dayOf(due)
}
/** The due date after this one. Null when it does not come round again. */
export function next(due: string, every: string | null | undefined, first?: string | null): string | null {
  const step = every ? STEP[every as Every] : null
  return !step ? null : 'days' in step ? plus(due, step.days) : addMonths(due, step.months, aim(due, first))
}
/** Every due date from `due` up to and including `until`: the periods still unpaid. */
export function periods(due: string, every: string | null | undefined, until: string, first?: string | null, limit = 600): string[] {
  const out: string[] = []
  for (let d: string | null = due; d && d <= until && out.length < limit; d = next(d, every, first)) out.push(d)
  return out
}
/** What a period is called on its payment. */
export function periodName(due: string, every?: string | null): string {
  const step = every ? STEP[every as Every] : null, M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+due.slice(5, 7) - 1], y = due.slice(0, 4)
  if (step && 'days' in step) return `${dayOf(due)} ${M.slice(0, 3)} ${y}`
  return step && step.months >= 12 ? y : `${M} ${y}`
}
