import { ArrowUpRight, BellOff, CalendarPlus, ChevronLeft, ChevronRight, FileUp, HousePlus, ShieldCheck, Siren, Wallet, type LucideIcon } from 'lucide-react'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { addDays, attention, calendar, CAL_STATES, calState, finishOf, inbox, isOver, relative, rootOf, toIcs, warrantyOf, type Alert, type CalItem, type CalState } from '../shared/logic.ts'
import { spendStats } from '../shared/spending.ts'
import type { RecordType } from '../shared/schema.ts'
import { FinishButton } from './act.tsx'
import { addFiles, DropTarget, openForm, SnapButton } from './files.tsx'
import { narrow, still, useFlip } from './motion.ts'
import { openCalendar } from './phone/files.ts'
import { DEVICE, link, PHONE, snooze, toast, useApp, useIx, useToday } from './store.ts'
import { areaOf, Card, Count, Dialog, fmtDate, fmtMonth, fmtMoney, fmtTime, Head, plural, Tile, weekday, type Area } from './ui.tsx'

export function TodayPage() {
  const ix = useIx(), { settings, records } = useApp(), today = useToday(), alerts = attention(ix, settings, today), cal = calendar(ix, today)
  if (!records.some(r => !r.deleted)) return <Welcome />
  // What is already listed above is not repeated beside it.
  const told = new Set(alerts.filter(a => a.level !== 'tidy' && a.date).map(a => `${a.rec?.id}${a.date}`)), soon = cal.filter(c => !c.done && c.date >= today && c.date <= addDays(today, 30) && !told.has(c.rec.id + c.date)), unsorted = inbox(ix).length
  return <><Head title={settings.home?.name || greeting()} sub={`${weekday(today)}, ${fmtDate(today)}`} />
    <Glance today={today} cal={cal} />
    <div className="detail"><div className="main">
      <Card title="Needs attention">{alerts.length ? <Alerts alerts={alerts} today={today} /> : <p className="sub">Nothing needs you right now.</p>}</Card>
    </div><aside>
      <Card title="Next 30 days" action={<a href="#/calendar">Calendar</a>}>{soon.length ? <Agenda items={soon.slice(0, 7)} today={today} /> : <p className="sub">{told.size ? 'Nothing else coming up.' : 'No dates coming up.'}</p>}{soon.length > 7 && <p className="sub">And {soon.length - 7} more.</p>}</Card>
      {PHONE ? <SnapButton label="Photo of a bill or paper" className="snap" /> : <DropTarget className="big" label="Add files" onFiles={f => void addFiles(f)}><FileUp size={20} aria-hidden /><span>Drop any file to save it</span></DropTarget>}
      {unsorted > 0 && <a className="note block" href="#/list/document">{plural(unsorted, 'file')} waiting to be sorted</a>}
      <a className="note block emergency" href="#/emergency"><Siren size={17} aria-hidden />Emergency page</a>
    </aside></div></>
}
const greeting = () => { const h = new Date().getHours(); return h >= 4 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening' }

/** Up to three numbers for the parts of the app that are in use. */
function Glance({ today, cal }: { today: string; cal: CalItem[] }) {
  const ix = useIx(), tiles: ReactNode[] = [], of = (t: RecordType) => (ix.byType.get(t) ?? []).filter(r => !isOver(r))
  const tile = (area: Area, to: string, I: LucideIcon, label: string, big: ReactNode) => tiles.push(<a key={label} className="stat" data-area={area} href={link(to)}><span className="stat-top"><span className="tile" aria-hidden><I /></span></span><b>{big}</b><small>{label}</small></a>)
  const dues = cal.filter(c => !c.done && ['Bill due', 'Premium or renewal due'].includes(c.label) && c.date <= addDays(today, 30)), known = dues.filter(c => c.rec.amount && !c.rec.varies), sum = known.reduce((n, c) => n + c.rec.amount, 0)
  if (dues.length) tile('money', 'list/bill', Wallet, sum ? `Due by ${fmtDate(addDays(today, 30)).replace(/.\d{4}$/, '')}${dues.length > known.length ? `, plus ${dues.length - known.length} that vary` : ''}` : 'Bills due in 30 days', sum ? <Count n={sum} format={fmtMoney} /> : <Count n={dues.length} />)
  const live = of('thing').filter(r => (warrantyOf(r, today)?.left ?? -1) >= 0).length
  if (of('thing').length) tile('home', 'list/thing', ShieldCheck, `Under warranty, of ${plural(of('thing').length, 'thing')}`, <Count n={live} />)
  const month = spendStats(ix, today.slice(0, 7) + '-01', today).total
  if (month) tile('people', 'spending', ArrowUpRight, 'Spent this month', <Count n={month} format={fmtMoney} />)
  return tiles.length > 1 ? <div className="stats">{tiles}</div> : null
}
function Welcome() {
  const start = (t: RecordType, title: string, text: string) => <button type="button" onClick={() => openForm({ type: t, then: r => { location.hash = link(r) } })}><Tile t={t} /><span><strong>{title}</strong><small>{text}</small></span><ChevronRight className="go" size={18} aria-hidden /></button>
  return <><section className="welcome">
      <HousePlus size={34} aria-hidden /><h1>Everything about home, in one place</h1><p>Bills, warranties, insurance, repairs and who fixed it last. It stays on this {DEVICE}: no account, no internet.</p>
      <div className="row wrap">{PHONE ? <SnapButton label="Photograph a bill to start" className="primary" /> : <DropTarget className="btn primary" label="Add files" onFiles={f => void addFiles(f)}><FileUp size={17} aria-hidden /><span>Add bills, warranty cards, policies</span></DropTarget>}</div>
    </section>
    <h2>Or start with one thing</h2>
    <div className="starts">
      {start('bill', 'A bill that repeats', 'Electricity, rent, school fees. Be told before it is due')}{start('thing', 'Something you own', 'Fridge, phone, purifier. Keep its bill and warranty')}{start('vehicle', 'A vehicle', 'Insurance, PUC and service dates')}{start('person', 'A family member', 'Blood group and allergies for the emergency page')}
    </div>
    <p className="sub">Moving from another device, or was a file sent to you? <a href="#/settings">Restore a backup</a> or <a href="#/share">open a family file</a>.</p></>
}
function Alerts({ alerts, today }: { alerts: Alert[]; today: string }) {
  const [all, setAll] = useState(false), ix = useIx(), flip = useFlip<HTMLDivElement>(), main = alerts.filter(a => a.level !== 'tidy'), tidy = alerts.filter(a => a.level === 'tidy')
  const row = (a: Alert) => <li key={a.key} data-flip={a.key} className={a.level}>{a.rec ? <Tile t={a.rec.type} /> : <span className="tile" data-area="app" aria-hidden><ShieldCheck /></span>}<div className="grow"><a href={a.rec ? link(rootOf(ix, a.rec)) : link(a.go!)}><strong>{a.title}</strong></a><small>{a.detail}</small></div>
    {a.act && a.rec && <FinishButton rec={a.rec} f={a.act} />}
    <button type="button" className="icon" title="Hide for 7 days" aria-label={`Hide for 7 days: ${a.title}`} onClick={() => void snooze(a.key, today, 7)}><BellOff size={15} /></button></li>
  return <div className="stack" ref={flip}>{main.length ? <ul className="alerts">{main.map(row)}</ul> : <p className="sub">Nothing urgent.</p>}{tidy.length > 0 && <><button type="button" className="linky" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Hide' : 'Show'} {plural(tidy.length, 'thing')} to tidy up when you have time</button>{all && <ul className="alerts">{tidy.map(row)}</ul>}</>}</div>
}
const Agenda = ({ items, today }: { items: CalItem[]; today: string }) => <ul className="agenda">{items.map(c => { const s = calState(c, today), f = s === 'late' || (s === 'now' && !c.tentative) ? finishOf(c) : null; return <li key={c.key} className={s === 'done' ? 'done' : ''} data-state={s}><time dateTime={c.date}><b>{+c.date.slice(8)}</b>{fmtMonth(c.date)}</time><a href={link(c.root)}><strong>{c.label === 'Birthday' ? c.title : c.label}</strong><small>{c.label === 'Birthday' ? 'Birthday' : c.title}</small></a><span className="when">{f ? <FinishButton rec={c.rec} f={f} /> : <b className="state">{CAL_STATES[s]}</b>}{c.date !== today && <small>{relative(today, c.date)}</small>}</span></li> })}</ul>
const STATES = Object.keys(CAL_STATES) as CalState[]
/** How many of these are in each state, the most pressing first. */
const tally = (cs: CalItem[], today: string) => STATES.map(s => [s, cs.filter(c => calState(c, today) === s).length] as const).filter(([, n]) => n)
/** The number of events on a day, in the colour of their state. With several states its border is split between them. */
function DayCount({ parts, total }: { parts: ReturnType<typeof tally>; total: number }) {
  let at = 0
  const stops = parts.map(([s, n]) => { const from = at; at += n / total * 100; return `var(--s-${s}) ${from}% ${at}%` })
  return <b className={`daycount ${parts.length > 1 ? 'mixed' : ''}`} data-state={parts[0][0]} style={parts.length > 1 ? { background: `linear-gradient(var(--surface), var(--surface)) padding-box, linear-gradient(90deg, ${stops.join(', ')}) border-box` } : undefined} aria-hidden>{total}</b>
}

/** Dates already handed to the calendar on this device, so they are not added twice. A moved date counts as new. */
const SENT = 'gharbook-calendar-sent', sentBefore = (): string[] => { try { return JSON.parse(localStorage.getItem(SENT) ?? '[]') } catch { return [] } }
function SendDates({ items, onClose }: { items: CalItem[]; onClose: () => void }) {
  const [sent] = useState(() => new Set(sentBefore())), [on, setOn] = useState(() => new Set(items.filter(c => !sent.has(c.key)).map(c => c.key))), all = on.size === items.length
  const flip = (k: string) => setOn(s => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n })
  const send = () => {
    const picked = items.filter(c => on.has(c.key)), ics = toIcs(picked, new Date())
    try {
      if (PHONE) openCalendar(ics)
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'gharbook.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
    } catch (e) { toast((e as Error).message, { bad: true }); return }
    try { localStorage.setItem(SENT, JSON.stringify(items.filter(c => sent.has(c.key) || on.has(c.key)).map(c => c.key))) } catch { /* only means nothing is unticked next time */ }
    onClose()
  }
  return <Dialog title="Choose dates to add" onClose={onClose} className="menu"><div className="dialog-body">
      <label className="check all"><input type="checkbox" checked={all} ref={x => { if (x) x.indeterminate = on.size > 0 && !all }} onChange={() => setOn(new Set(all ? [] : items.map(c => c.key)))} /><strong>Select all</strong><small>{on.size} of {items.length}</small></label>
      <ul className="agenda choose">{items.map(c => <li key={c.key} data-area={areaOf(c.root.type)}><label><input type="checkbox" checked={on.has(c.key)} onChange={() => flip(c.key)} /><time dateTime={c.date}><b>{+c.date.slice(8)}</b>{fmtMonth(c.date)}</time><span><strong>{c.label}</strong><small>{c.title}{c.time ? `, ${fmtTime(c.time)}` : ''}{c.tentative ? ' (tentative)' : ''}</small>{sent.has(c.key) && <small className="sent">Sent before</small>}</span></label></li>)}</ul>
    </div>
    <div className="dialog-foot"><button type="button" onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={!on.size} onClick={send}>{on.size ? `${PHONE ? 'Add' : 'Export'} ${plural(on.size, 'date')}` : 'Nothing selected'}</button></div></Dialog>
}
export function CalendarPage() {
  const ix = useIx(), today = useToday(), [ym, setYm] = useState(today.slice(0, 7)), [day, setDay] = useState(''), turn = useRef(1), swipe = useRef<{ x: number; y: number } | null>(null), items = calendar(ix, today), first = ym + '-01', lead = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7, start = addDays(first, -lead)
  const last = addDays(shift(ym, 1) + '-01', -1), weeks = Math.ceil((lead + +last.slice(8)) / 7), month = items.filter(c => c.date <= last && (c.end ?? c.date) >= first), on = (d: string) => items.filter(c => c.date === d || (c.end && c.date <= d && c.end >= d))
  const show = (to: string) => { turn.current = to < ym ? -1 : 1; setDay(''); setYm(to) }, listed = day ? on(day) : month, list = useRef<HTMLDivElement>(null)
  const choose = (d: string) => { setDay(d === day ? '' : d); if (d !== day && narrow()) requestAnimationFrame(() => list.current?.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' })) }
  const ahead = items.filter(c => c.date >= today && !c.done && !c.tentative), [sending, setSending] = useState(false)
  return <><Head title="Calendar"><button type="button" onClick={() => ahead.length ? setSending(true) : toast('No upcoming dates yet. Add a bill or an expiry date first.')}><CalendarPlus size={16} aria-hidden />{PHONE ? 'Add to calendar app' : 'Export to phone calendar'}</button>{sending && <SendDates items={ahead} onClose={() => setSending(false)} />}</Head>
    <Card title={new Date(first + 'T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })} action={<div className="row"><button type="button" className="icon" aria-label="Previous month" onClick={() => show(shift(ym, -1))}><ChevronLeft size={18} /></button><button type="button" onClick={() => show(today.slice(0, 7))}>Today</button><button type="button" className="icon" aria-label="Next month" onClick={() => show(shift(ym, 1))}><ChevronRight size={18} /></button></div>}>
      <div className="cal" onTouchStart={e => { const t = e.touches[0]; swipe.current = { x: t.clientX, y: t.clientY } }} onTouchEnd={e => { const s = swipe.current, t = e.changedTouches[0]; swipe.current = null; if (!s) return; const dx = t.clientX - s.x; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(t.clientY - s.y)) show(shift(ym, dx < 0 ? 1 : -1)) }}><div className="dow" aria-hidden>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d}>{d}</span>)}</div><div className="days" key={ym} style={{ '--turn': turn.current } as CSSProperties}>{Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i)).map(d => { const cs = on(d), parts = tally(cs, today), said = parts.map(([s, n]) => `${n} ${CAL_STATES[s].toLowerCase()}`).join(', '); return <div key={d} className={`${d.slice(0, 7) !== ym ? 'out' : ''} ${d === today ? 'today' : ''} ${d === day ? 'picked' : ''}`}>{cs.length > 0 && <button type="button" className="dayhit" aria-pressed={d === day} aria-label={`${fmtDate(d)}: ${plural(cs.length, 'event')}, ${said}`} title={said} onClick={() => choose(d)} />}<span className="dayhead"><time dateTime={d}>{+d.slice(8)}</time>{cs.length > 0 && <DayCount parts={parts} total={cs.length} />}</span>{cs.slice(0, 3).map(c => <a key={c.key} href={link(c.root)} data-state={calState(c, today)} title={`${c.label}: ${c.title} (${CAL_STATES[calState(c, today)].toLowerCase()})`}>{c.label === 'Bill due' ? c.title : `${c.label}, ${c.title}`}</a>)}{cs.length > 3 && <small>{cs.length - 3} more below</small>}</div> })}</div></div>
      <ul className="calkey" aria-label="What the colours mean, with the number this month">{STATES.map(s => <li key={s} data-state={s}><i aria-hidden />{CAL_STATES[s]}<b>{month.filter(c => calState(c, today) === s).length}</b></li>)}</ul></Card>
    <div ref={list} className="daylist"><Card title={day ? fmtDate(day) : 'This month'} action={day && <button type="button" onClick={() => setDay('')}>Show whole month</button>}>{listed.length ? <Agenda key={day} items={listed} today={today} /> : <p className="sub">No dates this month.</p>}</Card></div>
    <p className="sub">{PHONE ? <>To be told on the morning something is due, turn on <a href="#/settings">reminders</a>.</> : 'This computer cannot remind you while Gharbook is closed. The phone app can, or export the calendar and open the file on your phone.'}</p></>
}
const shift = (ym: string, n: number) => { const m = +ym.slice(0, 4) * 12 + +ym.slice(5) - 1 + n; return `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}` }

