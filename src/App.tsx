import { ArrowLeft, CalendarDays, ChartNoAxesColumn, FileText, FileUser, Home, ImageUp, LayoutGrid, Milestone, Plus, Search, Settings, Trash2, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { fullTitle, rootOf, search } from '../shared/logic.ts'
import { MODULES, TYPES, type Rec, type RecordType } from '../shared/schema.ts'
import { DetailPage } from './detail.tsx'
import { addFiles, closeOpen, openForm, Preview, useOpen } from './files.tsx'
import { RecordForm } from './form.tsx'
import { DocumentsPage, ListPage } from './lists.tsx'
import { InsightsPage } from './insights.tsx'
import { CalendarPage, TimelinePage, TodayPage } from './overview.tsx'
import { PhotoPage } from './photo.tsx'
import { ResumePage } from './resume.tsx'
import { SettingsPage, TrashPage } from './settings.tsx'
import { PHONE, cameFromHere, go, link, load, useApp, useIx, useRoute } from './store.ts'
import { SyllabusPage } from './syllabus.tsx'
import { areaOf, Asking, Dialog, Head, ICONS, Tile, Toasts, type Area } from './ui.tsx'

type Item = [string, string, LucideIcon]
const mod = (t: RecordType): Item => [`list/${t}`, MODULES[t].plural, ICONS[t]]
const NAV: [string, Item[]][] = [
  ['', [['', 'Today', Home], ['calendar', 'Calendar', CalendarDays], mod('document'), ['timeline', 'Timeline', Milestone], ['insights', 'Insights', ChartNoAxesColumn]]],
  ['Exams', [mod('exam'), mod('admission'), mod('mock'), mod('topic')]],
  ['Learning', [mod('programme'), mod('course'), mod('certification'), mod('skill'), mod('session'), mod('goal')]],
  ['Career', [mod('application'), mod('job'), mod('project'), mod('achievement'), mod('contact'), mod('journal'), ['resume', 'Resume', FileUser]]],
  ['Vault', [mod('pack'), ['photo', 'Photo & signature', ImageUp], mod('expense')]],
  ['Gharbook', [['settings', 'Settings', Settings], ['trash', 'Trash', Trash2]]],
]
const AREAS: Record<string, Area> = { Exams: 'exams', Learning: 'learning', Career: 'career', Vault: 'vault' }
const areaAt = (page: string): Area => page === 'list/document' ? 'vault' : AREAS[NAV.find(([, items]) => items.some(([to]) => to === page))?.[0] ?? ''] ?? 'home'
function Page({ route }: { route: string }) {
  const [a, b] = route.split('/')
  if (!a) return <TodayPage />
  if (a === 'calendar') return <CalendarPage />
  if (a === 'timeline') return <TimelinePage />
  if (a === 'insights') return <InsightsPage />
  if (a === 'photo') return <PhotoPage />
  if (a === 'resume') return <ResumePage id={b} />
  if (a === 'settings') return <SettingsPage />
  if (a === 'trash') return <TrashPage />
  if (a === 'r' && b) return <DetailPage id={b} />
  if (a === 'list' && b === 'document') return <DocumentsPage />
  if (a === 'list' && b === 'topic') return <SyllabusPage />
  if (a === 'list' && TYPES.includes(b as RecordType) && !MODULES[b as RecordType].parents) return <ListPage key={b} type={b as RecordType} />
  return <><Head title="Page not found" /><a className="btn" href="#/">Go to Today</a></>
}
export function App() {
  const app = useApp(), route = useRoute(), ix = useIx(), { form, preview } = useOpen(), [sheet, setSheet] = useState<'' | 'find' | 'add' | 'all'>(''), [title, setTitle] = useState(''), [drop, setDrop] = useState(false), main = useRef<HTMLElement>(null)
  useEffect(() => { void load() }, [])
  useEffect(() => { setSheet(''); (document.activeElement as HTMLElement | null)?.blur?.(); const h = main.current?.querySelector('h1')?.textContent ?? ''; setTitle(h); document.title = route && h ? `${h} · Gharbook` : 'Gharbook' }, [route, app.ready])
  useEffect(() => { const t = app.settings.theme; if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme }, [app.settings.theme])
  useEffect(() => {
    let depth = 0; const files = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files'), end = () => { depth = 0; setDrop(false) }
    const on: [string, (e: any) => void][] = [
      ['dragenter', e => { if (files(e)) { depth++; setDrop(true) } }], ['dragleave', e => { if (files(e) && --depth <= 0) end() }], ['dragover', e => { if (files(e)) e.preventDefault() }], ['gharbook-drop', end],
      ['drop', e => { if (!files(e)) return; e.preventDefault(); end(); const id = location.hash.match(/^#\/r\/(.+)$/)?.[1]; void addFiles([...e.dataTransfer.files], id ? { links: [id] } : {}) }],
      ['keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!document.querySelector('dialog[open]')) setSheet('find') } }],
    ]
    for (const [k, f] of on) addEventListener(k, f); return () => { for (const [k, f] of on) removeEventListener(k, f) }
  }, [])
  if (!app.ready) return <div className="boot">{app.failed ? <><h1>{PHONE ? 'Gharbook could not open your records' : 'Gharbook is not running'}</h1><p>{app.failed}</p><button type="button" className="primary" onClick={() => void load()}>Try again</button></> : <><span className="sheetmarks loop" aria-hidden><i /><i /><i /><i /><i /></span><p>Opening your records…</p></>}</div>
  const rec = route.startsWith('r/') ? ix.byId.get(route.slice(2)) : undefined, here = rec ? (rec.type === 'resume' ? 'resume' : `list/${rootOf(ix, rec).type}`) : route.startsWith('resume') ? 'resume' : route
  const close = () => setSheet(''), deep = route.startsWith('r/')
  return <div className="app" data-area={areaAt(here)}>
    {!PHONE && <a className="skip" href="#main" onClick={e => { e.preventDefault(); main.current?.focus() }}>Skip to content</a>}
    <div className="topbar">{deep ? <a className="iconlink" aria-label={rec ? `Back to ${MODULES[rootOf(ix, rec).type].plural}` : 'Back'} href={link(rec ? here : '')} onClick={e => { if (cameFromHere()) { e.preventDefault(); history.back() } }}><ArrowLeft size={21} /></a> : <a className="iconlink" aria-label="Today" href="#/"><img src="/icon.svg" alt="" width={26} height={26} /></a>}<strong aria-hidden>{title}</strong><button type="button" className="icon" aria-label="Search" onClick={() => setSheet('find')}><Search size={20} /></button></div>
    <Side here={here} onFind={() => setSheet('find')} onAdd={() => setSheet('add')} />
    <main id="main" ref={main} tabIndex={-1}><Page route={route} /></main>
    <Tabs here={here} open={sheet} onAdd={() => setSheet('add')} onAll={() => setSheet('all')} />
    {form && <RecordForm key={form.rec?.id ?? form.type} target={form} onClose={closeOpen} />}{preview && <Preview d={preview} />}
    {sheet === 'find' && <Find onClose={close} />}{sheet === 'add' && <AddSheet onClose={close} />}{sheet === 'all' && <AllSheet here={here} onClose={close} />}
    {drop && <div className="dropall" aria-hidden><p>{rec && !rec.parent ? `Drop to attach to ${rec.title}` : 'Drop to save in Documents'}</p></div>}<Toasts /><Asking />
  </div>
}
/** The sidebar on a larger screen. One highlight slides between the links. */
function Side({ here, onFind, onAdd }: { here: string; onFind: () => void; onAdd: () => void }) {
  const box = useRef<HTMLDivElement>(null), [mark, setMark] = useState<{ y: number; h: number } | null>(null)
  useLayoutEffect(() => { const a = box.current?.querySelector<HTMLElement>('[aria-current]'); setMark(a ? { y: a.offsetTop, h: a.offsetHeight } : null); a?.scrollIntoView({ block: 'nearest' }) }, [here])
  return <nav className="side" aria-label="Main"><a className="brand" href="#/"><img src="/icon.svg" alt="" width={30} height={30} />Gharbook</a>
    <button type="button" className="find" onClick={onFind}><Search size={16} aria-hidden /><span>Search</span><kbd>Ctrl K</kbd></button><button type="button" className="primary addbtn" onClick={onAdd}><Plus size={17} aria-hidden />Add</button>
    <div className="nav-scroll" ref={box}><span className="nav-mark" aria-hidden style={mark ? { transform: `translateY(${mark.y}px)`, height: mark.h } : { opacity: 0 }} />{NAV.map(([g, items]) => <div key={g} data-area={AREAS[g] ?? 'home'}>{g && <h2>{g}</h2>}{items.map(([to, label, I]) => <a key={to} href={link(to)} data-area={to === 'list/document' ? 'vault' : undefined} aria-current={here === to ? 'page' : undefined}><I size={18} aria-hidden />{label}</a>)}</div>)}</div></nav>
}
/** The bar at the bottom of a phone. */
function Tabs({ here, open, onAdd, onAll }: { here: string; open: string; onAdd: () => void; onAll: () => void }) {
  const at = open === 'all' ? 4 : ({ '': 0, calendar: 1, 'list/document': 3 } as Record<string, number>)[here] ?? 4
  const tab = (to: string, label: string, I: LucideIcon) => <a href={link(to)} aria-current={here === to ? 'page' : undefined}><I size={21} aria-hidden /><span>{label}</span></a>
  return <nav className="tabs" aria-label="Quick" style={{ '--at': at } as CSSProperties}><span className="tab-mark" aria-hidden />{tab('', 'Today', Home)}{tab('calendar', 'Calendar', CalendarDays)}
    <button type="button" className="tab-add" aria-label="Add" onClick={onAdd}><Plus size={24} aria-hidden /></button>{tab('list/document', 'Documents', FileText)}<button type="button" className={at === 4 ? 'on' : ''} onClick={onAll}><LayoutGrid size={21} aria-hidden /><span>All</span></button></nav>
}
const ADD: [string, RecordType[]][] = [['Exams', ['exam', 'mock', 'admission']], ['Learning', ['session', 'course', 'certification', 'programme', 'skill', 'goal']], ['Career', ['application', 'job', 'project', 'achievement', 'journal', 'contact']], ['Vault', ['document', 'pack', 'expense']]]
/** Forms that belong to another record, so that record is chosen first. */
const PARTS: RecordType[] = ['keydate', 'stage', 'interview', 'offer', ...TYPES.filter(t => MODULES[t].parents && !['keydate', 'stage', 'interview', 'offer'].includes(t))], PART_NAMES: Partial<Record<RecordType, string>> = { keydate: 'Deadline or date', stage: 'Exam stage' }
/** Kinds that are logged often: dated today, and there is no need to open them afterwards. */
const QUICK: RecordType[] = ['session', 'expense', 'journal', 'mock']
export function AddSheet({ onClose, saved }: { onClose: () => void; saved?: (text: string, id: string) => void }) {
  const ix = useIx(), [part, setPart] = useState<RecordType | ''>('')
  const pick = (t: RecordType) => { onClose(); openForm({ type: t, initial: QUICK.includes(t) ? { date: new Date().toLocaleDateString('sv') } : undefined, then: r => { if (saved) saved(`${MODULES[t].label} saved`, r.id); else if (!QUICK.includes(t)) go('r/' + r.id) } }) }
  if (part) return <PartOf type={part} onClose={onClose} onPick={p => { onClose(); openForm({ type: part, parent: p.id, then: r => saved ? saved(`${MODULES[part].label} saved`, p.id) : go('r/' + rootOf(ix, r).id) }) }} />
  return <Dialog title="Add" onClose={onClose} className="menu"><div className="dialog-body">{ADD.map(([g, types]) => <section key={g}><h3>{g}</h3><div className="tiles">{types.map(t => <button type="button" key={t} onClick={() => pick(t)}><Tile t={t} /><span>{MODULES[t].label}</span></button>)}</div></section>)}
    <section><h3>Inside a record you already have</h3><div className="tiles">{PARTS.map(t => <button type="button" key={t} disabled={!ix.all.some(r => MODULES[t].parents!.includes(r.type))} onClick={() => setPart(t)}><Tile t={t} /><span>{PART_NAMES[t] ?? MODULES[t].label}</span></button>)}</div></section></div></Dialog>
}
/** Which record a new part belongs to. */
export function PartOf({ type, onClose, onPick }: { type: RecordType; onClose: () => void; onPick: (r: Rec) => void }) {
  const ix = useIx(), [q, setQ] = useState(''), all = ix.all.filter(r => MODULES[type].parents!.includes(r.type)).sort((a, b) => b.updated.localeCompare(a.updated)), rows = all.filter(r => fullTitle(ix, r).toLowerCase().includes(q.toLowerCase().trim())).slice(0, 40)
  return <Dialog title={`${PART_NAMES[type] ?? MODULES[type].label} for…`} onClose={onClose} className="menu"><div className="dialog-body">{all.length > 6 && <input data-first type="search" aria-label="Search" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} />}
    <ul className="list picks">{rows.map(r => <li key={r.id} data-area={areaOf(r.type)}><button type="button" onClick={() => onPick(r)}><Tile t={r.type} /><span className="grow"><strong>{fullTitle(ix, r)}</strong><small>{[MODULES[r.type].label, r.status].filter(Boolean).join(', ')}</small></span></button></li>)}</ul>{!rows.length && <p className="sub">Nothing matches “{q}”.</p>}</div></Dialog>
}
function AllSheet({ here, onClose }: { here: string; onClose: () => void }) {
  const ix = useIx()
  return <Dialog title="Everything" onClose={onClose} className="menu"><div className="dialog-body">{NAV.map(([g, items]) => <section key={g} data-area={AREAS[g] ?? 'home'}>{g && <h3>{g}</h3>}<div className="tiles">{items.map(([to, label, I]) => { const n = to.startsWith('list/') ? ix.byType.get(to.slice(5) as RecordType)?.length : 0; return <a key={to} href={link(to)} data-area={to === 'list/document' ? 'vault' : undefined} aria-current={here === to ? 'page' : undefined} onClick={onClose}><span className="tile" aria-hidden><I /></span><span>{label}</span>{!!n && <small>{n}</small>}</a> })}</div></section>)}</div></Dialog>
}
export function Find({ onClose }: { onClose: () => void }) {
  const ix = useIx(), [q, setQ] = useState(''), [hi, setHi] = useState(0), pages = NAV.flatMap(([, i]) => i).filter(([, l]) => q && l.toLowerCase().includes(q.toLowerCase())).slice(0, 3), recs = search(ix, q, 12)
  const rows = [...recs.map(r => ({ key: r.id, to: link(rootOf(ix, r)), title: fullTitle(ix, r), kind: MODULES[r.type].label, I: ICONS[r.type], area: areaOf(r.type) })), ...pages.map(([to, l, I]) => ({ key: to + l, to: link(to), title: l, kind: 'Page', I, area: areaAt(to) }))]
  return <Dialog title="Search" onClose={onClose}><div className="dialog-body findbox"><input data-first type="search" aria-label="Search everything" placeholder="Name, roll number, certificate ID, company…" value={q} onChange={e => { setQ(e.target.value); setHi(0) }} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(rows.length - 1, h + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)) } if (e.key === 'Enter' && rows[hi]) { location.hash = rows[hi].to; onClose() } }} />
    {q.trim() && !rows.length && <p className="sub">Nothing matches “{q}”.</p>}<ul className="list">{rows.map((r, i) => <li key={r.key}><a href={r.to} className={i === hi ? 'hi' : ''} onClick={onClose}><span className="tile" data-area={r.area} aria-hidden><r.I /></span><span className="grow"><strong>{r.title}</strong></span><small>{r.kind}</small></a></li>)}</ul></div></Dialog>
}
