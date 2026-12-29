import { ChevronRight, FileUp, LayoutGrid, List, Plus, Search } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useFlip } from './motion.ts'
import { PACKS } from '../shared/library.ts'
import { calendar, cgpa, evidenceFor, fullTitle, inbox, kidsOf, levelOf, nextStage, packStatus, percent, programmePercent, relative, search, stageScore, type Index } from '../shared/logic.ts'
import { APP_PIPELINE, DOC_GROUPS, fieldOf, MODULES, SKILL_LEVELS, type Rec, type RecordType } from '../shared/schema.ts'
import { Progress, StatusSelect, update } from './detail.tsx'
import { addFiles, DropTarget, openForm, preview } from './files.tsx'
import { Select } from './pick.tsx'
import { DEVICE, PHONE, go, link, useIx, useToday } from './store.ts'
import { Bubbles, Card, Empty, fmtDate, fmtMinutes, fmtMoney, Head, isClosedExam, Meter, plural, Seg, Status, subtitle, Tile } from './ui.tsx'

/** The one fact worth seeing in a list, per type. */
function info(ix: Index, r: Rec, today: string): ReactNode {
  switch (r.type) {
    case 'exam': {
      const s = nextStage(ix, r, today); if (s && !isClosedExam(r)) return `${s.title} ${relative(today, s.date)}`
      const done = kidsOf(ix, r.id, 'stage').map(stageScore).filter(Boolean).at(-1); if (done) return done
      const c = calendar(ix).find(x => x.root.id === r.id && !x.done && x.date >= today); return c ? `${c.label} ${relative(today, c.date)}` : null
    }
    case 'programme': { const g = cgpa(ix, r), p = programmePercent(ix, r); return [g && `CGPA ${g.value.toFixed(2)}`, p && `${p.value}%`].filter(Boolean).join('\u00a0· ') || null }
    case 'mock': { const p = percent(r.marks, r.max_marks); return p != null ? `${r.marks} of ${r.max_marks} · ${p}%` : null }
    case 'certification': return r.expires ? `${r.expires < today ? 'Expired' : 'Expires'} ${fmtDate(r.expires)}` : r.status === 'Earned' ? 'No expiry' : null
    case 'admission': return r.respond_by ? `Respond by ${fmtDate(r.respond_by)}` : null
    case 'course': return r.total ? <span className="inline-meter"><Meter label="Progress" value={r.done ?? 0} max={r.total} />{r.done ?? 0} of {r.total}</span> : null
    case 'session': return r.minutes ? fmtMinutes(r.minutes) : null
    case 'expense': return r.amount != null ? <strong className="num">{fmtMoney(r.amount)}</strong> : null
    case 'application': return r.next_action ? `${r.next_action}${r.next_date ? `, ${relative(today, r.next_date)}` : ''}` : null
    case 'job': return !r.end && r.start && r.start <= today ? 'Current' : null
    case 'pack': { const s = packStatus(ix, r); return `${s.filter(x => x.docs.length).length} of ${s.length} ready` }
    case 'goal': { const k = kidsOf(ix, r.id, 'result'); return k.length ? plural(k.length, 'result') : null }
    case 'contact': return r.referee ? 'Referee' : null
    default: return null
  }
}
export function Rows({ rs }: { rs: Rec[] }) {
  const ix = useIx(), today = useToday(), flip = useFlip<HTMLUListElement>()
  return <ul className="list" ref={flip}>{rs.map(r => { const sk = MODULES[r.type].statusKey; return <li key={r.id} data-flip={r.id}><a href={link(r)}><Tile t={r.type} /><span className="grow"><strong>{r.type === 'exam' ? fullTitle(ix, r) : r.title}</strong><small>{subtitle(r)}</small></span><span className="end"><span className="info">{info(ix, r, today)}</span>{sk && r[sk] && <Status s={r[sk]} />}</span><ChevronRight className="go" size={16} aria-hidden /></a></li> })}</ul>
}

export function ListPage({ type }: { type: RecordType }) {
  const ix = useIx(), today = useToday(), mod = MODULES[type], [q, setQ] = useState(''), [st, setSt] = useState(''), [board, setBoard] = useState(true)
  const all = ix.byType.get(type) ?? [], sk = mod.statusKey, options = sk ? fieldOf(type, sk)!.options ?? [] : []
  const hit = q.trim() ? new Set(search(ix, q, 9999).map(r => r.id)) : null, by = mod.dateKey
  const rs = all.filter(r => (!st || r[sk!] === st) && (!hit || hit.has(r.id))).sort((a, b) => by ? String(b[by] ?? '9999').localeCompare(String(a[by] ?? '9999')) || b.created.localeCompare(a.created) : a.title.localeCompare(b.title))
  const add = () => openForm({ type, then: r => { if (!['session', 'expense', 'journal'].includes(type)) go('r/' + r.id) } })
  const counts = options.map(o => [o, all.filter(r => r[sk!] === o).length] as const).filter(([, n]) => n)
  const total = type === 'expense' ? rs.reduce((n, r) => n + (r.amount ?? 0), 0) : type === 'session' ? rs.reduce((n, r) => n + (r.minutes ?? 0), 0) : 0

  let body: ReactNode
  if (!all.length) body = <Empty action={<button type="button" className="primary" onClick={add}><Plus size={16} aria-hidden />Add {mod.label.toLowerCase()}</button>}>{mod.empty}</Empty>
  else if (!rs.length) body = <Empty>Nothing matches. Clear the search or filter to see everything.</Empty>
  else if (type === 'exam') {
    const open = rs.filter(r => !isClosedExam(r)).sort((a, b) => (nextStage(ix, a, today)?.date ?? '9999').localeCompare(nextStage(ix, b, today)?.date ?? '9999')), past = rs.filter(isClosedExam).sort((a, b) => lastDate(ix, b).localeCompare(lastDate(ix, a)))
    body = <>{open.length > 0 && <Card title="In progress"><Rows rs={open} /></Card>}{past.length > 0 && <Card title="Finished"><Rows rs={past} /></Card>}</>
  } else if (type === 'skill') body = <Skills rs={rs} />
  else if (type === 'course') { const on = rs.filter(r => r.status === 'Active'), rest = rs.filter(r => r.status !== 'Active'); body = <>{on.length > 0 && <Card title="Doing now"><ul className="rows">{on.map(r => <li key={r.id}><div className="grow"><a href={link(r)}><strong>{r.title}</strong></a> <span className="sub">{r.provider}</span><Progress r={r} /></div></li>)}</ul></Card>}{rest.length > 0 && <Card><Rows rs={rest} /></Card>}</> }
  else if (type === 'application' && board && !st) body = <Board rs={rs} />
  else body = <Card><Rows rs={rs} /></Card>

  return <><Head title={mod.plural} sub={total ? type === 'expense' ? `${fmtMoney(total)} in total` : `${fmtMinutes(total)} in total` : undefined}>
      {type === 'application' && all.length > 0 && <Seg label="View" value={board ? 'board' : 'list'} options={[['board', <><LayoutGrid size={15} aria-hidden />Board</>], ['list', <><List size={15} aria-hidden />List</>]]} onPick={v => setBoard(v === 'board')} />}
      {type === 'pack' && <Select value="" label="Start from a common pack" placeholder="Start from a common pack" options={PACKS.map((p, i) => ({ value: String(i), label: p.name }))} onChange={v => { const p = PACKS[+v]; openForm({ type: 'pack', initial: { title: p.name, items: p.items }, then: r => go('r/' + r.id) }) }} />}
      {all.length > 0 && <button type="button" className="primary" onClick={add}><Plus size={16} aria-hidden />Add {mod.label.toLowerCase()}</button>}</Head>
    {all.length > 3 && <div className="filters"><label className="search"><Search size={15} aria-hidden /><input type="search" placeholder={`Search ${mod.plural.toLowerCase()}`} aria-label={`Search ${mod.plural.toLowerCase()}`} value={q} onChange={e => setQ(e.target.value)} /></label>{counts.length > 1 && <div className="chips"><button type="button" className="chip" aria-pressed={!st} onClick={() => setSt('')}>All {all.length}</button>{counts.map(([o, n]) => <button type="button" className="chip" key={o} aria-pressed={st === o} onClick={() => setSt(st === o ? '' : o)}>{o} {n}</button>)}</div>}</div>}
    {body}</>
}
const lastDate = (ix: Index, e: Rec) => kidsOf(ix, e.id, 'stage').map(s => s.date ?? '').sort().at(-1) || e.applied_on || ''

function Skills({ rs }: { rs: Rec[] }) {
  const ix = useIx(), groups = [...new Set(rs.map(r => r.category || ''))].sort((a, b) => +!a - +!b || a.localeCompare(b))
  return <><p className="sub">{SKILL_LEVELS.map(l => l.replace(' ', ': ')).join('\u00a0· ')}</p>{groups.map(g => <Card key={g} title={g || (groups.length > 1 ? 'Other' : undefined)}><ul className="rows skills">{rs.filter(r => (r.category || '') === g).sort((a, b) => levelOf(b) - levelOf(a)).map(r => { const n = evidenceFor(ix, r.id).length; return <li key={r.id}><a className="grow" href={link(r)}><strong>{r.title}</strong></a><span className={n || levelOf(r) < 3 ? 'sub' : 'warn'}>{n ? `Evidence: ${n}` : 'No evidence yet'}</span><Bubbles label={`${r.title} level`} value={levelOf(r)} target={r.target ? SKILL_LEVELS.indexOf(r.target) + 1 : undefined} onPick={x => update(r, { level: SKILL_LEVELS[x - 1] })} /></li> })}</ul></Card>)}</>
}
function Board({ rs }: { rs: Rec[] }) {
  const today = useToday(), ix = useIx(), flip = useFlip<HTMLDivElement>(), [over, setOver] = useState(''), closed = rs.filter(r => r.status && !(APP_PIPELINE as readonly string[]).includes(r.status))
  return <><div className="board" ref={flip}>{APP_PIPELINE.map(s => { const cs = rs.filter(r => (r.status ?? 'Wishlist') === s); return <section key={s} className={over === s ? 'over' : ''} onDragOver={e => { if (e.dataTransfer.types.includes('text/gharbook')) { e.preventDefault(); setOver(s) } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver('') }} onDrop={e => { const id = e.dataTransfer.getData('text/gharbook'); setOver(''); if (!id) return; e.preventDefault(); const r = ix.byId.get(id); if (r && r.status !== s) update(r, { status: s, ...(s === 'Applied' && !r.applied_on ? { applied_on: today } : {}) }) }}>
    <h2>{s} {cs.length > 0 && <span>{cs.length}</span>}</h2>{cs.map(r => <article key={r.id} data-flip={r.id} draggable onDragStart={e => e.dataTransfer.setData('text/gharbook', r.id)}><a href={link(r)}><strong>{r.title}</strong></a><span>{r.company}</span><small className={r.next_date && r.next_date < today ? 'late' : ''}>{info(ix, r, today) ?? (r.applied_on ? `Applied ${fmtDate(r.applied_on)}` : r.deadline ? `Closes ${fmtDate(r.deadline)}` : '')}</small><StatusSelect r={r} /></article>)}</section> })}</div>
    {closed.length > 0 && <Card title="Closed or on hold"><Rows rs={closed} /></Card>}</>
}

export function DocumentsPage() {
  const ix = useIx(), today = useToday(), [q, setQ] = useState(''), [g, setG] = useState(''), all = ix.byType.get('document') ?? [], unsorted = inbox(ix), hit = q.trim() ? new Set(search(ix, q, 9999).map(r => r.id)) : null
  const groupOf = (d: Rec) => Object.entries(DOC_GROUPS).find(([, k]) => k.includes(d.kind))?.[0] ?? 'Not sorted', rest = all.filter(d => !unsorted.includes(d) && (!hit || hit.has(d.id)) && (!g || groupOf(d) === g)), groups = [...Object.keys(DOC_GROUPS), 'Not sorted']
  return <><Head title="Documents" sub={all.length ? `${plural(all.length, 'document')} on this ${DEVICE}` : undefined}><button type="button" onClick={() => openForm({ type: 'document', then: r => go('r/' + r.id) })}><Plus size={16} aria-hidden />Add without a file</button></Head>
    <DropTarget className="big" label="Add files" onFiles={f => void addFiles(f)}><FileUp size={22} aria-hidden /><span><strong>{PHONE ? 'Choose files' : 'Drop files here, or click to choose'}</strong><br />Admit cards, marksheets, certificates, letters, IDs. Sort them now or later.</span></DropTarget>
    {unsorted.length > 0 && <Card title={`To sort: ${unsorted.length}`}><ul className="rows sort">{unsorted.map(d => <li key={d.id}><button type="button" className="linky grow" onClick={() => preview(d)}>{d.title}</button><StatusSelect r={d} /><button type="button" className="quiet" onClick={() => openForm({ type: 'document', rec: d })}>Details</button></li>)}</ul></Card>}
    {all.length > unsorted.length && <div className="filters"><label className="search"><Search size={15} aria-hidden /><input type="search" placeholder="Search name, number, issuer" aria-label="Search documents" value={q} onChange={e => setQ(e.target.value)} /></label><div className="chips"><button type="button" className="chip" aria-pressed={!g} onClick={() => setG('')}>All</button>{groups.filter(x => all.some(d => !unsorted.includes(d) && groupOf(d) === x)).map(x => <button type="button" className="chip" key={x} aria-pressed={g === x} onClick={() => setG(g === x ? '' : x)}>{x}</button>)}</div></div>}
    {groups.map(x => { const ds = rest.filter(d => groupOf(d) === x).sort((a, b) => (a.kind ?? '').localeCompare(b.kind ?? '') || a.title.localeCompare(b.title)); return ds.length > 0 && <Card title={x} key={x}><ul className="list">{ds.map(d => <li key={d.id}><a href={link(d)}><DocThumb d={d} /><span className="grow"><strong>{d.title}</strong><small>{[d.kind !== d.title && d.kind, d.issuer, d.number, d.original_at && `Original: ${d.original_at}`].filter(Boolean).join('\u00a0· ')}</small></span><span className="end">{!d.file && <span className="sub">No file</span>}{d.valid_until && <span className={`info ${d.valid_until < today ? 'late' : ''}`}>{d.valid_until < today ? 'Expired' : 'Valid until'} {fmtDate(d.valid_until)}</span>}</span><ChevronRight className="go" size={16} aria-hidden /></a></li>)}</ul></Card> })}</>
}
const DocThumb = ({ d }: { d: Rec }) => d.file?.mime.startsWith('image/') ? <img className="thumb" src={`/files/${d.id}`} alt="" loading="lazy" /> : <span className="thumb" aria-hidden>{d.file ? (d.file.name.split('.').pop() ?? '').slice(0, 4).toUpperCase() : ''}</span>
