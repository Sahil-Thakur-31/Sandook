import { Pencil, Plus, Trash2 } from 'lucide-react-native'
import { useEffect, useState, type ReactNode } from 'react'
import { View } from 'react-native'
import { calendar, calState, CAL_STATES, daysBetween, finish, finishOf, fullTitle, isOver, isPrivate, jobsOf, kidsOf, kmLeft, lastFixer, paymentsOf, refsTo, relative, rootOf, servicesOf, spentOn, unpaid, warrantyOf } from '../../shared/logic.ts'
import { fieldOf, MODULES, OWED, type Rec, type RecordType } from '../../shared/schema.ts'
import { FinishButton, openAct } from './act.tsx'
import { history } from './backend'
import { Bars } from './charts.tsx'
import { Refused } from './complain.tsx'
import { go, open, remove, update, useApp, useIx, useToday, type HistoryRow } from './data.ts'
import { FileView, KidDocs, Papers, ReplaceFile } from './files.tsx'
import { openForm } from './form.tsx'
import { Helper } from './helper.tsx'
import { ageOf, Rows, StatusSelect } from './lists.tsx'
import { face, ink, useTheme } from './theme.ts'
import { Btn, Call, Card, Chip, Chips, Copyable, dots, Empty, Fact, Facts, fmtDate, fmtDay, fmtKm, fmtMoney, Grow, IconBtn, Item, Lines, Link, More, Note, OnlyMe, Page, plural, RecChip, Ring, Row, Status, subtitle, T, Tile, Value } from './ui.tsx'

export const Edit = ({ r }: { r: Rec }) => <Row gap={0}><IconBtn icon={Pencil} size={16} label={`Edit ${r.title}`} onPress={() => openForm({ type: r.type, rec: r })} style={{ width: 38 }} /><IconBtn icon={Trash2} size={16} label={`Delete ${r.title}`} onPress={() => void remove(r)} style={{ width: 38 }} /></Row>
export const AddBtn = ({ onPress, label }: { onPress: () => void; label: string }) => <Btn small title="Add" label={label} icon={Plus} onPress={onPress} />
const All = ({ n, all, onPress }: { n: number; all: boolean; onPress: () => void }) => <Link onPress={onPress}>{all ? 'Show fewer' : `Show all ${n}`}</Link>
/** A large line with a smaller one under it, and what to do about it. */
export const Due = ({ big, sub, children, more, h }: { big: string; sub?: ReactNode; children?: ReactNode; more?: ReactNode; h?: boolean }) => <View style={{ gap: 12 }}><View style={{ gap: 2 }}><T k={h ? 'h2' : 'big'} adjustsFontSizeToFit={!h} numberOfLines={h ? 3 : 2}>{big}</T>{typeof sub === 'string' ? <T k="sub">{sub}</T> : sub}{more}</View>{children && <Row wrap>{children}</Row>}</View>
/** One payment, repair or claim: what it was, how much, and the smaller facts under it. */
export function Kid({ k, sum, children, title }: { k: Rec; sum?: number | null; children?: ReactNode; title?: string }) { return <View style={{ paddingVertical: 12, flexDirection: 'row', gap: 6 }}><Grow style={{ gap: 3 }}><Row wrap gap={9}><T k="strong" style={{ flexShrink: 1 }}>{title ?? k.title}</T>{sum != null && <T k="strong">{fmtMoney(sum)}</T>}</Row>{children}</Grow><Edit r={k} /></View> }

export function DetailPage({ id, find }: { id: string; find: () => void }) {
  const ix = useIx(), { records } = useApp(), r = ix.byId.get(id)
  if (!r) { const gone = records.find(x => x.id === id); return <Page title={gone ? gone.title : 'Not found'} deep="Back"><Empty action={<Btn title={gone ? 'Open trash' : 'Go to Today'} onPress={() => go(gone ? 'trash' : '')} />}>{gone ? 'This record is in the trash.' : 'This record no longer exists.'}</Empty></Page> }
  // Payments, repairs and claims have no page of their own.
  return <Detail key={r.id} r={rootOf(ix, r)} find={find} />
}
/** Shown in their own place on the page, so not again under Details. */
const ELSEWHERE: Partial<Record<RecordType, string[]>> = {
  thing: ['warranty', 'ext_warranty', 'care_phone', 'service_due', 'service_every', 'service_by'], vehicle: ['odometer', 'odometer_on', 'service_due_km', 'service_by'], bill: ['next_due', 'care_phone', 'first_due'], policy: ['next_due', 'claim_phone', 'policy_no', 'first_due'],
  person: ['blood', 'allergies', 'conditions', 'doctor', 'phone'], contact: ['phone'], medicine: ['runs_out', 'lasts'], account: ['matures', 'nominee', 'papers_at', 'care_phone', 'number'], helper: ['pay', 'timing'], health: ['follow_up'],
}
function Detail({ r, find }: { r: Rec; find: () => void }) {
  const ix = useIx(), mod = MODULES[r.type], skip = new Set(['title', mod.statusKey, 'links', 'only_me', ...(ELSEWHERE[r.type] ?? [])]), hidden = isPrivate(id => ix.byId.get(id), r), list = `list/${r.type}`
  const fields = mod.fields.filter(f => !skip.has(f.key) && !f.hidden && r[f.key] != null && r[f.key] !== false && !(Array.isArray(r[f.key]) && !r[f.key].length)), full = ['long', 'lines', 'refs']
  return <Page title={r.title} deep={mod.plural} find={find} tile={<Tile t={r.type} size={52} />} sub={<View><T k="sub">{dots(mod.label, subtitle(r))}</T>{hidden && <OnlyMe />}</View>} actions={<>{mod.statusKey === 'status' && <View style={{ flexGrow: 1, minWidth: 150 }}><StatusSelect r={r} /></View>}<Btn title="Edit" icon={Pencil} onPress={() => openForm({ type: r.type, rec: r })} /><IconBtn icon={Trash2} label="Move to trash" onPress={() => void remove(r, () => go(list))} /></>}>
    <Special r={r} />
    {fields.length > 0 && <Card title="Details"><Facts>{fields.map(f => <Fact key={f.key} label={f.label} full={full.includes(f.type)}><Value f={f} v={r[f.key]} /></Fact>)}</Facts></Card>}
    {r.type !== 'document' && <Papers r={r} />}<Linked r={r} /><History r={r} /></Page>
}
function Special({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday()
  switch (r.type) {
    case 'thing': return <><Help r={r} /><Services r={r} /></>
    case 'vehicle': return <><Help r={r} /><Dates r={r} /><Services r={r} /></>
    case 'bill': return <><Payable r={r} /><Payments r={r} /></>
    case 'policy': return <><Payable r={r} /><Claims r={r} /><Payments r={r} /></>
    case 'account': return <Account r={r} />
    case 'helper': return <Helper r={r} />
    case 'person': return <Person r={r} />
    case 'contact': { const jobs = jobsOf(ix, r.id), doctor = r.kind === 'Doctor' || r.kind === 'Hospital'; return <>{r.phone && <Card><Due big={r.phone} sub={r.hours}><Call to={r.phone} button /></Due></Card>}<Card title={doctor ? 'Past visits' : 'Past jobs'}>{jobs.length ? <Lines>{jobs.map(j => { const root = rootOf(ix, j); return <Item key={j.id} mark={<Tile t={j.type} />} title={j.title} sub={[root !== j ? root.title : ix.byId.get(j.person)?.title, fmtDate(j.date)].filter(Boolean).join(', ')} onPress={() => open(root)} end={j.cost != null ? <T k="strong">{fmtMoney(j.cost)}</T> : undefined} /> })}</Lines> : <T k="sub">Choose this contact under “Done by” on a repair or “Doctor” on a visit, and it shows here.</T>}</Card></> }
    case 'medicine': return r.runs_out && !isOver(r) ? <Card><Due big={relative(today, r.runs_out).replace(/^./, m => m.toUpperCase())} sub={`${r.runs_out < today ? 'Ran out' : 'Runs out'} on ${fmtDate(r.runs_out)}${r.lasts ? `. One refill lasts ${plural(r.lasts, 'day')}` : ''}`}><FinishButton rec={r} f={finish(r, 'runs_out')!} big /></Due></Card> : null
    case 'health': return r.follow_up ? <Card><Due h big={`Follow-up ${r.follow_done ? 'done' : relative(today, r.follow_up)}`} sub={fmtDate(r.follow_up)}>{r.follow_done ? <Btn title="Not done yet" onPress={() => update(r, { follow_done: null })} /> : <FinishButton rec={r} f={finish(r, 'follow_up')!} big />}</Due></Card> : null
    case 'document': { const to = (r.links ?? []).map((l: string) => ix.byId.get(l)).filter(Boolean) as Rec[]; return <Card title="File" action={r.file && <ReplaceFile d={r} />}><FileView d={r} />{to.length > 0 && <View style={{ gap: 7 }}><T k="h3">Belongs to</T><Chips>{to.map(x => <Chip key={x.id} title={fullTitle(ix, x)} onPress={() => open(rootOf(ix, x))} />)}</Chips></View>}</Card> }
    default: return null
  }
}
/** When something breaks: is it still under warranty, and who to call. */
function Help({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday(), t = useTheme(), w = warrantyOf(r, today), fixer = lastFixer(ix, r), usual = r.service_by && r.service_by !== fixer?.contact.id ? ix.byId.get(r.service_by) : undefined, km = r.type === 'vehicle' ? kmLeft(r, today) : null, due = r.type === 'thing' && r.service_due ? finish(r, 'service_due') : null
  if (!w && !fixer && !r.care_phone && !due && r.odometer == null) return null
  const whole = w && r.bought_on && r.bought_on < w.until ? daysBetween(r.bought_on, w.until) : 365, on = !!w && w.left >= 0
  return <Card><Lines>{[
    w && <Row key="w" gap={18} style={{ paddingBottom: 14 }}><Ring part={on ? w.left / whole : 0} color={on ? t.good : t.soft}>{on ? <><T maxFontSizeMultiplier={1} style={{ fontFamily: face[800], fontSize: 24, lineHeight: 27 }} color={t.good}>{w.left > 99 ? Math.round(w.left / 30.4) : w.left}</T><T k="small" maxFontSizeMultiplier={1} color={t.good}>{w.left > 99 ? 'months' : w.left === 1 ? 'day' : 'days'}</T></> : <T k="strong" color={t.soft}>Over</T>}</Ring><Grow style={{ gap: 2 }}><T k="h2">{on ? `Under ${w.extended ? 'extended ' : ''}warranty` : 'Out of warranty'}</T><T k="sub">{on ? 'Until' : 'It ended on'} {fmtDate(w.until)}</T>{on && <><T k="sub">Call customer care before paying for a repair.</T><Refused r={r} /></>}</Grow></Row>,
    r.odometer != null && <View key="o" style={{ paddingVertical: 14 }}><Due big={fmtKm(r.odometer)} sub={`${r.odometer_on ? `Read ${relative(today, r.odometer_on)}` : 'Last reading'}${km ? km.left > 0 ? `. Next service in ${fmtKm(km.left)}, at ${fmtKm(r.service_due_km)}` : `. Service was due at ${fmtKm(r.service_due_km)}` : ''}`}><Btn title="New reading" onPress={() => openForm({ type: 'vehicle', rec: r })} /></Due></View>,
    due && <View key="s" style={{ paddingVertical: 14 }}><Due h big={`Service ${r.service_due < today ? 'was due' : 'due'} ${relative(today, r.service_due)}`} sub={`${fmtDate(r.service_due)}${r.service_every && r.service_every !== 'One time' ? `, ${r.service_every.toLowerCase()}` : ''}`}><FinishButton rec={r} f={due} /></Due></View>,
    (fixer || r.care_phone) && <View key="c" style={{ gap: 10, paddingTop: 14 }}><Row wrap>{r.care_phone && <Call to={r.care_phone} name="customer care" button />}{fixer?.contact.phone && <Call to={fixer.contact.phone} name={fixer.contact.title} button />}{usual?.phone && <Call to={usual.phone} name={usual.title} button />}</Row>{fixer && <T k="sub">{fixer.on ? <><Link onPress={() => open(fixer.contact)}>{fixer.contact.title}</Link> worked on it last, {fmtDate(fixer.on)}{usual && <>. <Link onPress={() => open(usual)}>{usual.title}</Link> usually services it</>}</> : <>Usually serviced by <Link onPress={() => open(fixer.contact)}>{fixer.contact.title}</Link></>}</T>}</View>,
  ]}</Lines></Card>
}
/** The expiry dates of a vehicle, each with a way to renew it. */
function Dates({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday(), t = useTheme(), ds = calendar(ix, today).filter(c => c.rec.id === r.id), cover = refsTo(ix, r.id, 'policy').filter(p => !isOver(p) && p.next_due)
  return <Card title="Papers and dates">{ds.length + cover.length > 0 ? <Lines>{[...cover.map(p => <Item key={p.id} title={`Insurance: ${p.title}`} sub={`Until ${fmtDate(p.next_due)}`} onPress={() => open(p)} end={<T k="small" color={p.next_due < today ? t.bad : t.soft}>{relative(today, p.next_due)}</T>} />),
    ...ds.map(c => { const s = calState(c, today), f = finishOf(c); return <View key={c.key} style={{ paddingVertical: 10, gap: 7 }}><Row><Grow><T k="strong">{c.label.replace('Vehicle insurance', 'Insurance')}</T><T k="small">{fmtDate(c.date)}</T></Grow><View style={{ alignItems: 'flex-end' }}>{s === 'late' && <T k="small" style={{ fontFamily: face[700] }} color={t.bad}>{CAL_STATES[s]}</T>}<T k="small">{relative(today, c.date)}</T></View></Row>{f && (s === 'late' || daysBetween(today, c.date) <= 60) && <Row><FinishButton rec={r} f={f} /></Row>}</View> })]}</Lines> : <T k="sub">Add the PUC, insurance and service dates to be told before they end.</T>}</Card>
}
function Services({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday(), kids = servicesOf(ix, r.id), total = spentOn(ix, r.id)
  return <Card title="Service and repairs" note={total > 0 ? `${fmtMoney(total)} so far` : undefined} action={<AddBtn label="Add a service or repair" onPress={() => openAct({ rec: r, f: finish(r, 'service_due')!, own: true })} />}>{kids.length ? <Lines>{kids.map(k => { const by = k.by && ix.byId.get(k.by); return <Kid key={k.id} k={k} sum={k.cost}>{k.free && <Status s="Free under warranty" />}<T k="sub">{dots(fmtDate(k.date), k.kind, k.odometer != null && fmtKm(k.odometer))}{by && <> · <Link onPress={() => open(by)}>{by.title}</Link></>}</T>{k.good_until && k.good_until >= today && <T k="sub">Repair guaranteed until {fmtDate(k.good_until)}</T>}{k.notes && <T k="sub">{k.notes}</T>}<KidDocs k={k} /></Kid> })}</Lines> : <T k="sub">Save each service or repair here, with who did it. Next time you will know who to call.</T>}</Card>
}
function Payable({ r }: { r: Rec }) {
  const today = useToday(), f = finish(r, 'next_due')!, late = unpaid(r, today).filter(d => d < today), policy = r.type === 'policy', phone = policy ? r.claim_phone : r.care_phone, sum = r.amount != null && !r.varies
  return <>{!isOver(r) && r.next_due && <Card late={late.length > 0}><Due big={sum ? fmtMoney(r.amount) : `Due ${relative(today, r.next_due)}`} sub={`${policy ? 'Premium or renewal' : r.auto_pay ? 'Paid automatically' : 'Due'} ${fmtDate(r.next_due)}${sum ? `, ${relative(today, r.next_due)}` : ''}${r.every && r.every !== 'One time' ? `. ${r.every}` : ''}`} more={late.length > 1 && <T k="error">{late.length} not paid: {late.slice(0, 4).map(fmtDate).join(', ')}{late.length > 4 ? ` and ${late.length - 4} more` : ''}</T>}><FinishButton rec={r} f={f} big /></Due></Card>}
    {!isOver(r) && !r.next_due && r.every !== 'One time' && <Note onPress={() => openForm({ type: r.type, rec: r })}>No due date, so nothing can remind you. Tap to add the next one.</Note>}
    {(phone || r.policy_no) && <Card title={policy ? 'To make a claim' : 'Customer care'}><Facts>{r.policy_no && <Fact label="Policy number"><Copyable text={r.policy_no} /></Fact>}{!policy && r.consumer_no && <Fact label="Account number"><Copyable text={r.consumer_no} /></Fact>}</Facts>{phone && <Row><Call to={phone} name={policy ? 'claims' : 'customer care'} button /></Row>}</Card>}</>
}
function Payments({ r }: { r: Rec }) {
  const ix = useIx(), kids = paymentsOf(ix, r.id), [all, setAll] = useState(false), paid = kids.filter(k => k.amount > 0 && k.date).slice(0, 12).reverse(), total = spentOn(ix, r.id)
  return <Card title="Payments" note={kids.length && total ? `${fmtMoney(total)} in all` : undefined} action={<AddBtn label="Add a payment" onPress={() => openAct({ rec: r, f: finish(r, 'next_due')!, own: true })} />}>{r.varies && paid.length > 2 && <Bars title="Last bills" points={paid.map(k => ({ label: k.title, long: `${k.title}, paid ${fmtDate(k.date)}`, value: k.amount }))} format={fmtMoney} short={fmtMoney} />}
    {kids.length ? <Lines>{(all ? kids : kids.slice(0, 6)).map(k => <Kid key={k.id} k={k} sum={k.amount}>{k.amount == null && <Link onPress={() => openForm({ type: 'payment', rec: k })}>Add the amount</Link>}<T k="sub">{dots(`Paid ${fmtDate(k.date)}`, k.how)}</T>{k.reference && <Copyable text={k.reference} />}{k.notes && <T k="sub">{k.notes}</T>}<KidDocs k={k} /></Kid>)}</Lines> : <T k="sub">Nothing paid yet.</T>}{kids.length > 6 && <All n={kids.length} all={all} onPress={() => setAll(!all)} />}</Card>
}
function Claims({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday(), t = useTheme(), kids = kidsOf(ix, r.id, 'claim').sort((a, b) => String(b.filed_on ?? b.created).localeCompare(String(a.filed_on ?? a.created)))
  return <Card title="Claims" action={<AddBtn label="Add a claim" onPress={() => openForm({ type: 'claim', parent: r.id })} />}>{kids.length ? <Lines>{kids.map(k => { const f = k.follow_up && !isOver(k) ? finish(k, 'follow_up') : null, who = k.person && ix.byId.get(k.person); return <Kid key={k.id} k={k}><Status s={k.status} /><T k="sub">{dots(who && who.title, k.filed_on && `Filed ${fmtDate(k.filed_on)}`, k.asked != null && `Asked ${fmtMoney(k.asked)}`, k.received != null && `Received ${fmtMoney(k.received)}`)}</T>{k.claim_no && <Copyable text={k.claim_no} />}{k.reason && <T k="sub">{k.reason}</T>}{k.complained_on && <T k="sub">Complained to the insurer on {fmtDate(k.complained_on)}</T>}{!['Paid', 'Withdrawn'].includes(k.status) && <Refused r={k} />}{f && <Row wrap><T k="sub" color={k.follow_up < today ? t.bad : t.soft}>Follow up {relative(today, k.follow_up)}</T><FinishButton rec={k} f={f} /></Row>}<KidDocs k={k} /></Kid> })}</Lines> : <T k="sub">No claims. If you make one, keep its number, papers and follow-up dates here.</T>}</Card>
}
/** What someone else would need to find this account. */
function Account({ r }: { r: Rec }) {
  const today = useToday(), loan = OWED.includes(r.kind), past = r.matures < today
  return <>{r.matures && !isOver(r) && <Card late={past}><Due big={`${loan ? past ? 'Ended' : 'Ends' : past ? 'Matured' : 'Matures'} ${relative(today, r.matures)}`} sub={fmtDate(r.matures)}>{!loan && <FinishButton rec={r} f={finish(r, 'matures')!} big />}</Due></Card>}
    <Card title="To find it" action={<Link to="family">Family file</Link>}><Facts><Fact label="Account number">{r.number && <Copyable text={r.number} />}</Fact>{!loan && <Fact label="Nominee">{r.nominee ?? 'Not noted'}</Fact>}<Fact label="Papers">{r.papers_at ?? 'Not noted'}</Fact><Fact label="Customer care">{r.care_phone && <Call to={r.care_phone} name="customer care" />}</Fact></Facts></Card></>
}
function Person({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday(), t = useTheme(), doctor = r.doctor && ix.byId.get(r.doctor), meds = refsTo(ix, r.id, 'medicine').filter(m => !isOver(m)), visits = refsTo(ix, r.id, 'health').sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))), cover = refsTo(ix, r.id, 'policy').filter(p => !isOver(p)), [all, setAll] = useState(false)
  const add = (type: RecordType) => <AddBtn label={`Add ${MODULES[type].label.toLowerCase()}`} onPress={() => openForm({ type, initial: { person: r.id } })} />
  return <><Card title="In an emergency" action={<Link to="emergency">Emergency page</Link>}><Facts><Fact label="Blood group"><T k="strong" style={{ fontSize: 20, lineHeight: 26, fontFamily: face[800] }} color={r.blood ? t.bad : t.soft}>{r.blood ?? 'Not added'}</T></Fact>{r.dob && <Fact label="Age">{plural(ageOf(r.dob, today), 'year')}</Fact>}<Fact label="Phone">{r.phone && <Call to={r.phone} name={r.title} />}</Fact><Fact label="Regular doctor">{doctor && <View><Link onPress={() => open(doctor)}>{doctor.title}</Link>{doctor.phone && <Call to={doctor.phone} name={doctor.title} />}</View>}</Fact><Fact label="Allergies" full>{r.allergies ?? 'None added'}</Fact><Fact label="Ongoing conditions" full>{r.conditions}</Fact></Facts></Card>
    <Card title="Medicines" action={add('medicine')}>{meds.length ? <Rows rs={meds} /> : <T k="sub">None added.</T>}</Card><Card title="Health records" action={add('health')}>{visits.length ? <Rows rs={all ? visits : visits.slice(0, 6)} /> : <T k="sub">None added.</T>}{visits.length > 6 && <All n={visits.length} all={all} onPress={() => setAll(!all)} />}</Card>{cover.length > 0 && <Card title="Covered by"><Rows rs={cover} /></Card>}</>
}
// Everything else that points here ----------------------------------------------------------------
function Linked({ r }: { r: Rec }) {
  const ix = useIx(), hide: RecordType[] = r.type === 'person' ? ['document', 'medicine', 'health', 'policy'] : r.type === 'contact' ? ['document', 'service'] : ['document'], [all, setAll] = useState(false), can = r.type === 'thing' || r.type === 'vehicle'
  const back = refsTo(ix, r.id).filter(x => !hide.includes(x.type) && !(r.type === 'contact' && x.type === 'health' && x.doctor === r.id))
  if (!back.length && !can) return null
  return <Card title="Linked records">{back.length > 0 && <Chips>{(all ? back : back.slice(0, 8)).map(b => { const root = rootOf(ix, b); return root === b ? <RecChip key={b.id} r={b} /> : <Chip key={b.id} title={fullTitle(ix, b)} onPress={() => open(root)} /> })}</Chips>}{!all && back.length > 8 && <All n={back.length} all={false} onPress={() => setAll(true)} />}
    {can && <Row wrap><Btn small kind="quiet" title="Policy" label="Add a policy" icon={Plus} onPress={() => openForm({ type: 'policy', initial: { for: [r.id], kind: r.type === 'vehicle' ? 'Vehicle' : 'Home' } })} /><Btn small kind="quiet" title="Bill or subscription" label="Add a bill or subscription" icon={Plus} onPress={() => openForm({ type: 'bill', initial: { for: [r.id] } })} /></Row>}</Card>
}
const History = ({ r }: { r: Rec }) => <Card style={{ paddingVertical: 4 }}><View style={{ marginTop: -5 }}><More title="Changes"><Changes r={r} /></More></View></Card>
function Changes({ r }: { r: Rec }) {
  const [h, setH] = useState<HistoryRow[] | null>(null), t = useTheme()
  useEffect(() => { history(r.id).then(setH, () => setH([])) }, [r.updated])
  const say = (v: unknown, k: string) => { const f = fieldOf(r.type, k); return v == null || v === '' ? 'empty' : f?.type === 'ref' || f?.type === 'refs' ? 'linked records' : f?.type === 'date' ? fmtDate(String(v)) : f?.type === 'bool' ? v ? 'yes' : 'no' : Array.isArray(v) ? v.join(', ') : String(v).slice(0, 80) }
  return <View style={{ gap: 8, paddingBottom: 12 }}>{h && (h.length ? h.map((x, i) => <T k="sub" key={i}><T k="small" color={ink(t, 'app')[0]}>{fmtDay(x.at)}</T>  {fieldOf(r.type, x.field)?.label ?? 'File'}: {say(x.from, x.field)} to {say(x.to, x.field)}</T>) : <T k="sub">Nothing changed since it was added.</T>)}</View>
}
