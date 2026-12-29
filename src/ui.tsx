import { AlertTriangle, Award, BookMarked, BookOpen, Briefcase, Building2, CalendarClock, Check, CircleHelp, ClipboardList, Copy, FileText, FolderCheck, FolderKanban, Goal, GraduationCap, Handshake, IndianRupee, ListChecks, Medal, MessagesSquare, NotebookPen, Package, School, Sparkles, Target, Ticket, Timer, Trophy, UserRound, Wallet, X, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { iso } from '../shared/logic.ts'
import { EXAM_CLOSED, fieldOf, MODULES, type Field, type Rec, type RecordType } from '../shared/schema.ts'
import { leaveDialog, leaveToast, narrow, useCount } from './motion.ts'
import { dismiss, link, toast, useAsk, useIx, useToasts, type Toast } from './store.ts'

export const ICONS: Record<RecordType, LucideIcon> = {
  exam: Ticket, stage: Ticket, score: ClipboardList, keydate: CalendarClock, admission: School, mock: Target, topic: ListChecks, programme: GraduationCap, term: BookOpen, subject: BookOpen,
  course: BookMarked, certification: Award, skill: Sparkles, session: Timer, goal: Goal, result: Goal, application: Briefcase, interview: MessagesSquare, offer: Handshake, job: Building2, role: Building2, pay: Wallet,
  project: FolderKanban, achievement: Trophy, contact: UserRound, journal: NotebookPen, document: FileText, pack: FolderCheck, expense: IndianRupee, resume: Package,
}
export const medal = Medal
/** Each part of the app has its own colour. It marks icons, meters and the light at the top of a page. */
export type Area = 'home' | 'exams' | 'learning' | 'career' | 'vault'
const IN: [Area, RecordType[]][] = [['exams', ['exam', 'stage', 'score', 'keydate', 'admission', 'mock', 'topic']], ['learning', ['programme', 'term', 'subject', 'course', 'certification', 'skill', 'session', 'goal', 'result']], ['vault', ['document', 'pack', 'expense']]]
export const areaOf = (t: RecordType): Area => IN.find(([, ts]) => ts.includes(t))?.[0] ?? 'career'
export const Tile = ({ t, className = '' }: { t: RecordType; className?: string }) => { const I = ICONS[t]; return <span className={`tile ${className}`} data-area={areaOf(t)} aria-hidden><I /></span> }

// Formatting -------------------------------------------------------------------------------------
const D = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }), M = new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
const at = (s: string) => new Date(s.slice(0, 10) + (s.length === 7 ? '-01' : '') + 'T00:00:00Z')
/** Dates, times, sizes and counts are held together with no-break spaces, so "18 Jan" and "2027" never end up on two lines. */
const solid = (s: string) => s.replace(/[ \u202f]/g, '\u00a0')
export const fmtDate = (s?: string | null) => !s ? '' : solid(s.length === 7 ? M.format(at(s)) : D.format(at(s)))
/** The short month on its own, for a date tile. */
export const fmtMonth = (s: string) => fmtDate(s).split('\u00a0').at(-2)!
/** The local day of a saved moment, which is stored in UTC. */
export const fmtDay = (stamp?: string | null) => stamp ? fmtDate(iso(new Date(stamp))) : ''
export const fmtTime = (t?: string | null) => { if (!t) return ''; const h = +t.slice(0, 2); return solid(`${h % 12 || 12}:${t.slice(3, 5)} ${h < 12 ? 'am' : 'pm'}`) }
export const weekday = (s: string) => at(s).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })
export const fmtMoney = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n)
export const fmtSize = (n: number) => solid(n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)
export const fmtMinutes = (m: number) => solid(m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`)
export const plural = (n: number, one: string, many = one + 's') => `${n}\u00a0${n === 1 ? one : many}`

export function Value({ f, v }: { f: Field; v: any }): ReactNode {
  const ix = useIx()
  if (f.type === 'ref' || f.type === 'refs') { const rs = (f.type === 'ref' ? [v] : v).map((id: string) => ix.byId.get(id)).filter(Boolean) as Rec[]; return rs.length ? <span className="chips">{rs.map(r => <RecChip key={r.id} r={r} />)}</span> : <span className="sub">In the trash</span> }
  if (f.type === 'date' || f.type === 'month') return fmtDate(v)
  if (f.type === 'datetime') return `${fmtDate(v)}, ${fmtTime(v.slice(11))}`
  if (f.type === 'time') return fmtTime(v)
  if (f.type === 'money') return fmtMoney(v)
  if (f.type === 'bool') return v ? 'Yes' : 'No'
  if (f.type === 'url') return <a href={v} target="_blank" rel="noreferrer noopener">{v.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '').slice(0, 60)}</a>
  if (f.type === 'lines') return <ul className="lines">{v.map((x: string) => <li key={x}>{x}</li>)}</ul>
  if (f.type === 'list') return v.join(', ')
  if (f.type === 'long') return <span className="prewrap">{v}</span>
  if (f.id) return <Copyable text={String(v)} />
  if (f.type === 'number') return <span className="num">{v}</span>
  return String(v)
}
export function Copyable({ text }: { text: string }) {
  return <button type="button" className="copy" title="Copy" onClick={e => { e.preventDefault(); e.stopPropagation(); navigator.clipboard.writeText(text).then(() => toast(`Copied ${text}`), () => toast('Could not copy', { bad: true })) }}><span className="mono">{text}</span><Copy size={13} aria-hidden /></button>
}
export const RecChip = ({ r, dated }: { r: Rec; dated?: boolean }) => { const I = ICONS[r.type]; return <a className="chip" href={link(r)}><I size={13} aria-hidden />{r.title}{dated && r.date && <small className="sub">{fmtDate(r.date)}</small>}</a> }
export function subtitle(r: Rec) {
  const parts = (MODULES[r.type].subtitle ?? []).map(k => { const f = fieldOf(r.type, k)!, v = r[k]; return v == null || v === '' ? null : f.type === 'datetime' ? `${fmtDate(v)}, ${fmtTime(v.slice(11))}` : f.type === 'date' || f.type === 'month' ? fmtDate(v) : String(v) })
  // The last two are where it began and ended, which read as one thing.
  if (parts.length > 1 && MODULES[r.type].subtitle!.at(-1) === 'end' && parts.at(-1) && parts.at(-2)) parts.push(`${parts.splice(-2, 1)[0]} to ${parts.pop()}`)
  return parts.filter(Boolean).join('\u00a0· ')
}

// Status -----------------------------------------------------------------------------------------
const GOOD = ['Qualified', 'Cleared', 'Completed', 'Earned', 'Achieved', 'Accepted', 'Joined', 'Offer', 'Passed', 'Cleared later', 'Learnt', 'Frozen', 'Allotted']
const LIVE = ['Applied', 'Applying', 'Admit card out', 'Appeared', 'Studying', 'Active', 'Learning', 'Preparing', 'Booked', 'Screening', 'Assessment', 'Interviewing', 'Interview', 'Shortlisted', 'Scheduled', 'Negotiating', 'Received', 'Waitlisted', 'Floated', 'Slid', 'Awaiting']
const BAD = ['Backlog', 'Lapsed', 'Not passed', 'Not qualified', 'Not cleared', 'Rejected', 'Missed', 'Revoked', 'Expired', 'Absent']
export const tone = (s?: string) => !s ? 'none' : GOOD.includes(s) ? 'good' : LIVE.includes(s) ? 'live' : BAD.includes(s) ? 'bad' : 'none'
export const Status = ({ s }: { s?: string }) => s ? <span className={`status ${tone(s)}`}>{tone(s) === 'good' ? <Check size={12} strokeWidth={3} aria-hidden /> : tone(s) === 'bad' ? <X size={12} strokeWidth={3} aria-hidden /> : <i aria-hidden />}{s}</span> : null
export const isClosedExam = (e: Rec) => EXAM_CLOSED.includes(e.status)

/** A row of answer-sheet bubbles. Filled up to `value`. */
export function Bubbles({ value, target, count = 5, label, onPick }: { value: number; target?: number; count?: number; label: string; onPick?: (n: number) => void }) {
  return <span className="omr" role={onPick ? 'group' : 'img'} aria-label={`${label}: ${value ? `${value} of ${count}` : 'not set'}${target ? `, target ${target}` : ''}`}>
    {Array.from({ length: count }, (_, i) => i + 1).map(n => { const c = `${n <= value ? 'on' : ''} ${n === target && n > value ? 'aim' : ''}`; return onPick ? <button key={n} type="button" className={c} aria-pressed={n === value} aria-label={`${label} ${n}`} onClick={() => onPick(n)}>{n}</button> : <span key={n} className={c} aria-hidden>{n}</span> })}
  </span>
}
export const Meter = ({ value, max, label }: { value: number; max: number; label: string }) => { const p = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0; return <span className="meter" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}><i style={{ width: `${p}%` }} /></span> }
/** A number that counts up to its value. Screen readers get the final one straight away. */
export function Count({ n, format = String }: { n: number; format?: (n: number) => string }) {
  const v = useCount(n), k = 10 ** (String(n).split('.')[1]?.length ?? 0)
  return <span className="count num"><span className="sr">{format(n)}</span><span aria-hidden>{format(Math.round(v * k) / k)}</span></span>
}
export function Ring({ part, children, className = '' }: { part: number; children?: ReactNode; className?: string }) {
  const p = Math.min(1, Math.max(0, part))
  return <span className={`ring ${className}`}><svg viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="43" /><circle className="arc" cx="50" cy="50" r="43" pathLength={1} style={{ strokeDashoffset: 1 - p, opacity: p ? 1 : 0 }} /></svg><span className="ring-in">{children}</span></span>
}
/** Two or three choices with a thumb that slides to the chosen one. */
export function Seg<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, ReactNode])[]; onPick: (v: T) => void }) {
  return <div className="seg" role="group" aria-label={label} style={{ '--n': options.length, '--at': Math.max(0, options.findIndex(([k]) => k === value)) } as CSSProperties}>{options.map(([k, text]) => <button type="button" key={k} aria-pressed={k === value} onClick={() => onPick(k)}>{text}</button>)}</div>
}

// Layout -----------------------------------------------------------------------------------------
export const Head = ({ title, sub, children, tile }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; tile?: ReactNode }) => <header className="head"><div className="head-main">{tile}<div><h1>{title}</h1>{sub && <p className="sub">{sub}</p>}</div></div>{children && <div className="actions">{children}</div>}</header>
export const Card = ({ title, action, children, className = '' }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) => <section className={`card ${className}`}>{(title || action) && <div className="card-head">{title && <h2>{title}</h2>}{action}</div>}{children}</section>
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="empty"><span className="sheetmarks" aria-hidden><i /><i /><i /><i /><i /></span><p>{children}</p>{action}</div>

export function Dialog({ title, children, onClose, wide, guard, className = '', role }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean; guard?: () => boolean | Promise<boolean>; className?: string; role?: 'alertdialog' }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => { const d = ref.current!, before = document.activeElement as HTMLElement | null; if (!d.open) d.showModal(); d.querySelector<HTMLElement>('[data-first]')?.focus(); return () => { leaveDialog(d); d.close(); before?.focus?.({ preventScroll: true }) } }, [])
  /** True when it closed at once. When the guard has to ask first, the dialog stays until there is an answer. */
  const close = () => { const ok = guard?.() ?? true; if (ok === true) { onClose(); return true } if (ok) void ok.then(yes => { if (yes && ref.current) onClose() }); return false }
  // On a phone the sheet follows the finger from its top edge, and closes when pulled far or fast enough.
  const pull = useRef<{ y: number; t: number } | null>(null), settle = () => { const d = ref.current; if (d) { d.style.transition = ''; d.style.transform = '' } }
  const grab = { onPointerDown: (e: PointerEvent) => { if (!narrow() || !e.isPrimary || (e.target as Element).closest('button')) return; pull.current = { y: e.clientY, t: e.timeStamp }; e.currentTarget.setPointerCapture(e.pointerId) },
    onPointerMove: (e: PointerEvent) => { if (!pull.current) return; const d = ref.current!, y = Math.max(0, e.clientY - pull.current.y); d.style.transition = 'none'; d.style.transform = `translateY(${y}px)` },
    onPointerUp: (e: PointerEvent) => { const p = pull.current; pull.current = null; if (!p) return; const y = e.clientY - p.y, fast = y > 24 && y / Math.max(1, e.timeStamp - p.t) > .6; if (!((y > 110 || fast) && close())) settle() }, onPointerCancel: () => { pull.current = null; settle() } }
  // A second Escape makes the browser close the dialog without asking. Ask then, and reopen it if the answer is no.
  const closed = () => { const d = ref.current; if (!d || d.open) return; if (!guard) return onClose(); d.showModal(); close() }
  return <dialog ref={ref} role={role} className={`${wide ? 'wide' : ''} ${className}`} aria-label={title} onCancel={e => { if (e.target === ref.current && e.cancelable) { e.preventDefault(); close() } }} onClose={closed} onMouseDown={e => { if (e.target === ref.current) close() }}>
    <div className="dialog"><div className="dialog-head" {...grab}><h2>{title}</h2><button type="button" className="icon" aria-label="Close" onClick={close}><X size={18} /></button></div>{children}</div>
  </dialog>
}
function ToastCard({ t }: { t: Toast }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { const el = ref.current!; return () => leaveToast(el) }, [])
  return <div ref={ref} className={`toast ${t.bad ? 'bad' : ''}`}>{t.bad && <AlertTriangle size={17} aria-hidden />}<span>{t.text}</span>{t.action && <button type="button" onClick={() => { t.action!.run(); dismiss(t.id) }}>{t.action.label}</button>}<button type="button" className="icon" aria-label="Dismiss" onClick={() => dismiss(t.id)}><X size={15} /></button></div>
}
/** Lifted above any open dialog each time a message arrives, since a dialog covers everything else. */
export function Toasts() {
  const list = useToasts(), ref = useRef<HTMLDivElement>(null), last = list.at(-1)?.id
  useLayoutEffect(() => { const el = ref.current!; if (el.matches(':popover-open')) { if (!last || !document.querySelector('dialog[open], .pick:popover-open')) return; el.hidePopover() } el.showPopover() }, [last])
  // An open dialog makes everything outside it dead to the pointer, these messages too, so their buttons are found by position.
  useEffect(() => {
    const under = (e: MouseEvent) => { if (!document.querySelector('dialog[open]')) return; const b = [...ref.current!.querySelectorAll('button')].find(b => { const r = b.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom }); if (!b || b.contains(e.target as Node)) return; e.preventDefault(); e.stopPropagation(); if (e.type === 'click') b.click() }
    for (const k of ['pointerdown', 'mousedown', 'click'] as const) addEventListener(k, under, true)
    return () => { for (const k of ['pointerdown', 'mousedown', 'click'] as const) removeEventListener(k, under, true) }
  }, [])
  return <div ref={ref} popover="manual" className="toasts" role="status" aria-live="polite">{list.map(t => <ToastCard key={t.id} t={t} />)}</div>
}
/** The question asked by ask(). The safe answer has the focus. */
export function Asking() {
  const q = useAsk()
  return q && createPortal(<Dialog title={q.title} role="alertdialog" className="ask" onClose={() => q.answer(false)}>
    <div className="dialog-body"><span className={`ask-mark ${q.bad ? 'bad' : ''}`} aria-hidden>{q.bad ? <AlertTriangle /> : <CircleHelp />}</span>{q.text && <p>{q.text}</p>}</div>
    <div className="dialog-foot"><button type="button" data-first onClick={() => q.answer(false)}>{q.no ?? 'Cancel'}</button><button type="button" className={q.bad ? 'danger' : 'primary'} onClick={() => q.answer(true)}>{q.yes}</button></div></Dialog>, document.querySelector('.app')!)
}
