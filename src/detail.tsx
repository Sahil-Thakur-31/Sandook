import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { calendar, calState, CAL_STATES, daysBetween, docsOf, finish, finishOf, fullTitle, isOver, isPrivate, jobsOf, kidsOf, kmLeft, lastFixer, paymentsOf, refsTo, relative, rootOf, servicesOf, spentOn, unpaid, warrantyOf } from '../shared/logic.ts'
import { fieldOf, MODULES, OWED, type Rec, type RecordType } from '../shared/schema.ts'
import { FinishButton } from './act.tsx'
import { addFiles, DocTile, DropTarget, FileView, openAct, openForm, ReplaceFile, Slots } from './files.tsx'
import { ageOf, Rows } from './lists.tsx'
import { Bars } from './charts.tsx'
import { Refused } from './complain.tsx'
import { Helper } from './helper.tsx'
import { useFlip } from './motion.ts'
import { attempt, go, historyOf, link, remove, save, useApp, useIx, useToday, type HistoryRow } from './store.ts'
import { optionsOf, Select } from './pick.tsx'
import { Call, Card, Copyable, Empty, fmtDate, fmtDay, fmtKm, fmtMoney, Head, OnlyMe, plural, RecChip, Ring, Status, subtitle, Tile, Value } from './ui.tsx'

export const update = (r: Rec, data: Record<string, unknown>) => void attempt(save([{ op: 'update', id: r.id, data }]))
export function StatusSelect({ r, k = MODULES[r.type].statusKey! }: { r: Rec; k?: string }) {
  const f = fieldOf(r.type, k)!
  return <Select className="status-select" label={f.label} value={r[k] ?? ''} options={optionsOf(f)} dots={k === 'status'} placeholder={`Set ${f.label.toLowerCase()}`} empty={`No ${f.label.toLowerCase()}`} onChange={v => update(r, { [k]: v || null })} />
}
export const Edit = ({ r }: { r: Rec }) => <span className="edits"><button type="button" className="icon" aria-label={`Edit ${r.title}`} title="Edit" onClick={() => openForm({ type: r.type, rec: r })}><Pencil size={15} /></button><button type="button" className="icon" aria-label={`Delete ${r.title}`} title="Move to trash" onClick={() => void remove(r)}><Trash2 size={15} /></button></span>
const Fact = ({ label, children, full }: { label: string; children: ReactNode; full?: boolean }) => children ? <div className={full ? 'full' : undefined}><dt>{label}</dt><dd>{children}</dd></div> : null

export function DetailPage({ id }: { id: string }) {
  const ix = useIx(), { records } = useApp(), r = ix.byId.get(id)
  if (!r) { const gone = records.find(x => x.id === id); return <><Head title={gone ? gone.title : 'Not found'} /><Empty action={<a className="btn" href={gone ? '#/trash' : '#/'}>{gone ? 'Open trash' : 'Go to Today'}</a>}>{gone ? 'This record is in the trash.' : 'This record no longer exists.'}</Empty></> }
  // Payments, repairs and claims have no page of their own.
  const root = rootOf(ix, r); if (root !== r) return <DetailPage id={root.id} />
  return <Detail key={r.id} r={r} />
}
/** Shown in their own place on the page, so not again under Details. */
const ELSEWHERE: Partial<Record<RecordType, string[]>> = {
  thing: ['warranty', 'ext_warranty', 'care_phone', 'service_due', 'service_every', 'service_by'], vehicle: ['odometer', 'odometer_on', 'service_due_km', 'service_by'], bill: ['next_due', 'care_phone', 'first_due'], policy: ['next_due', 'claim_phone', 'policy_no', 'first_due'],
  person: ['blood', 'allergies', 'conditions', 'doctor', 'phone'], contact: ['phone'], medicine: ['runs_out', 'lasts'], account: ['matures', 'nominee', 'papers_at', 'care_phone', 'number'], helper: ['pay', 'timing'], health: ['follow_up'],
}
function Detail({ r }: { r: Rec }) {
  const ix = useIx(), mod = MODULES[r.type], list = `list/${r.type}`, skip = new Set(['title', mod.statusKey, 'links', 'only_me', ...(ELSEWHERE[r.type] ?? [])]), own = r.only_me, hidden = isPrivate(id => ix.byId.get(id), r)
  const fields = mod.fields.filter(f => !skip.has(f.key) && !f.hidden && r[f.key] != null && r[f.key] !== false && !(Array.isArray(r[f.key]) && !r[f.key].length)), long = ['long', 'lines']
  return <>
    <a className="back" href={link(list)}><ArrowLeft size={14} aria-hidden /> {mod.plural}</a>
    <Head title={r.title} tile={<Tile t={r.type} className="record-tile" />} sub={<>{[mod.label, subtitle(r)].filter(Boolean).join('\u00a0· ')}{hidden && <> <OnlyMe why={own ? undefined : 'Left out of share files, because everything it belongs to is'} /></>}</>}>
      {mod.statusKey === 'status' && <StatusSelect r={r} />}
      <button type="button" onClick={() => openForm({ type: r.type, rec: r })}><Pencil size={15} aria-hidden />Edit</button>
      <button type="button" className="icon" aria-label="Move to trash" title="Move to trash" onClick={() => void remove(r, () => go(list))}><Trash2 size={16} /></button>
    </Head>
    <div className="detail"><div className="main">
      <Special r={r} />
      {fields.length > 0 && <Card title="Details"><dl className="facts">{fields.filter(f => !long.includes(f.type)).map(f => <Fact key={f.key} label={f.label}><Value f={f} v={r[f.key]} /></Fact>)}</dl>{fields.filter(f => long.includes(f.type)).map(f => <div className="longfact" key={f.key}><h3>{f.label}</h3><Value f={f} v={r[f.key]} /></div>)}</Card>}
    </div><aside>
      {r.type !== 'document' && <Card title={mod.slots ? 'Papers' : 'Files'}><Slots rec={r} slots={mod.slots ?? []} /></Card>}
      <Linked r={r} />
      <History r={r} />
    </aside></div>
  </>
}

function Special({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday()
  switch (r.type) {
    case 'thing': return <><Help r={r} /><Services r={r} /></>
    case 'vehicle': return <><Help r={r} /><Dates r={r} /><Services r={r} /></>
    case 'bill': return <><Due r={r} /><Payments r={r} /></>
    case 'policy': return <><Due r={r} /><Claims r={r} /><Payments r={r} /></>
    case 'account': return <Account r={r} />
    case 'helper': return <Helper r={r} />
    case 'person': return <Person r={r} />
    case 'contact': { const jobs = jobsOf(ix, r.id); return <>{r.phone && <Card><div className="callcard"><div className="grow"><p className="big">{r.phone}</p>{r.hours && <p className="sub">{r.hours}</p>}</div><Call to={r.phone} button /></div></Card>}
      <Card title={r.kind === 'Doctor' || r.kind === 'Hospital' ? 'Past visits' : 'Past jobs'}>{jobs.length ? <ul className="rows">{jobs.map(j => { const root = rootOf(ix, j); return <li key={j.id}><Tile t={j.type} /><span className="grow"><a href={link(root)}><strong>{j.title}</strong></a><small className="about">{[root !== j ? root.title : ix.byId.get(j.person)?.title, fmtDate(j.date)].filter(Boolean).join(', ')}</small></span>{j.cost != null && <strong className="num">{fmtMoney(j.cost)}</strong>}</li> })}</ul> : <p className="sub">Choose this contact under “Done by” on a repair or “Doctor” on a visit, and it shows here.</p>}</Card></> }
    case 'medicine': { const f = finish(r, 'runs_out')!; return r.runs_out && !isOver(r) ? <Card><div className="duecard"><div className="grow"><p className="big">{relative(today, r.runs_out).replace(/^./, m => m.toUpperCase())}</p><p className="sub">{r.runs_out < today ? 'Ran out' : 'Runs out'} on {fmtDate(r.runs_out)}{r.lasts ? `. One refill lasts ${plural(r.lasts, 'day')}` : ''}</p></div><FinishButton rec={r} f={f} big /></div></Card> : null }
    case 'health': return r.follow_up ? <Card><div className="duecard"><div className="grow"><h2>Follow-up {r.follow_done ? 'done' : relative(today, r.follow_up)}</h2><p className="sub">{fmtDate(r.follow_up)}</p></div>{r.follow_done ? <button type="button" onClick={() => update(r, { follow_done: null })}>Not done yet</button> : <FinishButton rec={r} f={finish(r, 'follow_up')!} big />}</div></Card> : null
    case 'document': return <Card title="File" action={r.file && <ReplaceFile d={r} />}><FileView d={r} />{(r.links ?? []).some((l: string) => ix.byId.has(l)) && <><h3>Belongs to</h3><span className="chips">{r.links.map((l: string) => ix.byId.get(l)).filter(Boolean).map((x: Rec) => <a className="chip" key={x.id} href={link(rootOf(ix, x))}>{fullTitle(ix, x)}</a>)}</span></>}</Card>
    default: return null
  }
}

/** When something breaks: is it still under warranty, and who to call. */
function Help({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday(), w = warrantyOf(r, today), fixer = lastFixer(ix, r), usual = r.service_by && r.service_by !== fixer?.contact.id ? ix.byId.get(r.service_by) : undefined, km = r.type === 'vehicle' ? kmLeft(r, today) : null, due = r.type === 'thing' && r.service_due ? finish(r, 'service_due') : null
  if (!w && !fixer && !r.care_phone && !due && r.odometer == null) return null
  const whole = w && r.bought_on && r.bought_on < w.until ? daysBetween(r.bought_on, w.until) : 365
  return <Card className="help">
    {w && <div className="warranty" data-live={w.left >= 0}><Ring part={w.left >= 0 ? w.left / whole : 0}>{w.left >= 0 ? <><b>{w.left > 99 ? Math.round(w.left / 30.4) : w.left}</b><small>{w.left > 99 ? 'months' : w.left === 1 ? 'day' : 'days'}</small></> : <b className="now">Over</b>}</Ring><div className="grow"><h2>{w.left >= 0 ? `Under ${w.extended ? 'extended ' : ''}warranty` : 'Out of warranty'}</h2><p className="sub">{w.left >= 0 ? 'Until' : 'It ended on'} {fmtDate(w.until)}</p>{w.left >= 0 && <><p className="sub">Call customer care before paying for a repair.</p><Refused r={r} /></>}</div></div>}
    {r.odometer != null && <div className="duecard"><div className="grow"><p className="big">{fmtKm(r.odometer)}</p><p className="sub">{r.odometer_on ? `Read ${relative(today, r.odometer_on)}` : 'Last reading'}{km && (km.left > 0 ? `. Next service in ${fmtKm(km.left)}, at ${fmtKm(r.service_due_km)}` : `. Service was due at ${fmtKm(r.service_due_km)}`)}</p></div><button type="button" onClick={() => openForm({ type: 'vehicle', rec: r })}>New reading</button></div>}
    {due && <div className="duecard"><div className="grow"><h2>Service {r.service_due < today ? 'was due' : 'due'} {relative(today, r.service_due)}</h2><p className="sub">{fmtDate(r.service_due)}{r.service_every && r.service_every !== 'One time' ? `, ${r.service_every.toLowerCase()}` : ''}</p></div><FinishButton rec={r} f={due} /></div>}
    {(fixer || r.care_phone) && <div className="row wrap">{r.care_phone && <Call to={r.care_phone} name="customer care" button />}{fixer?.contact.phone && <Call to={fixer.contact.phone} name={fixer.contact.title} button />}{usual?.phone && <Call to={usual.phone} name={usual.title} button />}{fixer && <span className="sub">{fixer.on ? <><a href={link(fixer.contact)}>{fixer.contact.title}</a> worked on it last, {fmtDate(fixer.on)}{usual && <>. <a href={link(usual)}>{usual.title}</a> usually services it</>}</> : <>Usually serviced by <a href={link(fixer.contact)}>{fixer.contact.title}</a></>}</span>}</div>}
  </Card>
}
/** The expiry dates of a vehicle, each with a way to renew it. */
function Dates({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday(), ds = calendar(ix, today).filter(c => c.rec.id === r.id), cover = refsTo(ix, r.id, 'policy').filter(p => !isOver(p) && p.next_due)
  return <Card title="Papers and dates">{ds.length + cover.length > 0 ? <ul className="agenda dues">{cover.map(p => <li key={p.id} data-state={p.next_due < today ? 'late' : 'next'}><span><a href={link(p)}><strong>Insurance: {p.title}</strong></a><small>Until {fmtDate(p.next_due)}</small></span><span className="when"><small>{relative(today, p.next_due)}</small></span></li>)}
    {ds.map(c => { const s = calState(c, today), f = finishOf(c); return <li key={c.key} data-state={s}><span><strong>{c.label.replace('Vehicle insurance', 'Insurance')}</strong><small>{fmtDate(c.date)}</small></span><span className="when">{s === 'late' && <b className="state">{CAL_STATES[s]}</b>}<small>{relative(today, c.date)}</small></span>{f && (s === 'late' || daysBetween(today, c.date) <= 60) && <FinishButton rec={r} f={f} />}</li> })}</ul> : <p className="sub">Add the PUC, insurance and service dates to be told before they end.</p>}</Card>
}
/** Papers of a payment, repair or claim, with one tap to add one. */
export function KidDocs({ k }: { k: Rec }) {
  const docs = docsOf(useIx(), k.id), kind = MODULES[k.type].slots![0]
  return <span className="kiddocs">{docs.map(d => <DocTile key={d.id} d={d} name={d.kind ?? d.title} />)}<DropTarget className="linky" label={`Attach ${kind.toLowerCase()} to ${k.title}`} onFiles={f => void addFiles(f, { kind, links: [k.id] })}>{docs.length ? 'Add another' : `Attach ${kind.toLowerCase()}`}</DropTarget></span>
}
function Services({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday(), flip = useFlip<HTMLUListElement>(), kids = servicesOf(ix, r.id), total = spentOn(ix, r.id)
  return <Card title={<>Service and repairs{total > 0 && <small> {fmtMoney(total)} so far</small>}</>} action={<button type="button" onClick={() => openAct({ rec: r, f: finish(r, 'service_due')!, own: true })}><Plus size={15} aria-hidden />Add</button>}>
    {kids.length ? <ul className="rows" ref={flip}>{kids.map(k => { const by = k.by && ix.byId.get(k.by); return <li key={k.id} data-flip={k.id}><div className="grow"><strong>{k.title}</strong>{k.cost != null && <strong className="num">{fmtMoney(k.cost)}</strong>}{k.free && <Status s="Free under warranty" />}<p className="sub">{[fmtDate(k.date), k.kind, k.odometer != null && fmtKm(k.odometer)].filter(Boolean).join('\u00a0· ')}{by && <> · <a href={link(by)}>{by.title}</a></>}</p>{k.good_until && k.good_until >= today && <p className="sub">Repair guaranteed until {fmtDate(k.good_until)}</p>}{k.notes && <p className="prewrap sub">{k.notes}</p>}<KidDocs k={k} /></div><Edit r={k} /></li> })}</ul> : <p className="sub">Save each service or repair here, with who did it. Next time you will know who to call.</p>}</Card>
}
function Due({ r }: { r: Rec }) {
  const today = useToday(), f = finish(r, 'next_due')!, late = unpaid(r, today).filter(d => d < today), phone = r.type === 'policy' ? r.claim_phone : r.care_phone
  return <>{!isOver(r) && r.next_due && <Card className={late.length ? 'due late-card' : 'due'}><div className="duecard"><div className="grow"><p className="big">{r.amount != null && !r.varies ? fmtMoney(r.amount) : `Due ${relative(today, r.next_due)}`}</p><p className="sub">{r.type === 'policy' ? 'Premium or renewal' : r.auto_pay ? 'Paid automatically' : 'Due'} {fmtDate(r.next_due)}{r.amount != null && !r.varies ? `, ${relative(today, r.next_due)}` : ''}{r.every && r.every !== 'One time' ? `. ${r.every}` : ''}</p>{late.length > 1 && <p className="error">{late.length} not paid: {late.slice(0, 4).map(fmtDate).join(', ')}{late.length > 4 ? ` and ${late.length - 4} more` : ''}</p>}</div><FinishButton rec={r} f={f} big /></div></Card>}
    {!isOver(r) && !r.next_due && r.every !== 'One time' && <p className="note">No due date, so nothing can remind you. <button type="button" className="linky" onClick={() => openForm({ type: r.type, rec: r })}>Add the next one</button></p>}
    {(phone || r.policy_no) && <Card title={r.type === 'policy' ? 'To make a claim' : 'Customer care'}><div className="row wrap spread">{r.policy_no && <Fact label="Policy number"><Copyable text={r.policy_no} /></Fact>}{r.type === 'bill' && r.consumer_no && <Fact label="Account number"><Copyable text={r.consumer_no} /></Fact>}{phone && <Call to={phone} name={r.type === 'policy' ? 'claims' : 'customer care'} button />}</div></Card>}</>
}
function Payments({ r }: { r: Rec }) {
  const ix = useIx(), flip = useFlip<HTMLUListElement>(), kids = paymentsOf(ix, r.id), [all, setAll] = useState(false), shown = all ? kids : kids.slice(0, 6), paid = kids.filter(k => k.amount > 0 && k.date).slice(0, 12).reverse()
  return <Card title={<>Payments{kids.length > 0 && spentOn(ix, r.id) > 0 && <small> {fmtMoney(spentOn(ix, r.id))} in all</small>}</>} action={<button type="button" onClick={() => openAct({ rec: r, f: finish(r, 'next_due')!, own: true })}><Plus size={15} aria-hidden />Add</button>}>
    {r.varies && paid.length > 2 && <Bars title="Last bills" head={['Bill', 'Amount']} points={paid.map(k => ({ label: k.title, long: `${k.title}, paid ${fmtDate(k.date)}`, value: k.amount }))} format={fmtMoney} short={n => `₹${n.toLocaleString('en-IN')}`} />}
    {kids.length ? <ul className="rows" ref={flip}>{shown.map(k => <li key={k.id} data-flip={k.id}><div className="grow"><strong>{k.title}</strong>{k.amount != null ? <strong className="num">{fmtMoney(k.amount)}</strong> : <button type="button" className="linky" onClick={() => openForm({ type: 'payment', rec: k })}>Add the amount</button>}<p className="sub">{[`Paid ${fmtDate(k.date)}`, k.how].filter(Boolean).join('\u00a0· ')}</p>{k.reference && <Copyable text={k.reference} />}{k.notes && <p className="prewrap sub">{k.notes}</p>}<KidDocs k={k} /></div><Edit r={k} /></li>)}</ul> : <p className="sub">Nothing paid yet.</p>}
    {kids.length > 6 && <button type="button" className="linky" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${kids.length}`}</button>}</Card>
}
function Claims({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday(), kids = kidsOf(ix, r.id, 'claim').sort((a, b) => String(b.filed_on ?? b.created).localeCompare(String(a.filed_on ?? a.created)))
  return <Card title="Claims" action={<button type="button" onClick={() => openForm({ type: 'claim', parent: r.id })}><Plus size={15} aria-hidden />Add</button>}>{kids.length ? <ul className="rows">{kids.map(k => { const f = k.follow_up && !isOver(k) ? finish(k, 'follow_up') : null, who = k.person && ix.byId.get(k.person); return <li key={k.id}><div className="grow"><strong>{k.title}</strong><Status s={k.status} />
    <p className="sub">{[who && who.title, k.filed_on && `Filed ${fmtDate(k.filed_on)}`, k.asked != null && `Asked ${fmtMoney(k.asked)}`, k.received != null && `Received ${fmtMoney(k.received)}`].filter(Boolean).join('\u00a0· ')}</p>{k.claim_no && <Copyable text={k.claim_no} />}{k.reason && <p className="prewrap sub">{k.reason}</p>}{k.complained_on && <p className="sub">Complained to the insurer on {fmtDate(k.complained_on)}</p>}{!['Paid', 'Withdrawn'].includes(k.status) && <Refused r={k} />}{f && <p className="row wrap"><span className={k.follow_up < today ? 'late' : ''}>Follow up {relative(today, k.follow_up)}</span><FinishButton rec={k} f={f} /></p>}<KidDocs k={k} /></div><Edit r={k} /></li> })}</ul> : <p className="sub">No claims. If you make one, keep its number, papers and follow-up dates here.</p>}</Card>
}
/** What someone else would need to find this account. */
function Account({ r }: { r: Rec }) {
  const today = useToday(), f = finish(r, 'matures')!, loan = OWED.includes(r.kind)
  return <>{r.matures && !isOver(r) && <Card className={r.matures < today ? 'late-card' : ''}><div className="duecard"><div className="grow"><p className="big">{loan ? r.matures < today ? 'Ended' : 'Ends' : r.matures < today ? 'Matured' : 'Matures'} {relative(today, r.matures)}</p><p className="sub">{fmtDate(r.matures)}</p></div>{!loan && <FinishButton rec={r} f={f} big />}</div></Card>}
    <Card title="To find it" action={<a href="#/family">Family file</a>}><dl className="facts"><Fact label="Account number">{r.number && <Copyable text={r.number} />}</Fact>{!loan && <Fact label="Nominee">{r.nominee ?? 'Not noted'}</Fact>}<Fact label="Papers">{r.papers_at ?? 'Not noted'}</Fact><Fact label="Customer care">{r.care_phone && <Call to={r.care_phone} name="customer care" />}</Fact></dl></Card></>
}
function Person({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday(), doctor = r.doctor && ix.byId.get(r.doctor), meds = refsTo(ix, r.id, 'medicine').filter(m => !isOver(m)), visits = refsTo(ix, r.id, 'health').sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))), cover = refsTo(ix, r.id, 'policy').filter(p => !isOver(p)), [all, setAll] = useState(false)
  const add = (type: RecordType) => <button type="button" onClick={() => openForm({ type, initial: { person: r.id } })}><Plus size={15} aria-hidden />Add</button>
  return <><Card title="In an emergency" action={<a href="#/emergency">Emergency page</a>}><dl className="facts"><Fact label="Blood group"><span className="blood">{r.blood ?? 'Not added'}</span></Fact>{r.dob && <Fact label="Age">{plural(ageOf(r.dob, today), 'year')}</Fact>}<Fact label="Phone">{r.phone && <Call to={r.phone} name={r.title} />}</Fact><Fact label="Regular doctor">{doctor && <><a href={link(doctor)}>{doctor.title}</a>{doctor.phone && <> <Call to={doctor.phone} name={doctor.title} /></>}</>}</Fact><Fact label="Allergies" full>{r.allergies ?? 'None added'}</Fact><Fact label="Ongoing conditions" full>{r.conditions}</Fact></dl></Card>
    <Card title="Medicines" action={add('medicine')}>{meds.length ? <Rows rs={meds} /> : <p className="sub">None added.</p>}</Card>
    <Card title="Health records" action={add('health')}>{visits.length ? <Rows rs={all ? visits : visits.slice(0, 6)} /> : <p className="sub">None added.</p>}{visits.length > 6 && <button type="button" className="linky" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${visits.length}`}</button>}</Card>
    {cover.length > 0 && <Card title="Covered by"><Rows rs={cover} /></Card>}</>
}

// Everything else that points here ----------------------------------------------------------------
function Linked({ r }: { r: Rec }) {
  const ix = useIx(), hide: RecordType[] = r.type === 'person' ? ['document', 'medicine', 'health', 'policy'] : r.type === 'contact' ? ['document', 'service'] : ['document'], [all, setAll] = useState(false)
  const back = refsTo(ix, r.id).filter(x => !hide.includes(x.type) && !(r.type === 'contact' && x.type === 'health' && x.doctor === r.id)), shown = all ? back : back.slice(0, 8), can = r.type === 'thing' || r.type === 'vehicle'
  if (!back.length && !can) return null
  return <Card title="Linked records">{back.length > 0 && <span className="chips">{shown.map(b => { const root = rootOf(ix, b); return root === b ? <RecChip key={b.id} r={b} /> : <a key={b.id} className="chip" href={link(root)}>{fullTitle(ix, b)}</a> })}</span>}{shown.length < back.length && <button type="button" className="linky" onClick={() => setAll(true)}>Show all {back.length}</button>}
    {can && <div className="row wrap"><button type="button" className="quiet" onClick={() => openForm({ type: 'policy', initial: { for: [r.id], kind: r.type === 'vehicle' ? 'Vehicle' : 'Home' } })}><Plus size={14} aria-hidden />Policy</button><button type="button" className="quiet" onClick={() => openForm({ type: 'bill', initial: { for: [r.id] } })}><Plus size={14} aria-hidden />Bill or subscription</button></div>}</Card>
}
function History({ r }: { r: Rec }) {
  const [h, setH] = useState<HistoryRow[] | null>(null), [open, setOpen] = useState(false)
  useEffect(() => { if (open) historyOf(r.id).then(setH, () => setH([])) }, [open, r.updated])
  const say = (v: unknown, k: string) => { const f = fieldOf(r.type, k); return v == null || v === '' ? 'empty' : f?.type === 'ref' || f?.type === 'refs' ? 'linked records' : f?.type === 'date' ? fmtDate(String(v)) : f?.type === 'bool' ? v ? 'yes' : 'no' : Array.isArray(v) ? v.join(', ') : String(v).slice(0, 80) }
  return <details className="card history" onToggle={e => setOpen(e.currentTarget.open)}><summary>Changes</summary>{h && (h.length ? <ul>{h.map((x, i) => <li key={i}><time>{fmtDay(x.at)}</time> {fieldOf(r.type, x.field)?.label ?? 'File'}: {say(x.from, x.field)} to {say(x.to, x.field)}</li>)}</ul> : <p className="sub">Nothing changed since it was added.</p>)}</details>
}
