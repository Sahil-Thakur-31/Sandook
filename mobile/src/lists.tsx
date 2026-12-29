import { Camera, FileUp, Plus } from 'lucide-react-native'
import { useState, type ReactNode } from 'react'
import { Image, ScrollView, View } from 'react-native'
import { wantsNominee } from '../../shared/family.ts'
import { daysOff, unpaidMonths } from '../../shared/helpers.ts'
import { addDays, calendar, calState, daysBetween, inbox, isOver, isPrivate, jobsOf, relative, search, warrantyOf, type Index } from '../../shared/logic.ts'
import { DOC_GROUPS, fieldOf, MODULES, OWED, type Rec, type RecordType } from '../../shared/schema.ts'
import { fileUri } from './backend'
import { open, update, useIx, useToday } from './data.ts'
import { addPaper, preview, snap } from './files.tsx'
import { openForm } from './form.tsx'
import { optionsOf, Select } from './pick.tsx'
import { face, useTheme } from './theme.ts'
import { Btn, Call, Card, Chip, dots, Empty, fmtDate, fmtMoney, Grow, Item, Lines, OnlyMe, Page, plural, Press, Row, SearchBox, Status, subtitle, T, Tile } from './ui.tsx'

/** Whole years between a birth date and today. */
export const ageOf = (dob: string, today: string) => +today.slice(0, 4) - +dob.slice(0, 4) - (today.slice(5) < dob.slice(5) ? 1 : 0)
/** The one fact worth seeing in a list, per type, with how pressing it is. */
function info(ix: Index, r: Rec, today: string): [string, ('late' | 'close')?] | null {
  if (isOver(r)) return null
  const when = (d: string, lead: string): [string, ('late' | 'close')?] => [`${lead} ${relative(today, d)}`, d < today ? 'late' : daysBetween(today, d) <= 5 ? 'close' : undefined]
  switch (r.type) {
    case 'thing': { const w = warrantyOf(r, today); return !w ? null : [w.left >= 0 ? `In warranty until ${fmtDate(w.until)}` : 'Out of warranty'] }
    case 'vehicle': { const c = calendar(ix, today).find(c => c.root.id === r.id && !['done', 'maybe'].includes(calState(c, today))); return c ? when(c.date, c.label.replace('Vehicle insurance', 'Insurance')) : null }
    case 'bill': case 'policy': return r.next_due ? when(r.next_due, r.auto_pay ? 'Automatic' : 'Due') : ['No date']
    case 'person': return r.dob ? [plural(ageOf(r.dob, today), 'year')] : null
    case 'health': return r.follow_up && !r.follow_done ? when(r.follow_up, 'Follow up') : null
    case 'medicine': return r.runs_out ? when(r.runs_out, r.runs_out < today ? 'Ran out' : 'Runs out') : null
    case 'contact': { const n = jobsOf(ix, r.id).length; return n ? [plural(n, 'job')] : null }
    case 'account': return r.matures ? when(r.matures, OWED.includes(r.kind) ? r.matures < today ? 'Ended' : 'Ends' : r.matures < today ? 'Matured' : 'Matures') : !wantsNominee(r) || r.nominee ? null : ['No nominee noted']
    case 'helper': { const late = unpaidMonths(ix, r, today), off = daysOff(ix, r.id, today.slice(0, 7)); return late.length && r.pay ? ['Pay due', 'close'] : off ? [`${off} off this month`] : null }
    default: return null
  }
}
export function Rows({ rs }: { rs: Rec[] }) {
  const ix = useIx(), today = useToday(), t = useTheme()
  return <Lines>{rs.map(r => {
    const i = info(ix, r, today), sk = MODULES[r.type].statusKey, s = sk && r[sk], usual = r.type !== 'health' && !isOver(r), sum = (r.type === 'bill' || r.type === 'policy') && !isOver(r) && r.next_due && r.amount != null && !r.varies, own = isPrivate(id => ix.byId.get(id), r) && !MODULES[r.type].private, phone = (r.type === 'contact' || r.type === 'helper') && r.phone
    return <View key={r.id}><Item mark={<Tile t={r.type} />} title={r.title} sub={subtitle(r)} go={!phone} onPress={() => open(r)} end={sum ? <T k="strong">{fmtMoney(r.amount)}</T> : undefined}
      below={i || own || (s && !usual) ? <Row wrap gap={9} style={{ marginTop: 2 }}>{i && <T k="small" style={{ fontFamily: face[600] }} color={i[1] === 'late' ? t.bad : i[1] === 'close' ? t.warn : t.soft}>{i[0]}</T>}{own && <OnlyMe />}{s && !usual && <Status s={s} />}</Row> : undefined} />{phone && <View style={{ paddingLeft: 55, paddingBottom: 12, marginTop: -4 }}><Call to={r.phone} name={r.title} /></View>}</View>
  })}</Lines>
}
const Filters = ({ options, value, onPick }: { options: [string, string][]; value: string; onPick: (v: string) => void }) => <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 7 }}>{options.map(([v, l]) => <Chip key={v} title={l} on={v === value} onPress={() => onPick(v === value ? '' : v)} />)}</ScrollView>

/** What the buttons above a list narrow it by. */
const BY: Partial<Record<RecordType, string>> = { thing: 'room', bill: 'kind', policy: 'kind', account: 'kind', health: 'person', medicine: 'person', contact: 'kind' }
/** Lists that read by what comes first rather than by name. */
const SOONEST: Partial<Record<RecordType, string>> = { bill: 'next_due', policy: 'next_due', medicine: 'runs_out' }
export function ListPage({ type, find }: { type: RecordType; find: () => void }) {
  const ix = useIx(), today = useToday(), mod = MODULES[type], [q, setQ] = useState(''), [st, setSt] = useState(''), all = ix.byType.get(type) ?? [], by = BY[type]
  const hit = q.trim() ? new Set(search(ix, q, 9999).map(r => r.id)) : null, soon = SOONEST[type], rs = all.filter(r => (!st || r[by!] === st) && (!hit || hit.has(r.id)))
  rs.sort((a, b) => type === 'health' ? String(b.date ?? '').localeCompare(String(a.date ?? '')) : soon ? String(a[soon] ?? '9999').localeCompare(String(b[soon] ?? '9999')) || a.title.localeCompare(b.title) : a.title.localeCompare(b.title))
  const add = () => openForm({ type, initial: st && by ? { [by]: st } : undefined, then: open }), now = rs.filter(r => !isOver(r)), over = rs.filter(isOver), label = `Add ${mod.label.toLowerCase()}`
  const name = (v: string) => fieldOf(type, by!)!.type === 'ref' ? ix.byId.get(v)?.title : v, counts = by ? [...new Set(all.map(r => r[by] as string).filter(Boolean))].map(v => [v, name(v), all.filter(r => r[by] === v).length] as const).filter(c => c[1]).sort((a, b) => a[1]!.localeCompare(b[1]!)) : []
  const month = soon === 'next_due' ? calendar(ix, today).filter(c => c.rec.type === type && !c.done && c.date <= addDays(today, 30) && c.rec.amount && !c.rec.varies && mod.fields.find(f => f.key === 'next_due')!.cal === c.label).reduce((n, c) => n + c.rec.amount, 0) : 0
  return <Page title={mod.plural} find={find} sub={month ? `At least ${fmtMoney(month)} due in the next 30 days` : undefined} actions={all.length > 0 ? <Btn title={label} icon={Plus} kind="primary" onPress={add} /> : undefined}>
    {all.length > 3 && <SearchBox value={q} onChange={setQ} label={`Search ${mod.plural.toLowerCase()}`} />}{all.length > 3 && counts.length > 1 && <Filters value={st} onPick={setSt} options={[['', `All ${all.length}`], ...counts.map(([v, o, n]): [string, string] => [v, `${o} ${n}`])]} />}
    {!all.length ? <Empty action={<Btn title={label} icon={Plus} kind="primary" onPress={add} />}>{mod.empty}</Empty> : !rs.length ? <Empty>Nothing matches. Clear the search or filter to see everything.</Empty> : <>{now.length > 0 && <Card><Rows rs={now} /></Card>}{over.length > 0 && <Card title="No longer in use"><Rows rs={over} /></Card>}</>}</Page>
}

export const StatusSelect = ({ r, k = MODULES[r.type].statusKey! }: { r: Rec; k?: string }) => { const f = fieldOf(r.type, k)!, l = f.label.toLowerCase(); return <Select label={f.label} value={r[k] ?? ''} options={optionsOf(f)} dots={k === 'status'} placeholder={`Set ${l}`} empty={`No ${l}`} onChange={v => update(r, { [k]: v || null })} /> }
export function DocumentsPage({ find }: { find: () => void }) {
  const ix = useIx(), today = useToday(), t = useTheme(), [q, setQ] = useState(''), [g, setG] = useState(''), all = ix.byType.get('document') ?? [], unsorted = inbox(ix), hit = q.trim() ? new Set(search(ix, q, 9999).map(r => r.id)) : null
  const groupOf = (d: Rec) => Object.entries(DOC_GROUPS).find(([, k]) => k.includes(d.kind))?.[0] ?? 'Not sorted', rest = all.filter(d => !unsorted.includes(d) && (!hit || hit.has(d.id)) && (!g || groupOf(d) === g)), groups = [...Object.keys(DOC_GROUPS), 'Not sorted']
  const line = (d: Rec) => dots(d.kind !== d.title && d.kind, (d.links ?? []).map((l: string) => ix.byId.get(l)?.title).filter(Boolean).slice(0, 2).join(', '), d.number, d.original_at && `Original: ${d.original_at}`)
  return <Page title="Documents" find={find} sub={all.length ? `${plural(all.length, 'document')} on this phone` : undefined} actions={<><Btn title="Take a photo" icon={Camera} kind="primary" onPress={() => void snap()} /><Btn title="Without a file" label="Add a document without a file" icon={Plus} onPress={() => openForm({ type: 'document', then: open })} /></>}>
    <Press onPress={() => addPaper()} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 20, borderRadius: 20, borderWidth: 2, borderStyle: 'dashed', borderColor: t.edge }}><FileUp size={23} color={t.accent} /><Grow><T k="strong">Choose files</T><T k="sub">Bills, warranty cards, policies, reports, IDs. Sort them now or later.</T></Grow></Press>
    {unsorted.length > 0 && <Card title={`To sort: ${unsorted.length}`}><Lines>{unsorted.map(d => <View key={d.id} style={{ paddingVertical: 12, gap: 9 }}><Row gap={12}><Thumb d={d} /><Grow><T k="link" onPress={() => preview(d)}>{d.title}</T></Grow><Btn small kind="quiet" title="Details" onPress={() => openForm({ type: 'document', rec: d })} /></Row><StatusSelect r={d} /></View>)}</Lines></Card>}
    {all.length > unsorted.length && <><SearchBox value={q} onChange={setQ} label="Search name, number, issuer" /><Filters value={g} onPick={setG} options={[['', 'All'], ...groups.filter(x => all.some(d => !unsorted.includes(d) && groupOf(d) === x)).map((x): [string, string] => [x, x])]} /></>}
    {(hit || g) && !rest.length ? <Empty>Nothing matches. Clear the search or filter to see everything.</Empty> : null}
    {groups.map(x => { const ds = rest.filter(d => groupOf(d) === x).sort((a, b) => (a.kind ?? '').localeCompare(b.kind ?? '') || a.title.localeCompare(b.title)); return ds.length > 0 && <Card title={x} key={x}><Lines>{ds.map(d => { const own = isPrivate(id => ix.byId.get(id), d), old = d.valid_until && d.valid_until < today; return <Item key={d.id} mark={<Thumb d={d} />} title={d.title} sub={line(d)} go onPress={() => open(d)} below={own || !d.file || d.valid_until ? <Row wrap gap={9}>{own && <OnlyMe />}{!d.file && <T k="small">No file</T>}{d.valid_until && <T k="small" color={old ? t.bad : t.soft}>{old ? 'Expired' : 'Valid until'} {fmtDate(d.valid_until)}</T>}</Row> : undefined} /> })}</Lines></Card> })}</Page>
}
function Thumb({ d }: { d: Rec }): ReactNode { const t = useTheme(), box = { width: 42, height: 50, borderRadius: 10, backgroundColor: t.violetBg, alignItems: 'center', justifyContent: 'center' } as const; return d.file?.mime.startsWith('image/') ? <Image source={{ uri: fileUri(d)! }} style={[box, { backgroundColor: t.sunk }]} resizeMode="cover" resizeMethod="resize" /> : <View style={box}><T k="small" maxFontSizeMultiplier={1.1} style={{ fontFamily: face[700], fontSize: 11 }} color={t.violet}>{d.file ? (d.file.name.split('.').pop() ?? '').slice(0, 4).toUpperCase() : ''}</T></View> }
