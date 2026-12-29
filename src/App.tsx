import { ArrowLeft, CalendarDays, Camera, ChartNoAxesColumn, FileText, FileUp, FolderHeart, Home, LayoutGrid, Plus, Search, Settings, Share2, Siren, Trash2, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { dayOff } from '../shared/helpers.ts'
import { finish, fullTitle, iso, isOver, rootOf, search } from '../shared/logic.ts'
import { GROUPS, MODULES, TYPES, type Rec, type RecordType } from '../shared/schema.ts'
import { ActDialog } from './act.tsx'
import { DetailPage } from './detail.tsx'
import { EmergencyPage } from './emergency.tsx'
import { FamilyPage } from './family.tsx'
import { addFiles, closeOpen, openAct, openForm, Preview, snap, useOpen } from './files.tsx'
import { RecordForm } from './form.tsx'
import { DocumentsPage, ListPage } from './lists.tsx'
import { CalendarPage, TodayPage } from './overview.tsx'
import { SettingsPage, TrashPage } from './settings.tsx'
import { SharePage } from './share.tsx'
import { SpendingPage } from './spending.tsx'
import { PHONE, apply, attempt, cameFromHere, go, link, load, toast, useApp, useIx, useRoute } from './store.ts'
import { areaOf, Asking, Dialog, Head, House, ICONS, Tile, Toasts, type Area } from './ui.tsx'

type Item = [string, string, LucideIcon]
const top = (g: string) => TYPES.filter(t => MODULES[t].group === g), mod = (t: RecordType): Item => [`list/${t}`, MODULES[t].plural, ICONS[t]]
const NAV: [string, Item[]][] = [
  ['', [['', 'Today', Home], ['calendar', 'Calendar', CalendarDays], ['spending', 'Spending', ChartNoAxesColumn], ['emergency', 'Emergency page', Siren], ['family', 'Family file', FolderHeart]]],
  ...GROUPS.map((g): [string, Item[]] => [g, top(g).map(mod)]),
  ['Gharbook', [['share', 'Share with family', Share2], ['settings', 'Settings', Settings], ['trash', 'Trash', Trash2]]],
]
const AREAS: Record<string, Area> = { Home: 'home', Money: 'money', People: 'people', Vault: 'vault' }
const areaAt = (page: string): Area => page === 'emergency' ? 'people' : page === 'spending' || page === 'family' ? 'money' : AREAS[NAV.find(([, items]) => items.some(([to]) => to === page))?.[0] ?? ''] ?? 'app'
function Page({ route }: { route: string }) {
  const [a, b] = route.split('/')
  if (!a) return <TodayPage />
  if (a === 'calendar') return <CalendarPage />
  if (a === 'spending') return <SpendingPage />
  if (a === 'emergency') return <EmergencyPage />
  if (a === 'family') return <FamilyPage />
  if (a === 'share') return <SharePage />
  if (a === 'settings') return <SettingsPage />
  if (a === 'trash') return <TrashPage />
  if (a === 'r' && b) return <DetailPage id={b} />
  if (a === 'list' && b === 'document') return <DocumentsPage />
  if (a === 'list' && TYPES.includes(b as RecordType) && !MODULES[b as RecordType].parents) return <ListPage key={b} type={b as RecordType} />
  return <><Head title="Page not found" /><a className="btn" href="#/">Go to Today</a></>
}
export function App() {
  const app = useApp(), route = useRoute(), ix = useIx(), { form, preview, act } = useOpen(), [sheet, setSheet] = useState<'' | 'find' | 'add' | 'all'>(''), [title, setTitle] = useState(''), [drop, setDrop] = useState(false), main = useRef<HTMLElement>(null)
  useEffect(() => { void load() }, [])
  useEffect(() => { setSheet(''); (document.activeElement as HTMLElement | null)?.blur?.() }, [route, app.ready])
  // The first page of an empty app has a welcome instead of a heading.
  useEffect(() => { const h = main.current?.querySelector('.head h1')?.textContent ?? ''; setTitle(h || 'Gharbook'); document.title = route && h ? `${h} · Gharbook` : 'Gharbook' }, [route, app.ready, app.records, app.settings])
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
  if (!app.ready) return <div className="boot">{app.failed ? <><h1>{PHONE ? 'Gharbook could not open your records' : 'Gharbook is not running'}</h1><p>{app.failed}</p><button type="button" className="primary" onClick={() => void load()}>Try again</button></> : <><House loop /><p>Opening your records…</p></>}</div>
  const rec = route.startsWith('r/') ? ix.byId.get(route.slice(2)) : undefined, here = rec ? `list/${rootOf(ix, rec).type}` : route
  const close = () => setSheet(''), deep = route.startsWith('r/')
  return <div className="app" data-area={areaAt(here)}>
    {!PHONE && <a className="skip" href="#main" onClick={e => { e.preventDefault(); main.current?.focus() }}>Skip to content</a>}
    <div className={deep ? 'topbar' : 'topbar titled'}>{deep ? <a className="iconlink" aria-label={rec ? `Back to ${MODULES[rootOf(ix, rec).type].plural}` : 'Back'} href={link(rec ? here : '')} onClick={e => { if (cameFromHere()) { e.preventDefault(); history.back() } }}><ArrowLeft size={21} /></a> : <a className="iconlink" aria-label="Today" href="#/"><img src="/icon.svg" alt="" width={26} height={26} /></a>}<strong aria-hidden>{title}</strong><button type="button" className="icon" aria-label="Search" onClick={() => setSheet('find')}><Search size={20} /></button></div>
    <Side here={here} onFind={() => setSheet('find')} onAdd={() => setSheet('add')} />
    <main id="main" ref={main} tabIndex={-1}><Page route={route} /></main>
    <Tabs here={here} open={sheet} onAdd={() => setSheet('add')} onAll={() => setSheet('all')} />
    {form && <RecordForm key={form.rec?.id ?? form.type} target={form} onClose={closeOpen} />}{preview && <Preview d={preview} />}{act && <ActDialog key={act.rec.id + act.f.key} act={act} onClose={closeOpen} />}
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
    <div className="nav-scroll" ref={box}><span className="nav-mark" aria-hidden style={mark ? { transform: `translateY(${mark.y}px)`, height: mark.h } : { opacity: 0 }} />{NAV.map(([g, items]) => <div key={g} data-area={AREAS[g] ?? 'app'}>{g && <h2>{g}</h2>}{items.map(([to, label, I]) => <a key={to} href={link(to)} data-area={areaAt(to)} aria-current={here === to ? 'page' : undefined}><I size={18} aria-hidden />{label}</a>)}</div>)}</div></nav>
}
/** The bar at the bottom of a phone. */
function Tabs({ here, open, onAdd, onAll }: { here: string; open: string; onAdd: () => void; onAll: () => void }) {
  const at = open === 'all' ? 4 : ({ '': 0, calendar: 1, 'list/document': 3 } as Record<string, number>)[here] ?? 4
  const tab = (to: string, label: string, I: LucideIcon) => <a href={link(to)} aria-current={here === to ? 'page' : undefined}><I size={21} aria-hidden /><span>{label}</span></a>
  return <nav className="tabs" aria-label="Quick" style={{ '--at': at } as CSSProperties}><span className="tab-mark" aria-hidden />{tab('', 'Today', Home)}{tab('calendar', 'Calendar', CalendarDays)}
    <button type="button" className="tab-add" aria-label="Add" onClick={onAdd}><Plus size={24} aria-hidden /></button>{tab('list/document', 'Documents', FileText)}<button type="button" className={at === 4 ? 'on' : ''} onClick={onAll}><LayoutGrid size={21} aria-hidden /><span>All</span></button></nav>
}
/** Things that happen again and again to a record that is already here. */
const HAPPENED = { pay: { label: 'Paid a bill', types: ['bill', 'policy'], ask: 'Which one was paid?', icon: 'payment' }, serve: { label: 'Service or repair', types: ['thing', 'vehicle'], ask: 'What was serviced or repaired?', icon: 'service' }, claim: { label: 'Insurance claim', types: ['policy'], ask: 'Which policy is it under?', icon: 'claim' }, off: { label: 'Helper’s day off', types: ['helper'], ask: 'Who is off today?', icon: 'absence' } } as const satisfies Record<string, { label: string; types: RecordType[]; ask: string; icon: RecordType }>
export type Happened = keyof typeof HAPPENED
export const isHappened = (s: string): s is Happened => s in HAPPENED
/** `saved` is given by the small window over the home screen, where nothing is opened afterwards. */
type Sheet = { onClose: () => void; saved?: (text: string, id: string) => void }
export function AddSheet({ onClose, saved }: Sheet) {
  const ix = useIx(), [part, setPart] = useState<Happened | ''>(''), file = useRef<HTMLInputElement>(null)
  const pick = (t: RecordType) => { onClose(); openForm({ type: t, then: r => saved ? saved(`${MODULES[t].label} saved`, r.id) : go('r/' + r.id) }) }
  if (part) return <ForWhich what={part} onClose={onClose} saved={saved} />
  return <Dialog title="Add" onClose={onClose} className="menu"><div className="dialog-body">
    <section><h3>Just now</h3><div className="tiles">
      {PHONE ? <button type="button" data-area="vault" onClick={() => { onClose(); void snap() }}><span className="tile" data-area="vault" aria-hidden><Camera /></span><span>Photo of a paper</span></button> : <><button type="button" onClick={() => file.current!.click()}><span className="tile" data-area="vault" aria-hidden><FileUp /></span><span>File or scan</span></button><input ref={file} type="file" hidden multiple onChange={e => { const fs = [...e.target.files!]; onClose(); if (fs.length) void addFiles(fs) }} /></>}
      {(Object.keys(HAPPENED) as Happened[]).filter(k => k !== 'off' || ix.byType.get('helper')?.length).map(k => <button type="button" key={k} disabled={!HAPPENED[k].types.some(t => ix.byType.get(t)?.length)} onClick={() => setPart(k)}><Tile t={HAPPENED[k].icon} /><span>{HAPPENED[k].label}</span></button>)}</div></section>
    {GROUPS.map(g => <section key={g}><h3>{g}</h3><div className="tiles">{top(g).map(t => <button type="button" key={t} onClick={() => pick(t)}><Tile t={t} /><span>{MODULES[t].label}</span></button>)}</div></section>)}</div></Dialog>
}
/** Which bill was paid, or what was repaired. */
export function ForWhich({ what, onClose, saved }: Sheet & { what: Happened }) {
  const ix = useIx(), [q, setQ] = useState(''), h = HAPPENED[what], types: readonly RecordType[] = h.types, all = ix.all.filter(r => types.includes(r.type) && !isOver(r)).sort((a, b) => what === 'pay' ? String(a.next_due ?? '9999').localeCompare(b.next_due ?? '9999') : b.updated.localeCompare(a.updated)), rows = all.filter(r => fullTitle(ix, r).toLowerCase().includes(q.toLowerCase().trim())).slice(0, 40)
  const pick = (r: Rec) => {
    onClose()
    if (what === 'off') { const c = dayOff(ix, r, iso(new Date())); if (c) void attempt(apply(c).then(() => saved?.(c.say, r.id))); else saved ? saved('That day off is noted already', r.id) : toast('That day off is noted already') }
    else if (what === 'claim') openForm({ type: 'claim', parent: r.id, then: () => saved ? saved('Claim saved', r.id) : go('r/' + r.id) })
    else openAct({ rec: r, f: finish(r, what === 'pay' ? 'next_due' : 'service_due')!, own: what === 'serve', then: say => saved ? saved(say, r.id) : undefined })
  }
  return <Dialog title={h.ask} onClose={onClose} className="menu"><div className="dialog-body">{all.length > 6 && <input data-first type="search" aria-label="Search" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} />}
    <ul className="list picks">{rows.map(r => <li key={r.id} data-area={areaOf(r.type)}><button type="button" onClick={() => pick(r)}><Tile t={r.type} /><span className="grow"><strong>{fullTitle(ix, r)}</strong><small>{[MODULES[r.type].label, r.brand ?? r.company ?? r.insurer ?? r.reg_no].filter(Boolean).join(', ')}</small></span></button></li>)}</ul>{!rows.length && <p className="sub">{q ? `Nothing matches “${q}”.` : 'Nothing to choose from yet.'}</p>}</div></Dialog>
}
function AllSheet({ here, onClose }: { here: string; onClose: () => void }) {
  const ix = useIx()
  return <Dialog title="Everything" onClose={onClose} className="menu"><div className="dialog-body">{NAV.map(([g, items]) => <section key={g} data-area={AREAS[g] ?? 'app'}>{g && <h3>{g}</h3>}<div className="tiles">{items.map(([to, label, I]) => { const n = to.startsWith('list/') ? ix.byType.get(to.slice(5) as RecordType)?.length : 0; return <a key={to} href={link(to)} data-area={areaAt(to)} aria-current={here === to ? 'page' : undefined} onClick={onClose}><span className="tile" aria-hidden><I /></span><span>{label}</span>{!!n && <small>{n}</small>}</a> })}</div></section>)}</div></Dialog>
}
export function Find({ onClose }: { onClose: () => void }) {
  const ix = useIx(), [q, setQ] = useState(''), [hi, setHi] = useState(0), pages = NAV.flatMap(([, i]) => i).filter(([, l]) => q && l.toLowerCase().includes(q.toLowerCase())).slice(0, 3), recs = search(ix, q, 12)
  const rows = [...recs.map(r => ({ key: r.id, to: link(rootOf(ix, r)), title: fullTitle(ix, r), kind: MODULES[r.type].label, I: ICONS[r.type], area: areaOf(r.type) })), ...pages.map(([to, l, I]) => ({ key: to + l, to: link(to), title: l, kind: 'Page', I, area: areaAt(to) }))]
  return <Dialog title="Search" onClose={onClose}><div className="dialog-body findbox"><input data-first type="search" aria-label="Search everything" placeholder="Name, number or plumber…" value={q} onChange={e => { setQ(e.target.value); setHi(0) }} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(rows.length - 1, h + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)) } if (e.key === 'Enter' && rows[hi]) { location.hash = rows[hi].to; onClose() } }} />
    {q.trim() && !rows.length && <p className="sub">Nothing matches “{q}”.</p>}<ul className="list">{rows.map((r, i) => <li key={r.key}><a href={r.to} className={i === hi ? 'hi' : ''} onClick={onClose}><span className="tile" data-area={r.area} aria-hidden><r.I /></span><span className="grow"><strong>{r.title}</strong></span><small>{r.kind}</small></a></li>)}</ul></div></Dialog>
}
