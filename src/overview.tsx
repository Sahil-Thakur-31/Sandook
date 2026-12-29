import { BellOff, Briefcase, CalendarPlus, Check, ChevronLeft, ChevronRight, FileUp, ListChecks, Target, Timer, UserRound, type LucideIcon } from 'lucide-react'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { attention, calendar, CAL_STATES, calState, daysBetween, dueTopics, addDays, fullTitle, inbox, percent, relative, rootOf, timeline, toIcs, type Alert, type CalItem, type CalState } from '../shared/logic.ts'
import { TicketDocs } from './detail.tsx'
import { addFiles, DropTarget, openForm } from './files.tsx'
import { narrow, still, useFlip } from './motion.ts'
import { openCalendar } from './phone/files.ts'
import { attempt, link, save, snooze, toast, DEVICE, PHONE, useApp, useIx, useToday } from './store.ts'
import { Revise } from './syllabus.tsx'
import { Card, Copyable, Count, Dialog, Empty, fmtDate, fmtMonth, fmtDay, fmtMinutes, fmtTime, Head, areaOf, plural, Ring, Status, Tile, weekday, type Area } from './ui.tsx'
import type { Rec } from '../shared/schema.ts'

export function TodayPage() {
  const ix = useIx(), { settings, records } = useApp(), today = useToday(), alerts = attention(ix, settings, today), cal = calendar(ix)
  const stage = (ix.byType.get('stage') ?? []).filter(s => s.date >= today && !['Cancelled', 'Absent', 'Appeared', 'Cleared', 'Not cleared'].includes(s.status) && !['Withdrawn', 'Cancelled'].includes(ix.byId.get(s.parent!)?.status)).sort((a, b) => a.date.localeCompare(b.date))[0]
  const soon = cal.filter(c => !c.done && (c.end ?? c.date) >= today && c.date <= addDays(today, 30)), unsorted = inbox(ix).length
  const first = settings.profile?.name?.split(' ')[0]
  if (!records.length) return <Welcome />
  const days = settings.last_export ? daysBetween(settings.last_export, today) : null
  return <><Head title={first ? `${greeting()}, ${first}` : greeting()} sub={`${weekday(today)}, ${fmtDate(today)}`} />
    <div className="detail"><div className="main">
      {stage && <NextExam s={stage} today={today} />}
      <Glance today={today} exam={stage?.parent} />
      <Card title="Needs attention">{alerts.length ? <Alerts alerts={alerts} today={today} /> : <p className="sub">Nothing needs you right now.</p>}</Card>
      {dueTopics(ix, today).length > 0 && <Revise />}
    </div><aside>
      <Card title="Next 30 days" action={<a href="#/calendar">Calendar</a>}>{soon.length ? <Agenda items={soon.slice(0, 9)} today={today} /> : <p className="sub">No dates coming up.</p>}{soon.length > 9 && <p className="sub">And {soon.length - 9} more.</p>}</Card>
      <DropTarget className="big" label="Add files" onFiles={f => void addFiles(f)}><FileUp size={20} aria-hidden /><span>{PHONE ? 'Save a file' : 'Drop any file to save it'}</span></DropTarget>
      {unsorted > 0 && <a className="note block" href="#/list/document">{plural(unsorted, 'file')} waiting to be sorted</a>}
      {records.length > 20 && (days === null || days > 30) && <p className="note">{days === null ? `You have not saved a backup outside this ${DEVICE} yet.` : `Your last full backup was ${days} days ago.`} <a href="#/settings">Back up now</a></p>}
    </aside></div></>
}
const greeting = () => { const h = new Date().getHours(); return h >= 4 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening' }

/** The next exam as a hall ticket. The ring closes over the last thirty days. */
function NextExam({ s, today }: { s: Rec; today: string }) {
  const ix = useIx(), e = ix.byId.get(s.parent!)!, days = daysBetween(today, s.date), facts: [string, ReactNode][] = [
    ['Roll number', s.roll_no && <Copyable text={s.roll_no} />], ['Application number', e.application_no && <Copyable text={e.application_no} />], ['Report by', fmtTime(s.reporting_time)], ['Gate closes', fmtTime(s.gate_close)], ['Starts', fmtTime(s.start_time)], ['Shift', s.shift], ['Centre', [s.centre, s.city].filter(Boolean).join(', ')]]
  const known = facts.filter(([, v]) => v)
  return <section className="hero" aria-label="Next exam">
    <div className="hero-top"><div className="hero-name"><p>{weekday(s.date)}, {fmtDate(s.date)}</p><h2><a href={link(e)}>{fullTitle(ix, s)}</a></h2><Status s={e.status} /></div>
      <Ring part={1 - Math.min(30, days) / 30}>{days ? <><b><Count n={days} /></b><small>{days === 1 ? 'day to go' : 'days to go'}</small></> : <b className="now">Today</b>}</Ring></div>
    <div className="hero-body">{known.length > 0 && <dl>{known.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}<TicketDocs s={s} /></div>
  </section>
}
/** Up to four numbers for the parts of the app that are in use. */
function Glance({ today, exam }: { today: string; exam?: string | null }) {
  const ix = useIx(), of = (t: 'session' | 'topic' | 'application' | 'mock') => ix.byType.get(t) ?? [], tiles: ReactNode[] = []
  const tile = (area: Area, to: string, I: LucideIcon, label: string, big: ReactNode, extra?: ReactNode) => tiles.push(<a key={label} className="stat" data-area={area} href={link(to)}><span className="stat-top"><span className="tile" aria-hidden><I /></span>{extra}</span><b>{big}</b><small>{label}</small></a>)
  if (of('session').length) {
    const week = Array.from({ length: 7 }, (_, i) => { const d = addDays(today, i - 6); return of('session').filter(s => s.date === d).reduce((n, s) => n + (s.minutes ?? 0), 0) }), sum = week.reduce((a, b) => a + b, 0), top = Math.max(1, ...week)
    tile('learning', 'list/session', Timer, 'Studied in 7 days', <Count n={sum} format={n => fmtMinutes(Math.round(n))} />, <span className="spark" aria-hidden>{week.map((m, i) => <i key={i} style={{ height: `${Math.max(10, (m / top) * 100)}%`, '--n': i } as CSSProperties} />)}</span>)
  }
  const topics = of('topic').filter(t => t.status !== 'Skipped' && (!exam || t.exam === exam)), learnt = topics.filter(t => t.status === 'Learnt').length
  if (topics.length) tile('exams', 'list/topic', ListChecks, exam ? 'Syllabus for this exam' : 'Syllabus learnt', <Count n={Math.round((learnt / topics.length) * 100)} format={n => `${n}%`} />, <Ring part={learnt / topics.length} className="mini" />)
  const live = of('application').filter(a => ['Applied', 'Screening', 'Assessment', 'Interviewing', 'Interview', 'Offer'].includes(a.status)).length
  if (of('application').length) tile('career', 'list/application', Briefcase, live === 1 ? 'Application in play' : 'Applications in play', <Count n={live} />)
  const mock = of('mock').filter(m => m.date && percent(m.marks, m.max_marks) != null && (!exam || m.exam === exam)).sort((a, b) => a.date.localeCompare(b.date)), last = mock.at(-1), prev = mock.at(-2)
  if (last) { const p = Math.round(percent(last.marks, last.max_marks)! * 10) / 10, up = prev ? Math.round((p - percent(prev.marks, prev.max_marks)!) * 10) / 10 : 0; tile('exams', 'list/mock', Target, 'Latest mock test', <Count n={p} format={n => `${n}%`} />, up ? <span className={`delta ${up > 0 ? 'up' : ''}`}>{up > 0 ? '+' : ''}{up}</span> : undefined) }
  return tiles.length > 1 ? <div className="stats">{tiles}</div> : null
}
function Welcome() {
  const start = (t: 'exam' | 'programme' | 'application', title: string, text: string) => <button type="button" onClick={() => openForm({ type: t, then: r => { location.hash = link(r) } })}><Tile t={t} /><span><strong>{title}</strong><small>{text}</small></span><ChevronRight className="go" size={18} aria-hidden /></button>
  return <><section className="hero welcome">
      <div className="hero-top"><div className="hero-name"><p>{greeting()}</p><h1>Set up your record</h1><p>Exams, marks, certificates and jobs in one place. Everything stays on this {DEVICE}.</p></div></div>
      <div className="hero-body"><p>Start with the papers you already have. You can sort them later.</p><div className="slots"><DropTarget className="slot full" label="Add files" onFiles={f => void addFiles(f)}><FileUp size={18} aria-hidden /><span>Add admit cards, marksheets, certificates</span></DropTarget></div></div>
    </section>
    <h2>Or start with one thing</h2>
    <div className="starts">
      {start('exam', 'Add an exam', 'One you gave, or one coming up')}{start('programme', 'Add your education', 'School, college, semesters and marks')}{start('application', 'Track a job application', 'Interviews, offers and follow-ups')}
      <a href="#/settings" data-area="vault"><span className="tile" aria-hidden><UserRound /></span><span><strong>Fill in your profile</strong><small>For your resume, and to spot name mismatches on documents</small></span><ChevronRight className="go" size={18} aria-hidden /></a>
    </div></>
}
function Alerts({ alerts, today }: { alerts: Alert[]; today: string }) {
  const [all, setAll] = useState(false), ix = useIx(), flip = useFlip<HTMLDivElement>(), main = alerts.filter(a => a.level !== 'tidy'), tidy = alerts.filter(a => a.level === 'tidy')
  const row = (a: Alert) => { return <li key={a.key} data-flip={a.key} className={a.level}><Tile t={a.rec.type} /><div className="grow"><a href={link(rootOf(ix, a.rec))}><strong>{a.title}</strong></a><small>{a.detail}</small></div>
    {a.done && <button type="button" className="icon" title={a.done.status ? `Mark as ${String(a.done.status).toLowerCase()}` : 'Mark done'} aria-label={`${a.done.status ? `Mark as ${a.done.status}` : 'Mark done'}: ${a.title}`} onClick={() => void attempt(save([{ op: 'update', id: a.rec.id, data: a.done! }]))}><Check size={16} /></button>}
    <button type="button" className="icon" title="Hide for 7 days" aria-label={`Hide for 7 days: ${a.title}`} onClick={() => void snooze(a.key, today, 7)}><BellOff size={15} /></button></li> }
  return <div className="stack" ref={flip}>{main.length ? <ul className="alerts">{main.map(row)}</ul> : <p className="sub">Nothing urgent.</p>}{tidy.length > 0 && <><button type="button" className="linky" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Hide' : 'Show'} {plural(tidy.length, 'thing')} to tidy up when you have time</button>{all && <ul className="alerts">{tidy.map(row)}</ul>}</>}</div>
}
const Agenda = ({ items, today }: { items: CalItem[]; today: string }) => <ul className="agenda">{items.map(c => { const s = calState(c, today); return <li key={c.key} className={s === 'done' ? 'done' : ''} data-state={s}><time dateTime={c.date}><b>{+c.date.slice(8)}</b>{fmtMonth(c.date)}</time><a href={link(c.root)}><strong>{c.label}</strong><small>{c.title}{c.time ? `, ${fmtTime(c.time)}` : ''}</small></a><span className="when"><b className="state">{CAL_STATES[s]}</b>{c.end && c.date <= today && s !== 'done' ? <small>{s === 'late' ? 'Ended' : 'Ends'} {relative(today, c.end)}</small> : c.date !== today && <small>{relative(today, c.date)}</small>}</span></li> })}</ul>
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
  const ix = useIx(), today = useToday(), [ym, setYm] = useState(today.slice(0, 7)), [day, setDay] = useState(''), turn = useRef(1), swipe = useRef<{ x: number; y: number } | null>(null), items = calendar(ix), first = ym + '-01', lead = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7, start = addDays(first, -lead)
  const last = addDays(shift(ym, 1) + '-01', -1), weeks = Math.ceil((lead + +last.slice(8)) / 7), month = items.filter(c => c.date <= last && (c.end ?? c.date) >= first), on = (d: string) => items.filter(c => c.date === d || (c.end && c.date <= d && c.end >= d))
  const show = (to: string) => { turn.current = to < ym ? -1 : 1; setDay(''); setYm(to) }, listed = day ? on(day) : month, list = useRef<HTMLDivElement>(null)
  const choose = (d: string) => { setDay(d === day ? '' : d); if (d !== day && narrow()) requestAnimationFrame(() => list.current?.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' })) }
  const ahead = items.filter(c => (c.end ?? c.date) >= today && !c.done), [sending, setSending] = useState(false)
  return <><Head title="Calendar"><button type="button" onClick={() => ahead.length ? setSending(true) : toast('No upcoming dates yet. Add an exam or a deadline first.')}><CalendarPlus size={16} aria-hidden />{PHONE ? 'Add to calendar app' : 'Export to phone calendar'}</button>{sending && <SendDates items={ahead} onClose={() => setSending(false)} />}</Head>
    <Card title={new Date(first + 'T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })} action={<div className="row"><button type="button" className="icon" aria-label="Previous month" onClick={() => show(shift(ym, -1))}><ChevronLeft size={18} /></button><button type="button" onClick={() => show(today.slice(0, 7))}>Today</button><button type="button" className="icon" aria-label="Next month" onClick={() => show(shift(ym, 1))}><ChevronRight size={18} /></button></div>}>
      <div className="cal" onTouchStart={e => { const t = e.touches[0]; swipe.current = { x: t.clientX, y: t.clientY } }} onTouchEnd={e => { const s = swipe.current, t = e.changedTouches[0]; swipe.current = null; if (!s) return; const dx = t.clientX - s.x; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(t.clientY - s.y)) show(shift(ym, dx < 0 ? 1 : -1)) }}><div className="dow" aria-hidden>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d}>{d}</span>)}</div><div className="days" key={ym} style={{ '--turn': turn.current } as CSSProperties}>{Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i)).map(d => { const cs = on(d), parts = tally(cs, today), said = parts.map(([s, n]) => `${n} ${CAL_STATES[s].toLowerCase()}`).join(', '); return <div key={d} className={`${d.slice(0, 7) !== ym ? 'out' : ''} ${d === today ? 'today' : ''} ${d === day ? 'picked' : ''}`}>{cs.length > 0 && <button type="button" className="dayhit" aria-pressed={d === day} aria-label={`${fmtDate(d)}: ${plural(cs.length, 'event')}, ${said}`} title={said} onClick={() => choose(d)} />}<span className="dayhead"><time dateTime={d}>{+d.slice(8)}</time>{cs.length > 0 && <DayCount parts={parts} total={cs.length} />}</span>{cs.slice(0, 3).map(c => <a key={c.key} href={link(c.root)} data-state={calState(c, today)} title={`${c.label}: ${c.title} (${CAL_STATES[calState(c, today)].toLowerCase()})`}>{c.label === 'Exam' ? c.title : `${c.label}, ${c.title}`}</a>)}{cs.length > 3 && <small>{cs.length - 3} more below</small>}</div> })}</div></div>
      <ul className="calkey" aria-label="What the colours mean, with the number this month">{STATES.map(s => <li key={s} data-state={s}><i aria-hidden />{CAL_STATES[s]}<b>{month.filter(c => calState(c, today) === s).length}</b></li>)}</ul></Card>
    <div ref={list} className="daylist"><Card title={day ? fmtDay(day) : 'This month'} action={day && <button type="button" onClick={() => setDay('')}>Show whole month</button>}>{listed.length ? <Agenda key={day} items={listed} today={today} /> : <p className="sub">No dates this month.</p>}</Card></div>
    <p className="sub">Gharbook cannot remind you while it is closed. {PHONE ? 'Add your dates to the calendar app to get alerts there. Add them again after dates change.' : 'Export the calendar and open the file on your phone to get alerts there. Export again after dates change.'}</p></>
}
const shift = (ym: string, n: number) => { const m = +ym.slice(0, 4) * 12 + +ym.slice(5) - 1 + n; return `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}` }

export function TimelinePage() {
  const t = timeline(useIx()), years = [...new Set(t.map(x => x.date.slice(0, 4)))]
  return <><Head title="Timeline" sub="Your path so far, newest first" />{t.length ? years.map(y => <section className="year" key={y}><h2>{y}</h2><ol>{t.filter(x => x.date.startsWith(y)).map((x, i) => { return <li key={i}><Tile t={x.rec.type} /><a href={link('r/' + (x.rec.parent ?? x.rec.id))}><small>{x.label}</small><strong>{x.title}</strong></a><time>{fmtDate(x.date)}</time></li> })}</ol></section>) : <Empty>Exams you have taken, courses you finish, jobs and achievements appear here as you add them.</Empty>}</>
}
