import { useState } from 'react'
import { Banknote, CalendarRange, PiggyBank, Wrench, type LucideIcon } from 'lucide-react'
import { fullTitle } from '../shared/logic.ts'
import { buckets, fill, fromOf, spendStats, type Period } from '../shared/spending.ts'
import { Bars, Columns } from './charts.tsx'
import { link, useIx, useToday } from './store.ts'
import { Card, Count, Empty, fmtDate, fmtMoney, Head, plural, Seg, Tile } from './ui.tsx'

/** Short amounts for the guide lines: ₹500, ₹2k, ₹1.5L. */
const tiny = (n: number) => n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)}Cr` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)}L` : n >= 1e3 ? `₹${+(n / 1e3).toFixed(1)}k` : `₹${n}`
const SPANS: [Period, string][] = [['90', '3 months'], ['fy', 'This year'], ['365', '12 months'], ['all', 'All']]

export function SpendingPage() {
  const ix = useIx(), today = useToday(), [span, setSpan] = useState<Period>('365'), [all, setAll] = useState(false), s = spendStats(ix, fromOf(span, today), today)
  const said = { '90': 'in the last 3\u00a0months', '365': 'in the last 12\u00a0months', fy: `since 1\u00a0April (FY\u00a0${s.fy})`, all: 'so far' }[span], shown = all ? s.items : s.items.slice(0, 8)
  const figure = (I: LucideIcon, area: string, label: string, n: number) => <div className="stat" data-area={area} key={label}><span className="stat-top"><span className="tile" aria-hidden><I /></span></span><b><Count n={n} format={fmtMoney} /></b><small>{label}</small></div>
  if (!s.year && !s.total && s.first === today) return <><Head title="Spending" /><Empty>Amounts collect here as you mark bills paid, save repairs and add what things cost. Nothing extra to fill in.</Empty></>
  return <><Head title="Spending" sub="Added up from bills, repairs, things bought and health costs" /><Seg label="Period" value={span} options={SPANS} onPick={v => { setSpan(v); setAll(false) }} />
    <div className="stats">{figure(Banknote, 'money', `Spent ${said}`, s.total)}{figure(CalendarRange, 'app', `Financial year ${s.fy}`, s.year)}{s.upkeep.length > 0 && figure(Wrench, 'home', 'Service and repair, ever', s.upkeep.reduce((n, x) => n + x.value, 0))}{s.claimed > 0 && figure(PiggyBank, 'people', `Back from claims ${said}`, s.claimed)}</div>
    {s.blank > 0 && <p className="note">{plural(s.blank, 'payment')} {s.blank === 1 ? 'has' : 'have'} no amount, so {s.blank === 1 ? 'it is' : 'they are'} not counted here.</p>}
    {s.total > 0 ? <div className="charts">
      <Card><Columns title="Over time" sub={`${fmtMoney(s.total)} ${said}. Tap a bar to see its amount.`} head={['When', 'Spent']} points={fill(buckets(span, today, s.first), s.items)} format={fmtMoney} short={tiny} /></Card>
      <Card><Bars title="What it went on" head={['Kind', 'Spent']} share points={s.kinds.slice(0, 8)} format={fmtMoney} short={tiny} /></Card>
      {s.of.length > 1 && <Card><Bars title="By bill or thing" head={['For', 'Spent']} share points={s.of.slice(0, 8)} format={fmtMoney} short={tiny} /></Card>}
      {s.upkeep.length > 1 && <Card><Bars title="What each thing costs to keep" sub="Service and repair since you added it" head={['Thing', 'Spent']} points={s.upkeep.slice(0, 8)} format={fmtMoney} short={tiny} /></Card>}
    </div> : <p className="sub">Nothing spent {said}.</p>}
    {s.items.length > 0 && <Card title="Every amount"><ul className="list">{shown.map(x => <li key={x.id}><a href={link(x.of)}><Tile t={x.rec.type} /><span className="grow"><strong>{x.rec.type === 'payment' || x.rec.type === 'service' ? fullTitle(ix, x.rec) : x.rec.title}</strong><small>{fmtDate(x.date)}, {x.kind.toLowerCase()}</small></span><strong className="num">{fmtMoney(x.n)}</strong></a></li>)}</ul>{s.items.length > 8 && <button type="button" className="linky" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${s.items.length}`}</button>}</Card>}
  </>
}
