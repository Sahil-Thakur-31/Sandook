// The small window the phone's widgets open: one form or one question over the home screen, without opening the whole app.
import { CalendarClock, ExternalLink, Pencil } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { calendar, CAL_STATES, calState, type CalItem } from '../shared/logic.ts'
import { MODULES, TYPES, type RecordType } from '../shared/schema.ts'
import { choices, settle } from '../shared/widgets.ts'
import { AddSheet, Find, PartOf } from './App.tsx'
import { closeOpen, openForm, Preview, useOpen } from './files.tsx'
import { RecordForm } from './form.tsx'
import { closeWindow, openApp, studySaved, windowReady } from './phone/files.ts'
import { attempt, load, save, toast, useApp, useAsk, useIx, useToday } from './store.ts'
import { areaOf, Asking, Dialog, fmtDate, fmtTime, Tile, Toasts, weekday } from './ui.tsx'

export const SHEET = new URLSearchParams(location.search).get('sheet')
type View = { is: 'add' | 'find' | 'day' | 'date' | 'part' | 'none'; id?: string; day?: string }

export function SheetApp({ at }: { at: string }) {
  const app = useApp(), ix = useIx(), { form, preview } = useOpen(), asking = useAsk(), today = useToday(), [what, id, more] = at.split('/')
  const [view, setView] = useState<View>({ is: 'none' }), begun = useRef(false), told = useRef(false), typed = useRef(false)
  useEffect(() => { const d = document.documentElement.dataset; d.sheet = ''; if (window.Android) d.window = ''; void load() }, [])
  // Tapping another widget must not throw away a form that is half filled in.
  useEffect(() => { typed.current = false; const on = () => { typed.current = true }; Object.assign(window, { gharbookBusy: () => !!form && typed.current }); addEventListener('input', on); return () => removeEventListener('input', on) }, [form])
  useEffect(() => { const t = app.settings.theme; if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t }, [app.settings.theme])
  // Any link inside belongs to the app itself.
  useEffect(() => { const out = () => { if (location.hash.length > 1) openApp(location.hash.slice(2)) }; addEventListener('hashchange', out); return () => removeEventListener('hashchange', out) }, [])
  const saved = (text: string, r: string) => { told.current = true; toast(text, { action: { label: 'Open', run: () => openApp('r/' + r) } }) }
  useEffect(() => {
    if (!app.ready || begun.current) return
    begun.current = true; requestAnimationFrame(windowReady)
    const rec = id ? ix.byId.get(id) : undefined
    if (what === 'add' && TYPES.includes(id as RecordType) && MODULES[id as RecordType].parents) setView({ is: 'part', id })
    else if (what === 'add' && TYPES.includes(id as RecordType)) openForm({ type: id as RecordType, initial: ['session', 'expense', 'journal', 'mock'].includes(id) ? { date: today } : undefined, then: r => saved(`${MODULES[r.type].label} saved`, r.id) })
    else if (what === 'study') openForm({ type: 'session', initial: { date: today, minutes: +id || undefined }, then: r => { studySaved(); saved('Study session saved', r.id) } })
    else if (what === 'edit' && rec) openForm({ type: rec.type, rec, then: r => saved('Saved', r.id) })
    else if (what === 'doc' && rec) setView({ is: 'none', id })
    else if (what === 'find' || what === 'add') setView({ is: what })
    else if (what === 'day' || (what === 'date' && rec)) setView({ is: what as 'day', id })
    else { toast('That is no longer in Gharbook', { bad: true }); told.current = true }
  }, [app.ready])
  const card = what === 'doc' && view.id ? ix.byId.get(view.id) : undefined
  const idle = begun.current && view.is === 'none' && !form && !preview && !card && !asking
  // Nothing left to show: wait for the closing movement, and for any message to be read.
  useEffect(() => { if (!idle) return; const t = setTimeout(closeWindow, told.current ? 1900 : 280), tap = () => setTimeout(closeWindow, 60); if (told.current) addEventListener('click', tap); return () => { clearTimeout(t); removeEventListener('click', tap) } }, [idle])
  if (app.failed) return <div className="app"><Dialog title="Your records could not be opened" onClose={closeWindow}><div className="dialog-body"><p>{app.failed}</p></div></Dialog></div>
  const done = () => setView({ is: 'none' })
  return <div className="app" data-area="home">
    {view.is === 'add' && <AddSheet onClose={done} saved={saved} />}{view.is === 'find' && <Find onClose={done} />}
    {view.is === 'day' && <DaySheet day={view.id!} onClose={done} onDate={() => setView({ is: 'part', id: 'keydate', day: view.id })} saved={saved} />}{view.is === 'date' && <DateSheet id={view.id!} label={more} onClose={done} />}
    {view.is === 'part' && <PartOf type={view.id as RecordType} onClose={done} onPick={p => { done(); openForm({ type: view.id as RecordType, parent: p.id, initial: view.day ? { date: view.day } : undefined, then: () => saved(`${MODULES[view.id as RecordType].label} saved`, p.id) }) }} />}
    {form && <RecordForm key={form.rec?.id ?? form.type} target={form} onClose={closeOpen} />}{(preview ?? card) && <Preview d={(preview ?? card)!} onClose={() => { closeOpen(); done() }} />}
    <Toasts /><Asking />
  </div>
}

/** The states a date's record can be in, as buttons. */
function States({ c, onDone }: { c: CalItem; onDone?: () => void }) {
  const pick = choices(c.rec), one = settle(c), [busy, setBusy] = useState(false)
  const put = async (data: Record<string, unknown>) => { setBusy(true); const r = await attempt(save([{ op: 'update', id: c.rec.id, data }])); setBusy(false); if (r) onDone?.() }
  const extra = one && !(pick && pick.key in one.do) ? one : null
  if (!pick && !extra) return <p className="sub">Open it to change this date.</p>
  return <div className="states" role="group" aria-label={`Status of ${c.label}, ${c.title}`}>{extra && <button type="button" className="primary" disabled={busy} onClick={() => void put(extra.do)}>{extra.label}</button>}
    {pick?.options.map(o => <button type="button" key={o.label} disabled={busy} aria-pressed={o.label === pick.now} onClick={() => void put({ [pick.key]: o.value })}>{o.label}</button>)}</div>
}
/** One date from a widget: what it is, and the state it is in. */
function DateSheet({ id, label, onClose }: { id: string; label?: string; onClose: () => void }) {
  const ix = useIx(), today = useToday(), all = calendar(ix).filter(c => c.rec.id === id), first = useRef<CalItem | null>(null), c = all.find(c => !label || c.label === label) ?? all[0] ?? first.current, edit = c && ix.byId.get(c.rec.id)
  if (c) first.current = c
  if (!c) return null
  const s = calState(c, today)
  return <Dialog title={c.label} onClose={onClose} className="menu"><div className="dialog-body">
    <div className="datehead"><Tile t={c.root.type} /><div><strong>{c.title}</strong><small>{weekday(c.date)}, {fmtDate(c.date)}{c.time ? `, ${fmtTime(c.time)}` : ''}{c.end ? ` to ${fmtDate(c.end)}` : ''}</small></div><span data-state={s}><b className="state">{CAL_STATES[s]}</b></span></div>
    <h3>Status</h3><States c={edit ? { ...c, rec: edit } : c} onDone={onClose} /></div>
    <div className="dialog-foot"><button type="button" onClick={() => openApp('r/' + c.root.id)}><ExternalLink size={15} aria-hidden />Open</button><button type="button" onClick={() => { openForm({ type: c.rec.type, rec: c.rec }); onClose() }}><Pencil size={15} aria-hidden />Edit</button></div></Dialog>
}
/** One day from the calendar widget: its dates, each with its states, and what can be added to it. */
function DaySheet({ day, onClose, onDate, saved }: { day: string; onClose: () => void; onDate: () => void; saved: (text: string, id: string) => void }) {
  const ix = useIx(), today = useToday(), [open, setOpen] = useState(''), items = calendar(ix).filter(c => c.date === day || (c.end && c.date <= day && c.end >= day))
  const add = (t: RecordType) => { onClose(); openForm({ type: t, initial: { [t === 'goal' ? 'due' : 'date']: day }, then: r => saved(`${MODULES[t].label} saved`, r.id) }) }
  return <Dialog title={`${weekday(day)}, ${fmtDate(day)}`} onClose={onClose} className="menu"><div className="dialog-body">
    {items.length ? <ul className="daydates">{items.map(c => { const s = calState(c, today), on = open === c.key || items.length === 1; return <li key={c.key} data-area={areaOf(c.root.type)}><button type="button" className="daydate" aria-expanded={on} onClick={() => setOpen(on ? '' : c.key)}><Tile t={c.root.type} /><span className="grow"><strong>{c.label}</strong><small>{c.title}{c.time ? `, ${fmtTime(c.time)}` : ''}</small></span><span data-state={s}><b className="state">{CAL_STATES[s]}</b></span></button>{on && <><States c={c} /><a href={'#/r/' + c.root.id}>Open</a></>}</li> })}</ul> : <p className="sub">{day === today ? 'Nothing today.' : 'Nothing on this day.'}</p>}
    <h3>Add to this day</h3><div className="tiles">{(day <= today ? ['session', 'mock', 'journal', 'expense', 'goal'] : ['goal', 'mock', 'session']).map(t => <button type="button" key={t} onClick={() => add(t as RecordType)}><Tile t={t as RecordType} /><span>{MODULES[t as RecordType].label}</span></button>)}
      <button type="button" onClick={onDate}><span className="tile" aria-hidden><CalendarClock /></span><span>Deadline or date</span></button></div></div></Dialog>
}
