import { Banknote, CalendarRange, PiggyBank, Wrench, type LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { fullTitle } from '../../shared/logic.ts'
import { buckets, fill, fromOf, spendStats, type Period } from '../../shared/spending.ts'
import { View } from 'react-native'
import { Bars, Columns } from './charts.tsx'
import { open, useIx, useToday } from './data.ts'
import { face, useTheme, type Area } from './theme.ts'
import { base, Card, Empty, fmtDate, fmtMoney, Item, Lines, Link, Mark, Note, Page, plural, Row, Seg, T, Tile } from './ui.tsx'

/** Short amounts for the guide lines: ₹500, ₹2k, ₹1.5L. */
const tiny = (n: number) => n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)}Cr` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)}L` : n >= 1e3 ? `₹${+(n / 1e3).toFixed(1)}k` : `₹${n}`
const SPANS: [Period, string][] = [['90', '3 months'], ['fy', 'This year'], ['365', '12 months'], ['all', 'All']]
export function SpendingPage({ find }: { find: () => void }) {
  const ix = useIx(), today = useToday(), t = useTheme(), [span, setSpan] = useState<Period>('365'), [all, setAll] = useState(false), s = spendStats(ix, fromOf(span, today), today), shown = all ? s.items : s.items.slice(0, 8)
  const said = { '90': 'in the last 3\u00a0months', '365': 'in the last 12\u00a0months', fy: `since 1\u00a0April (FY\u00a0${s.fy})`, all: 'so far' }[span]
  const figure = (I: LucideIcon, area: Area, label: string, n: number) => <View key={label} style={[base(t).card, { flexGrow: 1, flexBasis: '46%', padding: 14, gap: 4 }]}><Mark icon={I} area={area} size={36} /><T numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.4} style={{ fontFamily: face[800], fontSize: 23, lineHeight: 29, letterSpacing: -.6 }}>{fmtMoney(n)}</T><T k="small">{label}</T></View>
  if (!s.year && !s.total && s.first === today) return <Page title="Spending" find={find}><Empty>Amounts collect here as you mark bills paid, save repairs and add what things cost. Nothing extra to fill in.</Empty></Page>
  return <Page title="Spending" find={find} sub="Added up from bills, repairs, things bought and health costs"><Seg label="Period" value={span} options={SPANS} onPick={v => { setSpan(v); setAll(false) }} />
    <Row wrap gap={12} style={{ alignItems: 'stretch' }}>{figure(Banknote, 'money', `Spent ${said}`, s.total)}{figure(CalendarRange, 'app', `Financial year ${s.fy}`, s.year)}{s.upkeep.length > 0 && figure(Wrench, 'home', 'Service and repair, ever', s.upkeep.reduce((n, x) => n + x.value, 0))}{s.claimed > 0 && figure(PiggyBank, 'people', `Back from claims ${said}`, s.claimed)}</Row>
    {s.blank > 0 && <Note>{plural(s.blank, 'payment')} {s.blank === 1 ? 'has' : 'have'} no amount, so {s.blank === 1 ? 'it is' : 'they are'} not counted here.</Note>}
    {s.total > 0 ? <><Card><Columns key={span} title="Over time" sub={`${fmtMoney(s.total)} ${said}. Tap a bar to see its amount.`} points={fill(buckets(span, today, s.first), s.items)} format={fmtMoney} short={tiny} /></Card>
      <Card><Bars title="What it went on" share points={s.kinds.slice(0, 8)} format={fmtMoney} short={tiny} /></Card>
      {s.of.length > 1 && <Card><Bars title="By bill or thing" share points={s.of.slice(0, 8)} format={fmtMoney} short={tiny} /></Card>}
      {s.upkeep.length > 1 && <Card><Bars title="What each thing costs to keep" sub="Service and repair since you added it" points={s.upkeep.slice(0, 8)} format={fmtMoney} short={tiny} /></Card>}</> : <T k="sub">Nothing spent {said}.</T>}
    {s.items.length > 0 && <Card title="Every amount"><Lines>{shown.map(x => <Item key={x.id} mark={<Tile t={x.rec.type} />} title={x.rec.type === 'payment' || x.rec.type === 'service' ? fullTitle(ix, x.rec) : x.rec.title} sub={`${fmtDate(x.date)}, ${x.kind.toLowerCase()}`} end={<T k="strong">{fmtMoney(x.n)}</T>} onPress={() => open(x.of)} />)}</Lines>{s.items.length > 8 && <Link onPress={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${s.items.length}`}</Link>}</Card>}</Page>
}
