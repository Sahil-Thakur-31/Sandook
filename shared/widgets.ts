// What the phone's home screen widget shows, worked out here because Android cannot run the rules in logic.ts while the app is closed.
// Everything carries its date, so the Android side can move to the next day by itself at midnight.
import { addDays, calendar, calState, doFinish, finishOf, isOver, isRepeating, ofType, type CalItem, type Change, type Index, type Settings } from './logic.ts'
import { MODULES, type Rec } from './schema.ts'
import { spends } from './spending.ts'

const hide = (r: Rec, s: Settings) => !s.widgets?.details && (MODULES[r.type].private || r.only_me)
export function snapshot(ix: Index, settings: Settings, today: string) {
  const cal = calendar(ix, today).filter(c => !c.done && !c.tentative), seen = new Set<string>()
  return {
    v: 1,
    due: cal.map(c => {
      // Only the oldest unpaid period of a bill can be ticked, because a payment always settles that one first.
      const f = finishOf(c), first = !seen.has(c.rec.id + c.label); seen.add(c.rec.id + c.label)
      return { key: c.key, on: c.date, label: hide(c.rec, settings) ? 'Private' : c.label, title: hide(c.rec, settings) ? 'Reminder' : c.title, id: c.rec.id, act: f && first ? { label: f.label, ask: f.ask, key: f.key } : null, passes: calState({ ...c, date: '1000-01-01' }, today) === 'done' }
    }).filter(d => !(d.passes && d.on < today)).slice(0, 120),
  }
}
export type Snapshot = ReturnType<typeof snapshot>
/** What was tapped on a widget while the app was closed. Applied in order the next time it opens. */
export type Tap = { key: string; day: string }
/** The change a tap stands for, or null when the record has changed since and the tap no longer fits. */
export function tapped(ix: Index, t: Tap): Change | null {
  const c: CalItem | undefined = calendar(ix, t.day).find(c => c.key === t.key && !c.tentative), f = c && finishOf(c)
  return c && f && !f.ask ? doFinish(c.rec, f, t.day) : null
}

/** What the widgets of the phone app show. Amounts in `bills` have no names, so private bills count in the total without being named. */
export function widgetData(ix: Index, settings: Settings, today: string) {
  const cal = calendar(ix, today).filter(c => !c.done && !c.tentative), isBill = (c: CalItem) => isRepeating(c.rec) && ['Bill due', 'Premium or renewal due'].includes(c.label)
  // An amount that is not known is left out: Android refuses a widget with an empty value in its data.
  const cost = (c: CalItem): { amount?: number } => c.rec.varies || c.rec.amount == null ? {} : { amount: c.rec.amount }
  const acts = new Map(cal.map(c => [c.key, finishOf(c)])), month = today.slice(0, 7), number = (s: unknown) => String(s ?? '').replace(/[^\d+*#,;]/g, '')
  const people = [...ofType(ix, 'contact').filter(r => r.emergency), ...ofType(ix, 'person'), ...ofType(ix, 'contact').filter(r => !r.emergency && r.again !== 'No'), ...ofType(ix, 'helper')].filter(r => number(r.phone) && !hide(r, settings) && !isOver(r))
  return {
    due: snapshot(ix, settings, today).due.slice(0, 40).map(d => {
      const c = cal.find(c => c.key === d.key)!, f = acts.get(d.key)
      // Only what opens a short form gets a tick: a widget never changes a record by itself.
      return { on: d.on, label: d.label, title: d.title, id: d.id, ...(isBill(c) && !hide(c.rec, settings) ? cost(c) : {}), done: d.act && f && f.how !== 'done' ? f.key : '' }
    }),
    bills: cal.filter(c => isBill(c) && c.date <= addDays(today, 90)).map(c => ({ on: c.date, ...cost(c) })),
    month, spent: spends(ix, today).filter(x => x.date.startsWith(month)).reduce((n, x) => n + x.n, 0),
    call: people.slice(0, 12).map(r => ({ name: r.title as string, what: String(r.type === 'person' ? r.relation ?? 'Family' : r.type === 'helper' ? r.work ?? 'Helper' : r.kind ?? r.company ?? 'Contact'), phone: number(r.phone) })),
  }
}
export type WidgetData = ReturnType<typeof widgetData>
