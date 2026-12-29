import { ArrowLeft, Building2, CalendarPlus, ExternalLink, Pencil, Plus, Table2, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CHECKED, EXAMS, FORMULAS } from '../shared/library.ts'
import { backlogs, cgpa, docsOf, evidenceFor, fullTitle, kidsOf, levelOf, packStatus, percent, programmePercent, refsTo, relative, rootOf, sgpa, stageScore } from '../shared/logic.ts'
import { fieldOf, MODULES, SKILL_LEVELS, STAGE_STATUS, type Rec, type RecordType } from '../shared/schema.ts'
import { addFiles, DropTarget, FileView, openForm, preview, ReplaceFile, Slots } from './files.tsx'
import { Grid } from './form.tsx'
import { Line } from './charts.tsx'
import { celebrate, useFlip } from './motion.ts'
import { askDiscard, attempt, go, historyOf, link, remove, save, useApp, useIx, useToday, type HistoryRow } from './store.ts'
import { optionsOf, Select } from './pick.tsx'
import { TopicList } from './syllabus.tsx'
import { Bubbles, Card, Copyable, Dialog, Empty, fmtDate, fmtDay, fmtMoney, fmtTime, Head, Meter, plural, RecChip, Status, subtitle, Tile, tone, Value, weekday } from './ui.tsx'

export const update = (r: Rec, data: Record<string, unknown>) => void attempt(save([{ op: 'update', id: r.id, data }]).then(() => {
  const k = MODULES[r.type].statusKey, next = k && data[k]
  if ((typeof next === 'string' && next !== r[k!] && tone(next) === 'good') || (data.done === true && !r.done)) celebrate()
}))
export function StatusSelect({ r, k = MODULES[r.type].statusKey! }: { r: Rec; k?: string }) {
  const f = fieldOf(r.type, k)!
  return <Select className="status-select" label={f.label} value={r[k] ?? ''} options={optionsOf(f)} dots={k === 'status'} placeholder={`Set ${f.label.toLowerCase()}`} empty={`No ${f.label.toLowerCase()}`} onChange={v => update(r, { [k]: v || null })} />
}
const Edit = ({ r }: { r: Rec }) => <><button type="button" className="icon" aria-label={`Edit ${r.title}`} title="Edit" onClick={() => openForm({ type: r.type, rec: r })}><Pencil size={15} /></button><button type="button" className="icon" aria-label={`Delete ${r.title}`} title="Move to trash" onClick={() => void remove(r)}><Trash2 size={15} /></button></>
const Fact = ({ label, children, full }: { label: string; children: ReactNode; full?: boolean }) => children ? <div className={full ? 'full' : undefined}><dt>{label}</dt><dd>{children}</dd></div> : null

export function DetailPage({ id }: { id: string }) {
  const ix = useIx(), { records } = useApp(), r = ix.byId.get(id)
  if (!r) { const gone = records.find(x => x.id === id); return <><Head title={gone ? gone.title : 'Not found'} /><Empty action={<a className="btn" href={gone ? '#/trash' : '#/'}>{gone ? 'Open trash' : 'Go to Today'}</a>}>{gone ? 'This record is in the trash.' : 'This record no longer exists.'}</Empty></> }
  // Scores, dates and similar parts have no page of their own.
  const root = rootOf(ix, r); if (root !== r) return <DetailPage id={root.id} />
  return <Detail key={r.id} r={r} />
}
function Detail({ r }: { r: Rec }) {
  const mod = MODULES[r.type], list = r.type === 'resume' ? 'resume' : `list/${r.type}`
  const skip = new Set(['title', mod.statusKey, 'links', 'items', 'hidden', ...(r.type === 'topic' ? ['ease', 'interval', 'reps', 'due'] : []), ...(r.type === 'programme' ? ['cgpa', 'formula_mul', 'formula_add', 'formula_source'] : [])])
  const fields = mod.fields.filter(f => !skip.has(f.key) && r[f.key] != null && !(Array.isArray(r[f.key]) && !r[f.key].length)), long = ['long', 'lines']
  const slots = r.type === 'exam' ? <ExamSlots r={r} /> : mod.slots ? <Card title="Papers"><Slots rec={r} slots={mod.slots} /></Card> : r.type !== 'document' && r.type !== 'pack' && r.type !== 'topic' ? <Card title="Files"><Slots rec={r} slots={[]} /></Card> : null
  return <>
    <a className="back" href={link(list)}><ArrowLeft size={14} aria-hidden /> {mod.plural}</a>
    <Head title={fullTitleOf(r)} tile={<Tile t={r.type} className="record-tile" />} sub={[mod.label, subtitle(r)].filter(Boolean).join('\u00a0· ')}>
      {mod.statusKey && !['skill', 'document'].includes(r.type) && <StatusSelect r={r} />}
      <button type="button" onClick={() => openForm({ type: r.type, rec: r })}><Pencil size={15} aria-hidden />Edit</button>
      <button type="button" className="icon" aria-label="Move to trash" title="Move to trash" onClick={() => void remove(r, () => go(list))}><Trash2 size={16} /></button>
    </Head>
    <div className="detail"><div className="main">
      <Special r={r} />
      {fields.length > 0 && <Card title="Details"><dl className="facts">{fields.filter(f => !long.includes(f.type)).map(f => <Fact key={f.key} label={f.label}><Value f={f} v={r[f.key]} /></Fact>)}</dl>{fields.filter(f => long.includes(f.type)).map(f => <div className="longfact" key={f.key}><h3>{f.label}</h3><Value f={f} v={r[f.key]} /></div>)}</Card>}
    </div><aside>
      {slots}
      {MODULES.keydate.parents!.includes(r.type) && <KeyDates r={r} />}
      {r.type === 'exam' && <Library r={r} />}
      <Linked r={r} />
      <History r={r} />
    </aside></div>
  </>
}
const fullTitleOf = (r: Rec) => r.type === 'exam' ? [r.title, r.session].filter(Boolean).join(' ') : r.title

function Special({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday()
  switch (r.type) {
    case 'exam': return <><Stages r={r} /><Mocks r={r} /><TopicList exam={r} /></>
    case 'programme': return <Programme r={r} />
    case 'course': return <><Card title="Progress"><Progress r={r} /></Card><TopicList course={r} /></>
    case 'skill': { const ev = evidenceFor(ix, r.id); return <Card title="Level"><div className="skillhead"><Bubbles value={levelOf(r)} target={r.target ? SKILL_LEVELS.indexOf(r.target) + 1 : undefined} label="Level" onPick={n => update(r, { level: SKILL_LEVELS[n - 1] })} /><p>{r.level ? r.level.slice(2) : 'Pick the level that describes your normal work today.'}</p></div>
      {levelOf(r) >= 3 && !ev.length && <p className="note">Nothing here shows this level yet. Open a project, job or certificate and add this skill to it.</p>}{ev.length > 0 && <><h3>Evidence</h3><span className="chips">{ev.map(e => <RecChip key={e.id} r={e} />)}</span></>}</Card> }
    case 'goal': return <Children r={r} type="result" grid render={k => { const st = k.start ?? 0; return <div className="kr"><strong>{k.title}</strong><Meter label={k.title} value={Math.abs((k.current ?? st) - st)} max={Math.abs((k.target ?? 0) - st)} /><span className="num">{k.current ?? st} of {k.target ?? '?'} {k.unit}</span></div> }} />
    case 'application': { const accepted = kidsOf(ix, r.id, 'offer').find(o => o.status === 'Accepted'), has = (ix.byType.get('job') ?? []).some(j => j.company === r.company && j.title === (accepted?.title ?? r.title)); return <>
      {(accepted || r.status === 'Joined') && !has && <p className="note">Got this job? <button type="button" className="linky" onClick={() => openForm({ type: 'job', initial: { title: accepted?.title ?? r.title, company: r.company, location: r.location, start: accepted?.joining, notice_days: accepted?.notice_days, kind: ['Full-time', 'Internship', 'Apprenticeship', 'Contract', 'Part-time'].includes(r.kind) ? r.kind : undefined }, then: j => { update(r, { status: 'Joined' }); go('r/' + j.id) } })}><Building2 size={14} aria-hidden /> Add it to work history</button></p>}
      <Children r={r} type="interview" render={k => <><strong>{k.title}</strong><Status s={k.result} /><p className="sub">{[k.kind, k.when && `${fmtDate(k.when)}, ${fmtTime(k.when.slice(11))}`, k.with].filter(Boolean).join('\u00a0· ')}</p>{k.questions && <p className="prewrap">{k.questions}</p>}{k.feedback && <p className="prewrap sub">{k.feedback}</p>}</>} />
      <Children r={r} type="offer" render={k => <><strong>{k.title}</strong><Status s={k.status} /><dl className="facts tight">{k.ctc != null && <Fact label="CTC per year">{fmtMoney(k.ctc)}</Fact>}{k.fixed != null && <Fact label="Fixed per year">{fmtMoney(k.fixed)}</Fact>}{k.variable != null && <Fact label="Variable">{fmtMoney(k.variable)}</Fact>}{k.bonus != null && <Fact label="Joining bonus">{fmtMoney(k.bonus)}</Fact>}<Fact label="Respond by">{fmtDate(k.respond_by)}</Fact><Fact label="Joining">{fmtDate(k.joining)}</Fact>{k.notice_days != null && <Fact label="Notice">{plural(k.notice_days, 'day')}</Fact>}{k.bond_months > 0 && <Fact label="Bond" full>{plural(k.bond_months, 'month')}{k.bond_amount ? `, ${fmtMoney(k.bond_amount)}` : ''}</Fact>}</dl></>} /></> }
    case 'job': return <><Children r={r} type="pay" render={k => <><strong>{k.title}</strong><span className="sub">{fmtDate(k.from)}</span><dl className="facts tight">{k.ctc != null && <Fact label="CTC per year">{fmtMoney(k.ctc)}</Fact>}{k.fixed != null && <Fact label="Fixed per year">{fmtMoney(k.fixed)}</Fact>}{k.in_hand != null && <Fact label="In hand per month" full>{fmtMoney(k.in_hand)}</Fact>}</dl></>} /><Children r={r} type="role" render={k => <><strong>{k.title}</strong><span className="sub">{[fmtDate(k.start), fmtDate(k.end)].filter(Boolean).join(' to ')}</span>{k.summary && <p className="prewrap">{k.summary}</p>}</>} /></>
    case 'document': return <Card title="File" action={r.file && <ReplaceFile d={r} />}><FileView d={r} />{(r.links ?? []).some((l: string) => ix.byId.has(l)) && <><h3>Belongs to</h3><span className="chips">{r.links.map((l: string) => ix.byId.get(l)).filter(Boolean).map((x: Rec) => <a className="chip" key={x.id} href={link(rootOf(ix, x))}>{fullTitle(ix, x)}</a>)}</span></>}</Card>
    case 'pack': { const st = packStatus(ix, r), have = st.filter(s => s.docs.length).length; return <Card title={`${have} of ${st.length} ready`} action={<button type="button" onClick={() => openForm({ type: 'pack', rec: r })}><Pencil size={15} aria-hidden />Change list</button>}>
      {st.length ? <ul className="packlist">{st.map(s => <li key={s.kind} className={s.docs.length ? 'on' : ''}><span className="omr" aria-hidden><span className={s.docs.length ? 'on' : ''}>{s.docs.length || ''}</span></span><span>{s.kind}</span>{s.docs.length ? <span className="chips">{s.docs.map(d => <button type="button" className="chip" key={d.id} onClick={() => preview(d)}>{d.title}</button>)}</span> : <PackAdd kind={s.kind} exam={r.exam} />}</li>)}</ul> : <Empty>Choose the documents this pack needs.</Empty>}</Card> }
    case 'topic': return <TopicList only={r} />
    case 'mock': { const p = percent(r.marks, r.max_marks); return p != null ? <Card title="Score"><p className="big">{r.marks} <small>of {r.max_marks}</small></p><p className="sub">{p}%{r.attempted && r.correct != null ? ` · ${percent(r.correct, r.attempted)}% of attempted questions were correct` : ''}</p></Card> : null }
    case 'certification': return r.expires && r.status !== 'Lapsed' ? <p className={`note ${r.expires < today ? 'bad' : ''}`}>{r.expires < today ? 'Expired' : 'Expires'} {relative(today, r.expires)}, on {fmtDate(r.expires)}.{r.credits_needed ? ` ${r.credits_earned ?? 0} of ${r.credits_needed} renewal credits earned.` : ''}</p> : null
    default: return null
  }
}
const PackAdd = ({ kind, exam }: { kind: string; exam?: string }) => <DropTarget className="linky" label={`Add ${kind}`} onFiles={f => void addFiles(f, { kind, links: exam ? [exam] : [] })}>Add file</DropTarget>

function Children({ r, type, render, grid }: { r: Rec; type: RecordType; render: (k: Rec) => ReactNode; grid?: boolean }) {
  const kids = kidsOf(useIx(), r.id, type), flip = useFlip<HTMLUListElement>(), mod = MODULES[type], [edit, setEdit] = useState(false)
  return <Card title={mod.plural} action={!edit && <button type="button" onClick={() => grid ? setEdit(true) : openForm({ type, parent: r.id })}><Plus size={15} aria-hidden />Add</button>}>
    {edit ? <Grid type={type} parent={r.id} rows={kids} onClose={() => setEdit(false)} /> : kids.length ? <ul className="rows" ref={flip}>{kids.map(k => <li key={k.id} data-flip={k.id}><div className="grow">{render(k)}</div><Edit r={k} /></li>)}</ul> : <p className="sub">None yet.</p>}
  </Card>
}

// Exams -------------------------------------------------------------------------------------------
export function TicketCard({ s }: { s: Rec }) {
  const ix = useIx(), today = useToday(), result = stageScore(s), scores = kidsOf(ix, s.id, 'score'), ranked = scores.some(x => x.percentile != null), [edit, setEdit] = useState(false), past = s.date && s.date < today
  return <article className={`ticket ${past ? 'past' : ''}`}>
    <div className="stub">{s.date ? <><span>{weekday(s.date)}</span><b>{+s.date.slice(8)}</b><span>{fmtDate(s.date).replace(/^\d+\s/, '')}</span>{!past && <em>{relative(today, s.date)}</em>}</> : <><b className="tba">?</b><span>Date not set</span></>}</div>
    <div className="ticket-body">
      <div className="ticket-head"><h3>{s.title}</h3><Select className="status-select" label={`${s.title} status`} value={s.status ?? ''} options={STAGE_STATUS} dots placeholder="Set status" empty="No status" onChange={v => update(s, { status: v || null })} /><Edit r={s} /></div>
      <dl className="facts tight">
        <Fact label="Roll number">{s.roll_no && <Copyable text={s.roll_no} />}</Fact>
        <Fact label="Report by">{fmtTime(s.reporting_time)}</Fact><Fact label="Gate closes">{fmtTime(s.gate_close)}</Fact><Fact label="Starts">{fmtTime(s.start_time)}</Fact><Fact label="Shift">{s.shift}</Fact>
        <Fact label="Counts towards" full>{s.counts}</Fact><Fact label="Centre" full>{[s.centre, s.city].filter(Boolean).join(', ')}</Fact>
      </dl>
      {result && <p className="score">{result}{s.cutoff != null && <span className="sub">{'\u00a0· '}cutoff&nbsp;{s.cutoff}</span>}{percent(s.marks, s.max_marks) != null && <span className="sub">{'\u00a0· '}{percent(s.marks, s.max_marks)}%</span>}</p>}
      {edit ? <Grid type="score" parent={s.id} rows={scores} onClose={() => setEdit(false)} /> : <>
        {scores.length > 0 && <table className="data"><thead><tr><th>Subject</th><th className="r">Marks</th><th className="r">Out of</th>{ranked && <th className="r">Percentile</th>}</tr></thead><tbody>{scores.map(x => <tr key={x.id}><td>{x.title}</td><td className="r num">{x.marks ?? x.grade ?? ''}</td><td className="r num">{x.max_marks ?? ''}</td>{ranked && <td className="r num">{x.percentile ?? ''}</td>}</tr>)}</tbody></table>}
        {s.notes && <p className="prewrap sub">{s.notes}</p>}
        <div className="ticket-foot"><button type="button" className="quiet" onClick={() => openForm({ type: 'stage', rec: s })}><Pencil size={14} aria-hidden />{result ? 'Edit details' : past ? 'Enter result' : s.roll_no ? 'Edit details' : 'Enter admit card details'}</button><button type="button" className="quiet" onClick={() => setEdit(true)}><Table2 size={14} aria-hidden />{scores.length ? 'Edit subject scores' : 'Add subject scores'}</button></div></>}
      <Slots rec={s} slots={past || !['Upcoming', undefined].includes(s.status) ? ['Admit card', 'Scorecard / result', 'Response sheet'] : ['Admit card']} />
    </div>
  </article>
}
export function TicketDocs({ s }: { s: Rec }) {
  const ix = useIx(), only = kidsOf(ix, s.parent!, 'stage').length === 1, card = [...docsOf(ix, s.id), ...(only ? docsOf(ix, s.parent!) : [])].find(d => d.kind === 'Admit card')
  return <div className="slots">{card ? <button type="button" className="slot full" onClick={() => preview(card)}>Open admit card</button> : <DropTarget className="slot" label="Attach admit card" onFiles={f => void addFiles(f, { kind: 'Admit card', links: [s.id] })}><Plus size={15} aria-hidden /><span>Admit card</span></DropTarget>}</div>
}
function Stages({ r }: { r: Rec }) {
  const st = kidsOf(useIx(), r.id, 'stage')
  return <section className="stack"><div className="section-head"><h2>{st.length > 1 ? 'Stages' : 'Exam day and result'}</h2><button type="button" onClick={() => openForm({ type: 'stage', parent: r.id, initial: { order: st.length + 1, status: 'Upcoming', title: st.length ? '' : 'Exam' } })}><Plus size={15} aria-hidden />Add stage</button></div>
    {st.length ? st.map(s => <TicketCard key={s.id} s={s} />) : <Empty>Add a stage to record its date, roll number, centre and result. Exams with prelims and mains need one for each.</Empty>}</section>
}
const ExamSlots = ({ r }: { r: Rec }) => { const st = kidsOf(useIx(), r.id, 'stage').length; return <Card title="Papers"><Slots rec={r} slots={st ? ['Application form', 'Fee receipt', 'Notification / brochure'] : MODULES.exam.slots!} /></Card> }
function Mocks({ r }: { r: Rec }) {
  const ms = refsTo(useIx(), r.id, 'mock').filter(m => percent(m.marks, m.max_marks) != null && m.date).sort((a, b) => a.date.localeCompare(b.date))
  return <Card title="Mock tests" action={<button type="button" onClick={() => openForm({ type: 'mock', initial: { exam: r.id, max_marks: ms.at(-1)?.max_marks } })}><Plus size={15} aria-hidden />Add</button>}>
    {ms.length ? <Line title="Score in percent" head={['Date', 'Score']} max={100} points={ms.map(m => ({ label: fmtDate(m.date), value: percent(m.marks, m.max_marks)!, note: m.title }))} format={n => `${n}%`} /> : <p className="sub">Log mock tests here to see whether you are improving.</p>}</Card>
}
function Library({ r }: { r: Rec }) {
  const t = EXAMS.find(e => r.title.toLowerCase().startsWith(e.name.toLowerCase()))
  if (!t || (!t.validity && !t.tips)) return null
  return <Card title="Good to know"><ul className="lines">{t.validity && <li>{t.validity}</li>}{t.tips?.map(x => <li key={x}>{x}</li>)}</ul><p className="sub">{t.basis === 'read' ? <>Checked {fmtDate(CHECKED)}. Rules change each year. {t.source && <a href={t.source} target="_blank" rel="noreferrer noopener">Source <ExternalLink size={12} aria-hidden /></a>}</> : 'Not confirmed on an official page. Check the notification.'}</p></Card>
}
function KeyDates({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday(), flip = useFlip<HTMLUListElement>(), ds = kidsOf(ix, r.id, 'keydate'), [edit, setEdit] = useState(false), set = ds.filter(d => d.date).sort((a, b) => a.date.localeCompare(b.date)), tba = ds.filter(d => !d.date)
  const changed = useRef(false)
  return <Card title="Dates" action={<button type="button" onClick={() => { changed.current = false; setEdit(true) }}><CalendarPlus size={15} aria-hidden />{ds.length ? 'Edit' : 'Add'}</button>}>
    {set.length > 0 && <ul className="dates" ref={flip}>{set.map(d => <li key={d.id} data-flip={d.id} className={d.done ? 'done' : (d.end ?? d.date) < today ? 'late' : ''}><label className="check"><input type="checkbox" checked={!!d.done} onChange={e => update(d, { done: e.target.checked })} /><span><i>{d.title}</i>{d.tentative && <small>Tentative</small>}</span></label><time>{fmtDate(d.date)}{d.end ? ` to ${fmtDate(d.end)}` : ''}</time></li>)}</ul>}
    {tba.length > 0 && <p className="sub">Not announced yet: {tba.map(d => d.title.toLowerCase()).join(', ')}.</p>}{!ds.length && <p className="sub">Deadlines you add here show on Today and the calendar.</p>}
    {edit && <Dialog title={`Dates for ${r.title}`} wide onClose={() => setEdit(false)} guard={() => !changed.current || askDiscard()}><div className="dialog-body"><Grid type="keydate" parent={r.id} rows={[...set, ...tba]} changed={changed} onClose={() => setEdit(false)} /></div></Dialog>}
  </Card>
}

// Education ---------------------------------------------------------------------------------------
function Programme({ r }: { r: Rec }) {
  const ix = useIx(), g = cgpa(ix, r), pc = programmePercent(ix, r), terms = kidsOf(ix, r.id, 'term'), bl = backlogs(ix, r), pts = terms.map(t => ({ t, g: sgpa(ix, t) })).filter(x => x.g)
  const how = g && { printed: 'As printed on your marksheet', credits: `Weighted by credits over ${plural(g.terms, 'term')}`, average: 'Plain average, because some terms have no credits. Add credits for the correct figure.' }[g.how]
  return <>
    {(g || pc) && <Card><div className="gpa">{g && <div><p className="big">{g.value.toFixed(2)}{r.cgpa_scale && <small> of {r.cgpa_scale}</small>}</p><p className="sub">CGPA. {how}</p></div>}{pc && <div><p className="big">{pc.value}%</p><p className="sub">{pc.how === 'printed' ? 'As printed' : `Converted: CGPA × ${r.formula_mul}${r.formula_add ? (r.formula_add > 0 ? ' + ' : ' - ') + Math.abs(r.formula_add) : ''}${r.formula_source ? `. ${r.formula_source}` : ''}`}</p></div>}{bl.length > 0 && <div><p className="big">{bl.length}</p><p className="sub">{bl.length === 1 ? 'Backlog' : 'Backlogs'}: {bl.map(b => b.title).join(', ')}</p></div>}</div>
      {g && !pc && <p className="note">There is no universal CGPA to percentage rule. If your university publishes one, pick it: <Select value="" label="Conversion formula" placeholder="Choose a formula" options={FORMULAS.map((f, i) => ({ value: String(i), label: f.name }))} onChange={v => { const f = FORMULAS[+v]; update(r, { formula_mul: f.mul, formula_add: f.add, formula_source: f.source }) }} /> or <button type="button" className="linky" onClick={() => openForm({ type: 'programme', rec: r })}>enter your own</button>.</p>}</Card>}
    <section className="stack"><div className="section-head"><h2>Terms and subjects</h2><button type="button" onClick={() => openForm({ type: 'term', parent: r.id, initial: { order: terms.length + 1, title: ['Class X', 'Class XII'].includes(r.level) ? 'Board exam' : `Semester ${terms.length + 1}` } })}><Plus size={15} aria-hidden />Add term</button></div>
      {terms.length ? terms.map(t => <Term key={t.id} t={t} p={r} />) : <Empty>Add a term, then enter its subjects in one grid. You can paste them from a spreadsheet.</Empty>}</section>
    {pts.length > 1 && <Card><Line title="SGPA by term" head={['Term', 'SGPA']} max={r.cgpa_scale ?? 10} points={pts.map(x => ({ label: x.t.title, value: x.g!.value }))} format={n => String(n)} /></Card>}
  </>
}
function Term({ t, p }: { t: Rec; p: Rec }) {
  const ix = useIx(), subs = kidsOf(ix, t.id, 'subject'), g = sgpa(ix, t), [edit, setEdit] = useState(false), school = ['Class X', 'Class XII'].includes(p.level)
  const total = subs.map(marksOf).filter(m => m.got != null && m.max), pc = total.length ? percent(total.reduce((n, m) => n + m.got!, 0), total.reduce((n, m) => n + m.max!, 0)) : null
  return <Card title={<>{t.title}{t.exam_month && <small> {fmtDate(t.exam_month)}</small>}</>} action={<div className="row">{g && <span className="score">SGPA {g.value.toFixed(2)}{g.how === 'subjects' && <small className="sub"> worked out</small>}</span>}{!g && pc != null && <span className="score">{pc}%</span>}<Edit r={t} /></div>}>
    {!edit && !!g?.skipped && <p className="note">{plural(g.skipped, 'subject')} not counted in this SGPA: credits or grade points are missing.</p>}
    {edit ? <Grid type="subject" parent={t.id} rows={subs} keys={school ? ['title', 'code', 'internal', 'external', 'max_marks', 'grade', 'status'] : undefined} onClose={() => setEdit(false)} /> : subs.length ? <div className="scroll"><table className="data"><thead><tr><th>Subject</th><th className="spare">Code</th><th className="r spare">Credits</th><th className="r">Marks</th><th>Grade</th><th className="r spare">Points</th><th>Result</th></tr></thead><tbody>{subs.map(s => { const m = marksOf(s); return <tr key={s.id}><td>{s.title}<small className="extra">{[s.code, s.credits != null && plural(s.credits, 'credit')].filter(Boolean).join('\u00a0· ')}</small></td><td className="mono spare">{s.code}</td><td className="r num spare">{s.credits}</td><td className="r num">{m.got != null ? `${m.got}${m.max ? ` / ${m.max}` : ''}` : ''}</td><td>{s.grade}{s.grade_point != null && <small className="extra">{plural(s.grade_point, 'point')}</small>}</td><td className="r num spare">{s.grade_point}</td><td><Status s={s.status} /></td></tr> })}</tbody></table></div> : <p className="sub">No subjects yet.</p>}
    {!edit && <div className="ticket-foot"><button type="button" className="quiet" onClick={() => setEdit(true)}><Table2 size={14} aria-hidden />{subs.length ? 'Edit subjects' : 'Enter subjects'}</button></div>}
    <Slots rec={t} slots={['Semester marksheet'].filter(() => !school)} />
  </Card>
}
const marksOf = (s: Rec) => ({ got: s.internal == null && s.external == null ? null : (s.internal ?? 0) + (s.external ?? 0) as number | null, max: s.max_marks as number | undefined })

export function Progress({ r }: { r: Rec }) {
  if (!r.total) return <p className="sub">Edit this and set a total number of {r.unit || (r.kind === 'Book' ? 'pages' : 'lessons')} to track progress.</p>
  const step = (n: number) => { const done = Math.max(0, Math.min(r.total, (r.done ?? 0) + n)); update(r, { done, ...(done === r.total ? { status: 'Completed' } : r.status === 'Wishlist' || !r.status ? { status: 'Active' } : {}) }) }
  return <div className="progress"><Meter label="Progress" value={r.done ?? 0} max={r.total} /><span className="num">{r.done ?? 0} of {r.total} {r.unit}</span><button type="button" onClick={() => step(-1)} aria-label="One less" disabled={!r.done}>-1</button><button type="button" onClick={() => step(1)} aria-label="One more" disabled={(r.done ?? 0) >= r.total}>+1</button></div>
}

// Everything else that points here ----------------------------------------------------------------
const OFFER: Partial<Record<RecordType, [RecordType, string][]>> = {
  exam: [['admission', 'exam'], ['session', 'exam'], ['pack', 'exam']], course: [['session', 'course']], contact: [], project: [['journal', 'project']], job: [['journal', 'job']],
}
function Linked({ r }: { r: Rec }) {
  const ix = useIx(), hide: RecordType[] = r.type === 'exam' ? ['document', 'mock', 'topic'] : r.type === 'course' ? ['document', 'topic'] : ['document']
  const back = refsTo(ix, r.id).filter(x => !hide.includes(x.type)), offers = OFFER[r.type] ?? [], [all, setAll] = useState(false)
  // Ten study sessions called Reading need their dates to be told apart, and a year of them should not fill the page.
  const names = new Map<string, number>(); for (const b of back) names.set(b.title, (names.get(b.title) ?? 0) + 1)
  const shown = all || back.length <= 9 ? back : [...back].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))).slice(0, 8)
  if (!back.length && !offers.length) return null
  return <Card title="Linked records">{back.length > 0 && <span className="chips">{shown.map(b => { const root = rootOf(ix, b); return root === b ? <RecChip key={b.id} r={b} dated={names.get(b.title)! > 1} /> : <a key={b.id} className="chip" href={link(root)}>{fullTitle(ix, b)}</a> })}</span>}{shown.length < back.length && <button type="button" className="linky" onClick={() => setAll(true)}>Show all {back.length}</button>}
    {offers.length > 0 && <div className="row wrap">{offers.map(([t, k]) => <button type="button" className="quiet" key={t} onClick={() => openForm({ type: t, initial: { [k]: r.id } })}><Plus size={14} aria-hidden />{MODULES[t].label}</button>)}<button type="button" className="quiet" onClick={() => openForm({ type: 'expense', initial: { links: [r.id] } })}><Plus size={14} aria-hidden />Expense</button></div>}</Card>
}
function History({ r }: { r: Rec }) {
  const [h, setH] = useState<HistoryRow[] | null>(null), [open, setOpen] = useState(false)
  useEffect(() => { if (open) historyOf(r.id).then(setH, () => setH([])) }, [open, r.updated])
  const say = (v: unknown, k: string) => { const f = fieldOf(r.type, k); return v == null || v === '' ? 'empty' : f?.type === 'ref' || f?.type === 'refs' ? 'linked records' : f?.type === 'date' ? fmtDate(String(v)) : Array.isArray(v) ? v.join(', ') : String(v).slice(0, 80) }
  return <details className="card history" onToggle={e => setOpen(e.currentTarget.open)}><summary>Changes</summary>{h && (h.length ? <ul>{h.map((x, i) => <li key={i}><time>{fmtDay(x.at)}</time> {fieldOf(r.type, x.field)?.label ?? 'File'}: {say(x.from, x.field)} to {say(x.to, x.field)}</li>)}</ul> : <p className="sub">Nothing changed since it was added.</p>)}</details>
}
