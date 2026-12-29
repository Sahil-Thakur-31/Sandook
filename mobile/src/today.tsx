import { ArrowUpRight, BellOff, Camera, ChevronRight, HousePlus, ShieldCheck, Siren, Wallet, type LucideIcon } from 'lucide-react-native'
import { useState, type ReactNode } from 'react'
import { View } from 'react-native'
import { addDays, attention, calendar, CAL_STATES, calState, finishOf, inbox, isOver, relative, rootOf, warrantyOf, type Alert, type CalItem } from '../../shared/logic.ts'
import { spendStats } from '../../shared/spending.ts'
import type { RecordType } from '../../shared/schema.ts'
import { FinishButton } from './act.tsx'
import { go, open, snooze, useApp, useIx, useToday } from './data.ts'
import { snap } from './files.tsx'
import { openForm } from './form.tsx'
import { face, useTheme, type Area } from './theme.ts'
import { base, Btn, Card, fmtDate, fmtMoney, fmtMonth, Grow, IconBtn, Lines, Link, Mark, Note, Page, plural, Press, Row, T, Tile, weekday } from './ui.tsx'

const greeting = () => { const h = new Date().getHours(); return h >= 4 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening' }
export function TodayPage({ find }: { find: () => void }) {
  const ix = useIx(), { settings, records } = useApp(), today = useToday(), t = useTheme(), alerts = attention(ix, settings, today), cal = calendar(ix, today)
  if (!records.some(r => !r.deleted)) return <Page title="Sandook" find={find}><Welcome /></Page>
  // What is already listed above is not repeated beside it.
  const told = new Set(alerts.filter(a => a.level !== 'tidy' && a.date).map(a => `${a.rec?.id}${a.date}`)), soon = cal.filter(c => !c.done && c.date >= today && c.date <= addDays(today, 30) && !told.has(c.rec.id + c.date)), unsorted = inbox(ix).length
  return <Page title={settings.home?.name || greeting()} find={find} sub={`${weekday(today)}, ${fmtDate(today)}`}>
    <Glance today={today} cal={cal} />
    <Card title="Needs attention">{alerts.length ? <Alerts alerts={alerts} today={today} /> : <T k="sub">Nothing needs you right now.</T>}</Card>
    <Card title="Next 30 days" action={<Link to="calendar">Calendar</Link>}>{soon.length ? <Agenda items={soon.slice(0, 7)} today={today} /> : <T k="sub">{told.size ? 'Nothing else coming up.' : 'No dates coming up.'}</T>}{soon.length > 7 && <T k="sub">And {soon.length - 7} more.</T>}</Card>
    <Btn title="Photo of a bill or paper" icon={Camera} style={{ minHeight: 52 }} onPress={() => void snap()} />
    {unsorted > 0 && <Note onPress={() => go('list/document')}>{plural(unsorted, 'file')} waiting to be sorted</Note>}
    <Press onPress={() => go('emergency')} style={[base(t).note, { backgroundColor: t.roseBg, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50 }]}><Siren size={18} color={t.rose} /><T k="strong" color={t.rose}>Emergency page</T></Press></Page>
}
/** Up to three numbers for the parts of the app that are in use. */
function Glance({ today, cal }: { today: string; cal: CalItem[] }) {
  const ix = useIx(), t = useTheme(), of = (k: RecordType) => (ix.byType.get(k) ?? []).filter(r => !isOver(r)), tiles: ReactNode[] = []
  const tile = (area: Area, to: string, I: LucideIcon, label: string, big: string) => tiles.push(<Press key={label} accessibilityLabel={`${label}: ${big}`} onPress={() => go(to)} style={[base(t).card, { flexGrow: 1, flexBasis: '46%', padding: 14, gap: 4 }]}><Mark icon={I} area={area} size={36} /><T maxFontSizeMultiplier={1.4} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: face[800], fontSize: 23, lineHeight: 29, letterSpacing: -.6 }}>{big}</T><T k="small">{label}</T></Press>)
  const dues = cal.filter(c => !c.done && ['Bill due', 'Premium or renewal due'].includes(c.label) && c.date <= addDays(today, 30)), known = dues.filter(c => c.rec.amount && !c.rec.varies), sum = known.reduce((n, c) => n + c.rec.amount, 0), live = of('thing').filter(r => (warrantyOf(r, today)?.left ?? -1) >= 0).length, month = spendStats(ix, today.slice(0, 7) + '-01', today).total
  if (dues.length) tile('money', 'list/bill', Wallet, sum ? `Due by ${fmtDate(addDays(today, 30)).replace(/.\d{4}$/, '')}${dues.length > known.length ? `, plus ${dues.length - known.length} that vary` : ''}` : 'Bills due in 30 days', sum ? fmtMoney(sum) : String(dues.length))
  if (of('thing').length) tile('home', 'list/thing', ShieldCheck, `Under warranty, of ${plural(of('thing').length, 'thing')}`, String(live))
  if (month) tile('people', 'spending', ArrowUpRight, 'Spent this month', fmtMoney(month))
  return tiles.length > 1 ? <Row wrap gap={12} style={{ alignItems: 'stretch' }}>{tiles}</Row> : null
}
function Welcome() {
  const t = useTheme(), start = (k: RecordType, title: string, text: string) => <Press onPress={() => openForm({ type: k, then: open })} style={[base(t).card, { flexDirection: 'row', alignItems: 'center' }]}><Tile t={k} /><Grow><T k="strong">{title}</T><T k="small">{text}</T></Grow><ChevronRight size={18} color={t.edge} /></Press>
  return <><View style={{ backgroundColor: t.pen, borderRadius: 26, padding: 24, gap: 12, alignItems: 'flex-start' }}><HousePlus size={34} color="#fff" /><T k="h1" style={{ fontSize: 30, lineHeight: 35 }} color="#fff">Everything about home, in one place</T><T style={{ fontSize: 16, lineHeight: 24 }} color="#fff">Bills, warranties, insurance, repairs and who fixed it last. It stays on this phone: no account, no internet.</T><Btn title="Photograph a bill to start" icon={Camera} style={{ marginTop: 6 }} onPress={() => void snap()} /></View>
    <T k="h2" style={{ marginTop: 6 }}>Or start with one thing</T>{start('bill', 'A bill that repeats', 'Electricity, rent, school fees. Be told before it is due')}{start('thing', 'Something you own', 'Fridge, phone, purifier. Keep its bill and warranty')}{start('vehicle', 'A vehicle', 'Insurance, PUC and service dates')}{start('person', 'A family member', 'Blood group and allergies for the emergency page')}
    <T k="sub">Moving from another device, or was a file sent to you? <Link to="settings">Restore a backup</Link> or <Link to="share">open a family file</Link>.</T></>
}
function Alerts({ alerts, today }: { alerts: Alert[]; today: string }) {
  const [all, setAll] = useState(false), ix = useIx(), t = useTheme(), main = alerts.filter(a => a.level !== 'tidy'), tidy = alerts.filter(a => a.level === 'tidy')
  const row = (a: Alert) => <View key={a.key} style={{ paddingVertical: 11, gap: 8 }}><Row gap={12} style={{ alignItems: 'flex-start' }}><Press style={{ flex: 1, flexDirection: 'row', gap: 12, alignItems: 'center' }} scale={.99} onPress={() => a.rec ? open(rootOf(ix, a.rec)) : go(a.go!)}>{a.rec ? <Tile t={a.rec.type} /> : <Mark icon={ShieldCheck} />}<Grow><T k="strong">{a.title}</T><T k="small" style={{ fontFamily: face[a.level === 'tidy' ? 500 : 600] }} color={a.level === 'now' ? t.bad : a.level === 'soon' ? t.warn : t.soft}>{a.detail}</T></Grow></Press><IconBtn icon={BellOff} size={16} label={`Hide for 7 days: ${a.title}`} onPress={() => void snooze(a.key, today, 7)} /></Row>{a.act && a.rec && <Row style={{ marginLeft: 54 }}><FinishButton rec={a.rec} f={a.act} /></Row>}</View>
  return <View style={{ gap: 10 }}>{main.length ? <Lines>{main.map(row)}</Lines> : <T k="sub">Nothing urgent.</T>}{tidy.length > 0 && <><Link onPress={() => setAll(!all)}>{all ? 'Hide' : 'Show'} {plural(tidy.length, 'thing')} to tidy up when you have time</Link>{all && <Lines>{tidy.map(row)}</Lines>}</>}</View>
}
export function DateTile({ date, color, back }: { date: string; color: string; back: string }) { return <View style={{ width: 50, paddingTop: 6, paddingBottom: 5, borderRadius: 13, alignItems: 'center', backgroundColor: back }}><T maxFontSizeMultiplier={1.2} style={{ fontFamily: face[800], fontSize: 19, lineHeight: 22 }} color={color}>{+date.slice(8)}</T><T maxFontSizeMultiplier={1.2} style={{ fontFamily: face[600], fontSize: 12, lineHeight: 15 }} color={color}>{fmtMonth(date)}</T></View> }
export const Agenda = ({ items, today }: { items: CalItem[]; today: string }) => { const t = useTheme(); return <Lines>{items.map(c => { const s = calState(c, today), f = s === 'late' || (s === 'now' && !c.tentative) ? finishOf(c) : null, text = s === 'now' ? t.warn : t[s]; return <View key={c.key} style={{ paddingVertical: 9, gap: 7 }}><Press scale={.99} onPress={() => open(c.root)} style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}><DateTile date={c.date} color={text} back={t[s] + '22'} /><Grow><T k="strong" numberOfLines={2} color={s === 'done' ? t.soft : t.ink}>{c.label === 'Birthday' ? c.title : c.label}</T><T k="small" numberOfLines={2}>{c.label === 'Birthday' ? 'Birthday' : c.title}</T></Grow><View style={{ alignItems: 'flex-end' }}><T k="small" style={{ fontFamily: face[700] }} color={text}>{CAL_STATES[s]}</T>{c.date !== today && <T k="small">{relative(today, c.date)}</T>}</View></Press>{f && <Row style={{ marginLeft: 63 }}><FinishButton rec={c.rec} f={f} /></Row>}</View> })}</Lines> }
