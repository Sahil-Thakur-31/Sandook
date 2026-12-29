// Gharbook's own dropdown, calendar and time wheel. A sheet from the bottom on a phone; a panel beside the field on a larger screen.
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Search } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { addDays, calendar, calState, pasteCell, type CalState } from '../shared/logic.ts'
import { DOC_GROUPS, DOC_TYPES, type Field } from '../shared/schema.ts'
import { leavePop, NARROW, still } from './motion.ts'
import { useIx, useToday } from './store.ts'
import { Dialog, fmtDate, fmtTime, tone } from './ui.tsx'

const useNarrow = () => useSyncExternalStore(f => { NARROW.addEventListener('change', f); return () => NARROW.removeEventListener('change', f) }, () => NARROW.matches)

/** Holds whatever is being picked from. */
function Pop({ anchor, title, onClose, children }: { anchor: HTMLElement; title: string; onClose: () => void; children: ReactNode }) {
  const [sheet] = useState(() => NARROW.matches)
  // A panel has to sit inside an open dialog, because everything outside one cannot be used.
  const [home] = useState(() => (!sheet && anchor.closest('dialog')) || document.querySelector('.app')!)
  return createPortal(sheet ? <Dialog title={title} onClose={onClose} className="picksheet"><Body>{children}</Body></Dialog> : <Panel anchor={anchor} title={title} onClose={onClose}>{children}</Panel>, home)
}
/** Its contents arrive once it is open, because nothing hidden can be measured or scrolled to the chosen value. */
function Body({ onReady, children }: { onReady?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), [on, set] = useState(false)
  useLayoutEffect(() => { if (!on) return set(true); onReady?.(); ref.current!.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true }) }, [on])
  return <div className="pickbody" ref={ref}>{on && children}</div>
}
function Panel({ anchor, title, onClose, children }: { anchor: HTMLElement; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), fit = useRef(() => {})
  useLayoutEffect(() => {
    const p = ref.current!
    const place = fit.current = () => {
      const a = anchor.getBoundingClientRect(), gap = 7, edge = 10, list = !p.querySelector('.calpick, .wheels')
      if (list) p.style.minWidth = `${a.width}px`
      p.style.maxHeight = ''
      const h = p.offsetHeight, below = innerHeight - a.bottom - gap - edge, above = a.top - gap - edge, up = h > below && above > below
      // A list can scroll, so it shrinks to fit. A calendar is shown whole, over the field if there is no other room.
      const tall = Math.min(h, list ? Math.max(160, up ? above : below) : innerHeight - 2 * edge)
      p.style.maxHeight = `${tall}px`; p.style.left = `${Math.max(edge, Math.min(a.left, innerWidth - p.offsetWidth - edge))}px`; p.style.top = `${Math.max(edge, Math.min(up ? a.top - gap - tall : a.bottom + gap, innerHeight - tall - edge))}px`; p.dataset.up = String(up)
    }
    const moved = (e: Event) => { if (!p.contains(e.target as Node)) place() }
    p.showPopover()
    addEventListener('scroll', moved, true); addEventListener('resize', place)
    return () => { removeEventListener('scroll', moved, true); removeEventListener('resize', place); if (p.matches(':popover-open')) leavePop(p); if (p.contains(document.activeElement)) (anchor.querySelector('button') ?? anchor).focus({ preventScroll: true }) }
  }, [])
  return <div ref={ref} popover="auto" className="pick" role="dialog" aria-label={title} onToggle={e => { if (e.target === ref.current && e.newState === 'closed') onClose() }}><Body onReady={() => fit.current()}>{children}</Body></div>
}
/** Open or shut. Pressing the field while its panel is open shuts the panel first, so that same press must not open it again. */
function useOpenable() {
  const [open, set] = useState(false), shut = useRef(0)
  return { open, show: () => { if (performance.now() - shut.current > 250) set(true) }, hide: () => { shut.current = performance.now(); set(false) } }
}

// Dropdown ---------------------------------------------------------------------------------------
export type Option = { value: string; label: string; group?: string }
/** A field's choices. Document kinds come in groups. */
export const optionsOf = (f: Field): Option[] => f.key === 'kind' && f.options === DOC_TYPES ? Object.entries(DOC_GROUPS).flatMap(([group, o]) => o.map(x => ({ value: x, label: x, group }))) : f.options!.map(x => ({ value: x, label: x }))
type SelectProps = { value: string; options: readonly (string | Option)[]; onChange: (v: string) => void; label: string; id?: string; placeholder?: string; empty?: string; dots?: boolean; className?: string; invalid?: boolean; describedBy?: string; named?: boolean }
/** `label` names the list. Set `named` when a <label> on the page already names the field. `empty` adds a first row that clears the value. */
export function Select({ value, options, onChange, label, id, placeholder, empty, dots, className = '', invalid, describedBy, named }: SelectProps) {
  const ref = useRef<HTMLButtonElement>(null), pop = useOpenable(), all = options.map((o): Option => typeof o === 'string' ? { value: o, label: o } : o), now = all.find(o => o.value === value && value !== ''), list = useId(), first = useRef('')
  const key = (e: KeyboardEvent) => { if (['ArrowDown', 'ArrowUp'].includes(e.key) || (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey)) { e.preventDefault(); first.current = e.key.length === 1 ? e.key : ''; pop.show() } }
  return <><button ref={ref} type="button" id={id} className={`select ${className}`} role="combobox" aria-haspopup="listbox" aria-expanded={pop.open} aria-controls={pop.open ? list : undefined} aria-label={named ? undefined : label} aria-invalid={invalid || undefined} aria-describedby={describedBy} onKeyDown={key} onClick={() => { first.current = ''; pop.show() }}>
    <span className={`select-now ${now ? '' : 'blank'}`} key={value}>{dots && now && <i className={`dot-${tone(value)}`} aria-hidden />}<span>{now?.label ?? placeholder ?? ''}</span></span><ChevronDown size={17} aria-hidden /></button>
    {pop.open && <Pop anchor={ref.current!} title={label} onClose={pop.hide}><Options id={list} label={label} value={value} dots={dots} start={first.current} options={empty ? [{ value: '', label: empty }, ...all] : all} onPick={v => { pop.hide(); if (v !== value) onChange(v) }} onLeave={pop.hide} /></Pop>}</>
}
function Options({ id, label, value, options, dots, start, onPick, onLeave }: { id: string; label: string; value: string; options: Option[]; dots?: boolean; start: string; onPick: (v: string) => void; onLeave: () => void }) {
  const long = options.length > 12, [q, setQ] = useState(long ? start : ''), rows = options.filter(o => !q.trim() || (o.value && `${o.label} ${o.group ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())))
  const starts = (s: string, from = 0) => { const n = rows.length; for (let k = 0; k < n; k++) { const i = (from + k) % n; if (rows[i].value && rows[i].label.toLowerCase().startsWith(s)) return i } return -1 }
  const [hi, setHi] = useState(() => { const i = start && !long ? starts(start.toLowerCase()) : -1; return i >= 0 ? i : q ? 0 : Math.max(0, options.findIndex(o => o.value === value)) })
  const box = useRef<HTMLUListElement>(null), typed = useRef({ s: start.toLowerCase(), t: performance.now() }), byKey = useRef(true)
  useLayoutEffect(() => { const b = box.current!, el = b.querySelector<HTMLElement>('.hi'); if (!el || !byKey.current) return; b.scrollTop = Math.min(Math.max(b.scrollTop, el.offsetTop + el.offsetHeight - b.clientHeight + 46), el.offsetTop - 46) }, [hi, q])
  const move = (i: number) => { byKey.current = true; setHi(Math.max(0, Math.min(rows.length - 1, i))) }
  const key = (e: KeyboardEvent) => {
    const go = ({ ArrowDown: hi + 1, ArrowUp: hi - 1, PageDown: hi + 8, PageUp: hi - 8, ...(long ? {} : { Home: 0, End: rows.length - 1 }) } as Record<string, number>)[e.key]
    if (go !== undefined) { e.preventDefault(); move(go) }
    else if (e.key === 'Enter' || (e.key === ' ' && !long)) { e.preventDefault(); if (rows[hi]) onPick(rows[hi].value) }
    else if (e.key === 'Tab') { e.preventDefault(); onLeave() }
    else if (!long && e.key.length === 1 && !e.ctrlKey && !e.metaKey) { const t = typed.current, s = (performance.now() - t.t < 700 ? t.s : '') + e.key.toLowerCase(), same = [...s].every(c => c === s[0]), i = starts(same ? s[0] : s, same ? hi + 1 : hi); typed.current = { s, t: performance.now() }; if (i >= 0) move(i) }
  }
  const active = rows[hi] ? `${id}-${hi}` : undefined, phone = NARROW.matches
  return <>{long && <label className="search"><Search size={16} aria-hidden /><input type="search" aria-label={`Search ${label.toLowerCase()}`} placeholder="Search" autoComplete="off" role="combobox" aria-expanded aria-controls={id} aria-activedescendant={active} value={q} data-first={phone ? undefined : ''} onKeyDown={key} onChange={e => { byKey.current = true; setQ(e.target.value); setHi(0) }} /></label>}
    <ul ref={box} id={id} className="picklist" role="listbox" aria-label={label} tabIndex={-1} aria-activedescendant={active} data-first={long && !phone ? undefined : ''} onKeyDown={key}>
      {rows.map((o, i) => [o.group && o.group !== rows[i - 1]?.group ? <li key={'g' + o.group} role="presentation" className="pickgroup">{o.group}</li> : null,
        <li key={o.value} id={`${id}-${i}`} role="option" aria-selected={o.value === value} className={`${i === hi ? 'hi' : ''} ${o.value ? '' : 'none'}`} onPointerMove={e => { if (e.pointerType === 'mouse' && i !== hi) { byKey.current = false; setHi(i) } }} onClick={() => onPick(o.value)}>{dots && o.value && <i className={`dot-${tone(o.value)}`} aria-hidden />}<span>{o.label}</span>{o.value === value && <Check size={17} strokeWidth={2.8} aria-hidden />}</li>])}
      {!rows.length && <li className="pickgroup">Nothing matches “{q}”</li>}
    </ul></>
}

// Dates and times --------------------------------------------------------------------------------
type Kind = 'date' | 'month' | 'time' | 'datetime'
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const show = (k: Kind, v: string) => !v ? '' : k === 'time' ? fmtTime(v) : k === 'datetime' ? `${fmtDate(v)}, ${fmtTime(v.slice(11))}` : fmtDate(v)
const LIKE = { date: '14 Aug 2026', month: 'Aug 2026', time: '9:30 am', datetime: '14 Aug 2026, 9:30 am' }
const shift = (ym: string, n: number) => { const m = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n; return `${String(Math.floor(m / 12)).padStart(4, '0')}-${String((m % 12) + 1).padStart(2, '0')}` }

/** A field you can type a date into on a computer, or tap to pick one. Text it cannot read is reported by the form, never saved. */
export function DateInput({ kind, value, onChange, id, name, label, named, invalid, describedBy }: { kind: Kind; value: string; onChange: (v: string) => void; id?: string; name?: string; label: string; named?: boolean; invalid?: boolean; describedBy?: string }) {
  const box = useRef<HTMLSpanElement>(null), input = useRef<HTMLInputElement>(null), pop = useOpenable(), phone = useNarrow(), [text, setText] = useState<string | null>(null)
  const read = (t: string) => pasteCell({ key: '', label: '', type: kind } as Field, t) as string | undefined, bad = text !== null && read(text) === undefined, [left, setLeft] = useState(false)
  useEffect(() => { input.current!.setCustomValidity(bad ? `Write it like ${LIKE[kind]}` : '') }, [bad])
  const pick = (v: string) => { setText(null); onChange(v); pop.hide() }, I = kind === 'time' ? Clock : CalendarDays
  return <span className={`datebox ${phone ? 'tap' : ''}`} ref={box}>
    <input ref={input} id={id} name={name} autoComplete="off" readOnly={phone} aria-label={named ? undefined : label} aria-haspopup={phone ? 'dialog' : undefined} aria-invalid={invalid || (bad && left) || undefined} aria-describedby={describedBy} placeholder={!named ? '' : phone ? 'Choose' : `Like ${LIKE[kind]}`} value={text ?? show(kind, value)}
      onClick={phone ? pop.show : undefined} onKeyDown={e => { if ((phone && (e.key === 'Enter' || e.key === ' ')) || (e.key === 'ArrowDown' && (phone || e.altKey))) { e.preventDefault(); pop.show() } }}
      onFocus={() => setLeft(false)} onBlur={() => { setLeft(true); if (!bad) setText(null) }} onChange={e => { const t = e.target.value, v = read(t); setText(t); if (v !== undefined && v !== value) onChange(v) }} />
    <button type="button" className="icon" tabIndex={phone ? -1 : undefined} aria-hidden={phone || undefined} aria-label={`Pick ${label.toLowerCase()}`} aria-expanded={pop.open} onClick={pop.show}><I size={18} aria-hidden /></button>
    {bad && left && named && !invalid && <small className="error">Write it like {LIKE[kind]}</small>}
    {pop.open && <Pop anchor={box.current!} title={label} onClose={pop.hide}><When kind={kind} value={value} onPick={pick} /></Pop>}
  </span>
}
function When({ kind, value, onPick }: { kind: Kind; value: string; onPick: (v: string) => void }) {
  const today = useToday(), timed = kind === 'time' || kind === 'datetime', [day, setDay] = useState(value.slice(0, 10)), [time, setTime] = useState((kind === 'time' ? value : value.slice(11, 16)) || '09:00')
  const clear = value && <button type="button" className="quiet" onClick={() => onPick('')}>Clear</button>
  return <>
    {kind !== 'time' && <Calendar months={kind === 'month'} value={kind === 'datetime' ? day : value} today={today} onPick={v => kind === 'datetime' ? setDay(v) : onPick(v)} />}
    {timed && <Wheels value={time} onChange={setTime} first={kind === 'time'} />}
    <div className="pickfoot">{clear}<span className="grow" />
      {kind === 'date' && <button type="button" onClick={() => onPick(today)}>Today</button>}{kind === 'month' && <button type="button" onClick={() => onPick(today.slice(0, 7))}>This month</button>}
      {timed && <button type="button" className="primary" disabled={kind === 'datetime' && !day} onClick={() => onPick(kind === 'time' ? time : `${day}T${time}`)}>{kind === 'datetime' && !day ? 'Pick a day' : `Set ${kind === 'time' ? fmtTime(time) : show('datetime', `${day}T${time}`)}`}</button>}</div></>
}
/** Days, with months and years behind the heading. Days that already hold something from Gharbook carry a dot in the colour of their state. */
function Calendar({ value, today, onPick, months }: { value: string; today: string; onPick: (v: string) => void; months?: boolean }) {
  const ix = useIx(), start = value || today, [view, setView] = useState<'days' | 'months' | 'years'>(months ? 'months' : 'days'), [ym, setYm] = useState(start.slice(0, 7)), [at, setAt] = useState(value && !months ? value : today), turn = useRef(1), keyed = useRef(false), box = useRef<HTMLDivElement>(null), swipe = useRef<{ x: number; y: number } | null>(null)
  const busy = useMemo(() => { const m = new Map<string, { state: CalState; what: string[] }>(); if (!months) for (const c of calendar(ix)) if (!c.done) { const b = m.get(c.date) ?? { state: calState(c, today), what: [] }; b.what.push(`${c.label}, ${c.title}`); m.set(c.date, b) } return m }, [ix])
  const y = +ym.slice(0, 4), first = ym + '-01', from = addDays(first, -((new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7)), name = MONTHS[+ym.slice(5) - 1]
  const goTo = (to: string) => { if (+to.slice(0, 4) < 1900 || +to.slice(0, 4) > 2199) return; turn.current = to < ym ? -1 : 1; setYm(to) }
  useLayoutEffect(() => { if (keyed.current) { keyed.current = false; box.current!.querySelector<HTMLElement>('[tabindex="0"]')?.focus() } }, [at, view])
  useLayoutEffect(() => { if (view === 'years') { const b = box.current!.querySelector<HTMLElement>('.years')!, on = b.querySelector<HTMLElement>('.on'); if (on) b.scrollTop = on.offsetTop - b.clientHeight / 2 + on.offsetHeight / 2 } }, [view])
  const key = (e: KeyboardEvent) => {
    const wd = (new Date(at + 'T00:00:00Z').getUTCDay() + 6) % 7, jump = (n: number) => { const m = shift(at.slice(0, 7), n), end = +addDays(shift(m, 1) + '-01', -1).slice(8); return `${m}-${String(Math.min(+at.slice(8), end)).padStart(2, '0')}` }
    const to = ({ ArrowLeft: () => addDays(at, -1), ArrowRight: () => addDays(at, 1), ArrowUp: () => addDays(at, -7), ArrowDown: () => addDays(at, 7), Home: () => addDays(at, -wd), End: () => addDays(at, 6 - wd), PageUp: () => jump(e.shiftKey ? -12 : -1), PageDown: () => jump(e.shiftKey ? 12 : 1) } as Record<string, () => string>)[e.key]?.()
    if (to) { e.preventDefault(); keyed.current = true; setAt(to); if (to.slice(0, 7) !== ym) goTo(to.slice(0, 7)) }
  }
  const step = (n: number) => goTo(shift(ym, view === 'days' ? n : n * 12)), what = view === 'days' ? 'month' : 'year', years = Array.from({ length: +today.slice(0, 4) + 31 - 1940 }, (_, i) => 1940 + i)
  // The day the arrow keys start from has to be on the page being shown.
  const roving = at >= from && at <= addDays(from, 41) ? at : first
  return <div className="calpick" ref={box}>
    <div className="calhead"><button type="button" className="calname" aria-label={`${view === 'days' ? `${name} ${y}` : y}. ${view === 'years' ? 'Go back' : 'Choose a year'}`} aria-expanded={view !== 'days'} onClick={() => setView(view === 'years' ? months ? 'months' : 'days' : 'years')}><span key={view === 'days' ? ym : y}>{view === 'days' ? `${name} ${y}` : view === 'years' ? 'Choose a year' : y}</span><ChevronDown size={17} aria-hidden /></button>
      {view !== 'years' && <><button type="button" className="icon" aria-label={`Previous ${what}`} onClick={() => step(-1)}><ChevronLeft size={19} /></button><button type="button" className="icon" aria-label={`Next ${what}`} onClick={() => step(1)}><ChevronRight size={19} /></button></>}</div>
    {view === 'days' && <><div className="caldow" aria-hidden>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="caldays" key={ym} role="group" aria-label={`${name} ${y}`} style={{ '--turn': turn.current } as CSSProperties} onKeyDown={key} onTouchStart={e => { swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }} onTouchEnd={e => { const s = swipe.current, t = e.changedTouches[0]; swipe.current = null; if (!s) return; const dx = t.clientX - s.x; if (Math.abs(dx) > 50 && Math.abs(dx) > 1.6 * Math.abs(t.clientY - s.y)) step(dx < 0 ? 1 : -1) }}>
        {Array.from({ length: 42 }, (_, i) => addDays(from, i)).map(d => { const b = busy.get(d); return <button type="button" key={d} tabIndex={d === roving ? 0 : -1} data-first={d === roving ? '' : undefined} data-state={b?.state} title={b?.what.join('\n')} className={`${d.slice(0, 7) !== ym ? 'out' : ''} ${d === today ? 'today' : ''} ${d === value ? 'on' : ''}`} aria-pressed={d === value} aria-current={d === today ? 'date' : undefined} aria-label={`${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}${b ? `. Already here: ${b.what.join('; ')}` : ''}`} onClick={() => { setAt(d); onPick(d) }}>{+d.slice(8)}{b && <i aria-hidden />}</button> })}</div></>}
    {view === 'months' && <div className="calcells" key={y} style={{ '--turn': turn.current } as CSSProperties}>{MONTHS.map((m, i) => { const v = `${ym.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`; return <button type="button" key={m} aria-label={`${m} ${y}`} data-first={v === ym ? '' : undefined} className={`${v === (months ? value : ym) ? 'on' : ''} ${v === today.slice(0, 7) ? 'today' : ''}`} onClick={() => { if (months) onPick(v); else { goTo(v); setView('days') } }}>{m.slice(0, 3)}</button> })}</div>}
    {view === 'years' && <div className="calcells years">{years.map(n => <button type="button" key={n} className={`${n === y ? 'on' : ''} ${n === +today.slice(0, 4) ? 'today' : ''}`} onClick={() => { goTo(`${n}-${ym.slice(5)}`); setView('months') }}>{n}</button>)}</div>}
  </div>
}
/** Hour, minute and half of the day, each on a wheel that settles on a value. */
function Wheels({ value, onChange, first }: { value: string; onChange: (v: string) => void; first?: boolean }) {
  const now = useRef({ h: +value.slice(0, 2), m: +value.slice(3) }), set = (p: Partial<{ h: number; m: number }>) => { now.current = { ...now.current, ...p }; onChange(`${String(now.current.h).padStart(2, '0')}:${String(now.current.m).padStart(2, '0')}`) }
  const { h, m } = now.current
  return <div className="wheels"><Wheel label="Hour" first={first} items={HOURS} at={h % 12} onAt={i => set({ h: i + (now.current.h >= 12 ? 12 : 0) })} /><b aria-hidden>:</b><Wheel label="Minute" items={MINUTES} at={m} onAt={i => set({ m: i })} /><Wheel label="am or pm" items={HALVES} at={h >= 12 ? 1 : 0} onAt={i => set({ h: now.current.h % 12 + i * 12 })} /></div>
}
const HOURS = ['12', ...Array.from({ length: 11 }, (_, i) => String(i + 1))], MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')), HALVES = ['am', 'pm'], ROW = 42
function Wheel({ label, items, at, onAt, first }: { label: string; items: string[]; at: number; onAt: (i: number) => void; first?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), id = useId(), typed = useRef({ s: '', t: 0 })
  useLayoutEffect(() => { ref.current!.scrollTop = at * ROW }, [])
  const roll = (i: number) => ref.current!.scrollTo({ top: Math.max(0, Math.min(items.length - 1, i)) * ROW, behavior: still() ? 'instant' : 'smooth' })
  const key = (e: KeyboardEvent) => {
    const to = ({ ArrowUp: at - 1, ArrowDown: at + 1, PageUp: at - 10, PageDown: at + 10, Home: 0, End: items.length - 1 } as Record<string, number>)[e.key]
    if (to !== undefined) { e.preventDefault(); roll(to); return }
    if (e.key.length !== 1 || e.ctrlKey || e.metaKey) return
    const t = typed.current, s = (performance.now() - t.t < 900 ? t.s : '') + e.key.toLowerCase(), i = items.findIndex(x => x === s.padStart(x.length, '0') || x === s || (/\D/.test(s) && x.startsWith(s))); typed.current = { s, t: performance.now() }; if (i >= 0) roll(i)
  }
  return <div ref={ref} className="wheel" role="listbox" aria-label={label} tabIndex={0} aria-activedescendant={`${id}-${at}`} data-first={first ? '' : undefined} onKeyDown={key} onScroll={e => { const i = Math.max(0, Math.min(items.length - 1, Math.round(e.currentTarget.scrollTop / ROW))); if (i !== at) onAt(i) }}>
    {items.map((x, i) => <div key={x} id={`${id}-${i}`} role="option" aria-selected={i === at} className={i === at ? 'on' : ''} onClick={() => roll(i)}>{x}</div>)}</div>
}
