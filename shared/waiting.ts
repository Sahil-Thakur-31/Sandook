// The messages a phone keeps waiting, for phones that say them without asking the app again.
import { iso, type Index, type Settings } from './logic.ts'
import { reminders, type Morning } from './reminders.ts'

/** With a single reminder the title already holds the first part of the line. */
export function bodyOf(m: Morning) {
  const lines = m.lines.map((x, i) => m.n === 1 && i === 0 && x.startsWith(m.title) ? x.slice(m.title.length).replace(/^\. /, '') : x).filter(Boolean)
  return lines.slice(0, 12).join('\n') + (lines.length > 12 ? `\nand ${lines.length - 12} more` : '')
}
/** Everything still to be said, soonest first, cut to what the phone accepts. The last one asks to open the app, so silence never goes unnoticed. */
export function waiting(ix: Index, settings: Settings, now: Date, most: number) {
  const r = reminders(ix, settings, iso(now)), at = (d: string, t: string) => new Date(`${d}T${t}:00`)
  if (!r.on) return []
  const all = [...r.mornings.map(m => ({ when: at(m.day, r.at), m, id: 'm-' + m.day })), ...r.evenings.map(m => ({ when: at(m.day, '19:00'), m, id: 'e-' + m.day }))].filter(x => x.when > now).sort((a, b) => +a.when - +b.when)
  if (all.length <= most) return all
  const last = all[most - 1]
  return [...all.slice(0, most - 1), { ...last, m: { ...last.m, n: 0, title: 'Open the app to keep reminders coming', lines: ['It has more to remind you of than this phone can hold at once.'] } }]
}
