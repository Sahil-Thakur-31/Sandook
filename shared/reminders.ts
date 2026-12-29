// What the phone should say each morning, worked out here because Android cannot run the rules in logic.ts while the app is closed.
// The list covers the coming weeks and is made again after every change.
import { addDays, attention, daysBetween, type Alert, type Index, type Settings } from './logic.ts'
import { MODULES } from './schema.ts'

export type Morning = { day: string; title: string; lines: string[]; n: number }
export type Reminders = { v: 1; on: boolean; at: string; evening: boolean; mornings: Morning[]; evenings: Morning[]; until: string }
export const HORIZON = 90

/** Worth saying on this day: it has just come up, has just become urgent, is due today, or is late and has not been mentioned for a while. */
function worth(a: Alert, before: Map<string, Alert>, day: string) {
  if (a.level === 'tidy') return false
  const was = before.get(a.key), left = a.date ? daysBetween(day, a.date) : null
  return !was || was.level !== a.level || left === 0 || left === 1 || (left !== null && left < 0 && (left === -1 || left === -3 || left % 7 === 0))
}
const secret = (a: Alert, open: boolean) => !!a.rec && !open && !!(MODULES[a.rec.type].private || a.rec.only_me), PRIVATE = 'A private reminder'
/** Health records and medicines are not named on the lock screen or in the list unless details are allowed. */
const said = (a: Alert, open: boolean) => secret(a, open) ? PRIVATE : `${a.title}. ${a.detail}`.replace(/\.$/, '')
const say = (day: string, list: Alert[], open: boolean, when: string): Morning => ({ day, n: list.length, title: list.length === 1 ? secret(list[0], open) ? PRIVATE : list[0].title : `${list.length} things ${when}`, lines: list.map(a => said(a, open)) })

export function reminders(ix: Index, settings: Settings, today: string, days = HORIZON): Reminders {
  const open = !!settings.widgets?.details, mornings: Morning[] = [], evenings: Morning[] = [], r = settings.remind ?? {}
  if (r.on) {
    let before = new Map(attention(ix, settings, addDays(today, -1)).map(a => [a.key, a]))
    for (let i = 0; i <= days; i++) {
      const day = addDays(today, i), all = attention(ix, settings, day), now = all.filter(a => worth(a, before, day))
      if (now.length) mornings.push(say(day, now, open, 'to look at'))
      const eve = all.filter(a => a.critical && a.date === addDays(day, 1)); if (r.evening && eve.length) evenings.push(say(day, eve, open, 'due tomorrow'))
      before = new Map(all.map(a => [a.key, a]))
    }
    mornings.push({ day: addDays(today, days + 1), n: 0, title: 'Open Gharbook to keep reminders coming', lines: [`It has not been opened for ${days} days, so it does not know what comes next.`] })
  }
  return { v: 1, on: !!r.on, at: r.at ?? '08:00', evening: !!r.evening, mornings, evenings, until: addDays(today, days) }
}
