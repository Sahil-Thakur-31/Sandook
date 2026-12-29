// What the phone's home screen widget shows, worked out here because Android cannot run the rules in logic.ts while the app is closed.
// Everything carries its date, so the Android side can move to the next day by itself at midnight.
import { calendar, calState, doFinish, finishOf, type CalItem, type Change, type Index, type Settings } from './logic.ts'
import { MODULES, type Rec } from './schema.ts'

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
