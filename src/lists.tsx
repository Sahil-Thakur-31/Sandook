import { ChevronRight, FileUp, Plus, Search } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { wantsNominee } from '../shared/family.ts'
import { daysOff, unpaidMonths } from '../shared/helpers.ts'
import { useFlip } from './motion.ts'
import { addDays, calendar, calState, daysBetween, inbox, isOver, isPrivate, jobsOf, relative, search, warrantyOf, type Index } from '../shared/logic.ts'
import { DOC_GROUPS, fieldOf, MODULES, OWED, type Rec, type RecordType } from '../shared/schema.ts'
import { StatusSelect } from './detail.tsx'
import { addFiles, DropTarget, openForm, preview, SnapButton } from './files.tsx'
import { DEVICE, PHONE, go, link, useIx, useToday } from './store.ts'
import { Call, Card, Empty, fmtDate, fmtMoney, Head, OnlyMe, plural, Status, subtitle, Tile } from './ui.tsx'

/** Whole years between a birth date and today. */
export const ageOf = (dob: string, today: string) => +today.slice(0, 4) - +dob.slice(0, 4) - (today.slice(5) < dob.slice(5) ? 1 : 0)
/** The next date that matters on a record, in words. */
export const nextDate = (ix: Index, r: Rec, today: string) => calendar(ix, today).find(c => c.root.id === r.id && !['done', 'maybe'].includes(calState(c, today)))
/** The one fact worth seeing in a list, per type. */
function info(ix: Index, r: Rec, today: string): ReactNode {
  if (isOver(r)) return null
  const when = (d: string, lead: string) => <span className={d < today ? 'late' : daysBetween(today, d) <= 5 ? 'close' : ''}>{lead} {relative(today, d)}</span>
  switch (r.type) {
    case 'thing': { const w = warrantyOf(r, today); return !w ? null : w.left >= 0 ? `In warranty until ${fmtDate(w.until)}` : 'Out of warranty' }
    case 'vehicle': { const c = nextDate(ix, r, today); return c ? when(c.date, `${c.label.replace('Vehicle insurance', 'Insurance')}`) : null }
    case 'bill': case 'policy': return r.next_due ? <>{when(r.next_due, r.auto_pay ? 'Automatic' : 'Due')}{r.amount != null && !r.varies && <><br /><strong className="num">{fmtMoney(r.amount)}</strong></>}</> : 'No date'
    case 'person': return r.dob ? plural(ageOf(r.dob, today), 'year') : null
    case 'health': return r.follow_up && !r.follow_done ? when(r.follow_up, 'Follow up') : null
    case 'medicine': return r.runs_out ? when(r.runs_out, r.runs_out < today ? 'Ran out' : 'Runs out') : null
    case 'contact': { const n = jobsOf(ix, r.id).length; return n ? plural(n, 'job') : null }
    case 'account': return r.matures ? when(r.matures, OWED.includes(r.kind) ? r.matures < today ? 'Ended' : 'Ends' : r.matures < today ? 'Matured' : 'Matures') : !wantsNominee(r) || r.nominee ? null : 'No nominee noted'
    case 'helper': { const late = unpaidMonths(ix, r, today), off = daysOff(ix, r.id, today.slice(0, 7)); return late.length && r.pay ? <span className="close">Pay due</span> : off ? `${off} off this month` : null }
    default: return null
  }
}
export function Rows({ rs }: { rs: Rec[] }) {
  const ix = useIx(), today = useToday(), flip = useFlip<HTMLUListElement>()
  return <ul className="list" ref={flip}>{rs.map(r => { const sk = MODULES[r.type].statusKey, s = sk && r[sk], usual = r.type !== 'health' && !isOver(r); return <li key={r.id} data-flip={r.id}><a href={link(r)}><Tile t={r.type} /><span className="grow"><strong>{r.title}</strong><small>{subtitle(r)}</small></span><span className="end">{isPrivate(id => ix.byId.get(id), r) && !MODULES[r.type].private && <OnlyMe />}<span className="info">{info(ix, r, today)}</span>{s && !usual && <Status s={s} />}</span><ChevronRight className="go" size={16} aria-hidden /></a>{(r.type === 'contact' || r.type === 'helper') && r.phone && <Call to={r.phone} name={r.title} />}</li> })}</ul>
}

/** What the buttons above a list narrow it by. */
const BY: Partial<Record<RecordType, string>> = { thing: 'room', bill: 'kind', policy: 'kind', account: 'kind', health: 'person', medicine: 'person', contact: 'kind' }
/** Lists that read by what comes first rather than by name. */
const SOONEST: Partial<Record<RecordType, string>> = { bill: 'next_due', policy: 'next_due', medicine: 'runs_out' }
export function ListPage({ type }: { type: RecordType }) {
  const ix = useIx(), today = useToday(), mod = MODULES[type], [q, setQ] = useState(''), [st, setSt] = useState(''), all = ix.byType.get(type) ?? [], by = BY[type]
  const hit = q.trim() ? new Set(search(ix, q, 9999).map(r => r.id)) : null, soon = SOONEST[type], rs = all.filter(r => (!st || r[by!] === st) && (!hit || hit.has(r.id)))
  rs.sort((a, b) => type === 'health' ? String(b.date ?? '').localeCompare(String(a.date ?? '')) : soon ? String(a[soon] ?? '9999').localeCompare(String(b[soon] ?? '9999')) || a.title.localeCompare(b.title) : a.title.localeCompare(b.title))
  const add = () => openForm({ type, initial: st && by ? { [by]: st } : undefined, then: r => go('r/' + r.id) }), now = rs.filter(r => !isOver(r)), over = rs.filter(isOver)
  const name = (v: string) => fieldOf(type, by!)!.type === 'ref' ? ix.byId.get(v)?.title : v, counts = by ? [...new Set(all.map(r => r[by]).filter(Boolean))].map(v => [v as string, name(v), all.filter(r => r[by] === v).length] as const).filter(([, n]) => n).sort((a, b) => a[1]!.localeCompare(b[1]!)) : []
  const month = soon === 'next_due' ? calendar(ix, today).filter(c => c.rec.type === type && soon && !c.done && c.date <= addDays(today, 30) && c.rec.amount && !c.rec.varies && MODULES[type].fields.find(f => f.key === 'next_due')!.cal === c.label).reduce((n, c) => n + c.rec.amount, 0) : 0

  let body: ReactNode
  if (!all.length) body = <Empty action={<button type="button" className="primary" onClick={add}><Plus size={16} aria-hidden />Add {mod.label.toLowerCase()}</button>}>{mod.empty}</Empty>
  else if (!rs.length) body = <Empty>Nothing matches. Clear the search or filter to see everything.</Empty>
  else body = <>{now.length > 0 && <Card><Rows rs={now} /></Card>}{over.length > 0 && <Card title="No longer in use"><Rows rs={over} /></Card>}</>

  return <><Head title={mod.plural} sub={month ? `At least ${fmtMoney(month)} due in the next 30 days` : undefined}>{all.length > 0 && <button type="button" className="primary" onClick={add}><Plus size={16} aria-hidden />Add {mod.label.toLowerCase()}</button>}</Head>
    {all.length > 3 && <div className="filters"><label className="search"><Search size={15} aria-hidden /><input type="search" placeholder={`Search ${mod.plural.toLowerCase()}`} aria-label={`Search ${mod.plural.toLowerCase()}`} value={q} onChange={e => setQ(e.target.value)} /></label>{counts.length > 1 && <div className="chips"><button type="button" className="chip" aria-pressed={!st} onClick={() => setSt('')}>All {all.length}</button>{counts.map(([v, o, n]) => <button type="button" className="chip" key={v} aria-pressed={st === v} onClick={() => setSt(st === v ? '' : v)}>{o} {n}</button>)}</div>}</div>}
    {body}</>
}

export function DocumentsPage() {
  const ix = useIx(), today = useToday(), [q, setQ] = useState(''), [g, setG] = useState(''), all = ix.byType.get('document') ?? [], unsorted = inbox(ix), hit = q.trim() ? new Set(search(ix, q, 9999).map(r => r.id)) : null
  const groupOf = (d: Rec) => Object.entries(DOC_GROUPS).find(([, k]) => k.includes(d.kind))?.[0] ?? 'Not sorted', rest = all.filter(d => !unsorted.includes(d) && (!hit || hit.has(d.id)) && (!g || groupOf(d) === g)), groups = [...Object.keys(DOC_GROUPS), 'Not sorted']
  const line = (d: Rec) => [d.kind !== d.title && d.kind, (d.links ?? []).map((l: string) => ix.byId.get(l)?.title).filter(Boolean).slice(0, 2).join(', '), d.number, d.original_at && `Original: ${d.original_at}`].filter(Boolean).join('\u00a0· ')
  return <><Head title="Documents" sub={all.length ? `${plural(all.length, 'document')} on this ${DEVICE}` : undefined}>{PHONE && <SnapButton label="Take a photo" className="primary" />}<button type="button" onClick={() => openForm({ type: 'document', then: r => go('r/' + r.id) })}><Plus size={16} aria-hidden />Add without a file</button></Head>
    <DropTarget className="big" label="Add files" onFiles={f => void addFiles(f)}><FileUp size={22} aria-hidden /><span><strong>{PHONE ? 'Choose files' : 'Drop files here, or click to choose'}</strong><br />Bills, warranty cards, policies, reports, IDs. Sort them now or later.</span></DropTarget>
    {unsorted.length > 0 && <Card title={`To sort: ${unsorted.length}`}><ul className="rows sort">{unsorted.map(d => <li key={d.id}><DocThumb d={d} /><button type="button" className="linky grow" onClick={() => preview(d)}>{d.title}</button><StatusSelect r={d} /><button type="button" className="quiet" onClick={() => openForm({ type: 'document', rec: d })}>Details</button></li>)}</ul></Card>}
    {all.length > unsorted.length && <div className="filters"><label className="search"><Search size={15} aria-hidden /><input type="search" placeholder="Search name, number, issuer" aria-label="Search documents" value={q} onChange={e => setQ(e.target.value)} /></label><div className="chips"><button type="button" className="chip" aria-pressed={!g} onClick={() => setG('')}>All</button>{groups.filter(x => all.some(d => !unsorted.includes(d) && groupOf(d) === x)).map(x => <button type="button" className="chip" key={x} aria-pressed={g === x} onClick={() => setG(g === x ? '' : x)}>{x}</button>)}</div></div>}
    {(hit || g) && !rest.length && <Empty>Nothing matches. Clear the search or filter to see everything.</Empty>}
    {groups.map(x => { const ds = rest.filter(d => groupOf(d) === x).sort((a, b) => (a.kind ?? '').localeCompare(b.kind ?? '') || a.title.localeCompare(b.title)); return ds.length > 0 && <Card title={x} key={x}><ul className="list">{ds.map(d => <li key={d.id}><a href={link(d)}><DocThumb d={d} /><span className="grow"><strong>{d.title}</strong><small>{line(d)}</small></span><span className="end">{isPrivate(id => ix.byId.get(id), d) && <OnlyMe />}{!d.file && <span className="sub">No file</span>}{d.valid_until && <span className={`info ${d.valid_until < today ? 'late' : ''}`}>{d.valid_until < today ? 'Expired' : 'Valid until'} {fmtDate(d.valid_until)}</span>}</span><ChevronRight className="go" size={16} aria-hidden /></a></li>)}</ul></Card> })}</>
}
const DocThumb = ({ d }: { d: Rec }) => d.file?.mime.startsWith('image/') ? <img className="thumb" src={`/files/${d.id}`} alt="" loading="lazy" /> : <span className="thumb" aria-hidden>{d.file ? (d.file.name.split('.').pop() ?? '').slice(0, 4).toUpperCase() : ''}</span>
