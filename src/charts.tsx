import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ticks } from '../shared/insights.ts'
import { useSeen } from './motion.ts'

/** long is the full name shown when a bar is chosen, note anything else worth saying about it. */
export type Pt = { label: string; value: number; long?: string; note?: string }
type Unit = 'number' | 'count' | 'minutes'
type Common = { title: string; sub?: ReactNode; points: Pt[]; format?: (n: number) => string; head: [string, string]; unit?: Unit }
/** Every chart carries the same numbers as a table, so nothing depends on seeing the picture. */
const Figure = ({ title, sub, head, rows, children }: { title: string; sub?: ReactNode; head: [string, string]; rows: [string, string][]; children: ReactNode }) => { const [ref, seen] = useSeen<HTMLElement>(); return <figure ref={ref} className={`chart ${seen ? '' : 'wait'}`}><figcaption><strong>{title}</strong>{sub && <span>{sub}</span>}</figcaption>{children}<details><summary>Show as table</summary><table><thead><tr><th>{head[0]}</th><th>{head[1]}</th></tr></thead><tbody>{rows.map((r, i) => <tr key={i}><td>{r[0]}</td><td className="num">{r[1]}</td></tr>)}</tbody></table></details></figure> }

export function Line({ title, sub, points, max, format = String, head, unit }: Common & { max?: number }) {
  const [at, setAt] = useState<number | null>(null), fill = useId(), [W, setW] = useState(560), plot = useRef<HTMLDivElement>(null), H = 200, L = 40, R = 52, T = 14, B = 28
  // Drawn at the width it is shown, so labels keep their size on a phone.
  useLayoutEffect(() => { const el = plot.current!, fit = () => setW(Math.max(240, Math.round(el.clientWidth)) || 560), o = new ResizeObserver(fit); fit(); o.observe(el); return () => o.disconnect() }, [])
  const marks = ticks(max ?? Math.max(...points.map(p => p.value)), unit), top = marks.at(-1)!, low = Math.min(0, ...points.map(p => p.value)), lo = low < 0 ? -ticks(-low, unit).at(-1)! : 0
  const x = (i: number) => points.length === 1 ? (L + W - R) / 2 : L + (i / (points.length - 1)) * (W - L - R), y = (v: number) => T + (1 - (v - lo) / (top - lo || 1)) * (H - T - B)
  const last = points.length - 1, tip = at === null ? null : points[at]
  const move = (e: React.PointerEvent<SVGSVGElement>) => { const b = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W; let best = 0; points.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i }); setAt(best) }
  return <Figure title={title} sub={sub} head={head} rows={points.map(p => [p.label, format(p.value)])}><div className="plot" ref={plot}>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}. ${points.map(p => `${p.label}: ${format(p.value)}`).join(', ')}`} onPointerDown={move} onPointerMove={move} onPointerLeave={e => { if (e.pointerType === 'mouse') setAt(null) }}>
      {[...(lo < 0 ? [lo] : []), ...marks].map(v => <g key={v}><line className={v === lo ? 'axis' : 'gridline'} x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text x={L - 8} y={y(v) + 4} textAnchor="end">{format(v)}</text></g>)}
      {tip && <line className="axis" x1={x(at!)} x2={x(at!)} y1={T} y2={H - B} />}
      <defs><linearGradient id={fill} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--series)" stopOpacity=".22" /><stop offset="1" stopColor="var(--series)" stopOpacity="0" /></linearGradient></defs>
      {points.length > 1 && <polygon className="under" fill={`url(#${fill})`} points={`${x(0)},${y(lo)} ${points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} ${x(last)},${y(lo)}`} />}
      <polyline className="series" pathLength={1} points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />
      {points.map((p, i) => (i === last || i === at || points.length < 13) && <circle key={i} className="dot" style={{ '--n': i / Math.max(1, last) } as CSSProperties} cx={x(i)} cy={y(p.value)} r={i === at ? 5.5 : 4.5} />)}
      <text className="end" x={x(last) + 10} y={y(points[last].value) + 4}>{format(points[last].value)}</text>
      <text x={x(0)} y={H - 8} textAnchor={points.length === 1 ? 'middle' : 'start'}>{points[0].label}</text>{last > 0 && <text x={x(last)} y={H - 8} textAnchor="end">{points[last].label}</text>}
    </svg>
    {tip && <div className="tip" style={{ left: `${(x(at!) / W) * 100}%`, top: `${(y(tip.value) / H) * 100}%` }}><strong>{format(tip.value)}</strong><span>{tip.long ?? tip.label}</span>{tip.note && <span>{tip.note}</span>}</div>}
  </div></Figure>
}
/** Which bar is chosen: by pointing, tapping, sliding a finger across, or with the arrow keys. */
function useChoice(n: number, rows: boolean) {
  const [at, setAt] = useState<number | null>(null), was = useRef<number | null>(null)
  const near = (e: React.PointerEvent<HTMLElement>) => { const b = e.currentTarget.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, Math.floor(rows ? (e.clientY - b.top) / b.height * n : (e.clientX - b.left) / b.width * n))) }
  return { at: at !== null && at < n ? at : null, on: { tabIndex: 0,
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => { was.current = at; setAt(near(e)) }, onPointerMove: (e: React.PointerEvent<HTMLElement>) => { if (e.pointerType === 'mouse' || !rows) setAt(near(e)) },
    // Tapping the chosen bar again lets go of it.
    onClick: () => { if (matchMedia('(hover: none)').matches && was.current === at) setAt(null) },
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => { if (e.pointerType === 'mouse') setAt(null) }, onBlur: () => setAt(null),
    onKeyDown: (e: React.KeyboardEvent) => { const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); setAt(x => x === null ? d > 0 ? 0 : n - 1 : Math.max(0, Math.min(n - 1, x + d))) } else if (e.key === 'Escape') setAt(null) } } }
}
/** One bar a row, with its value beside the name. Faint lines mark round values below. */
export function Bars({ title, sub, points, format = String, head, unit, short = format, share }: Common & { short?: (n: number) => string; share?: boolean }) {
  const marks = ticks(Math.max(0, ...points.map(p => p.value)), unit), top = marks.at(-1)!, total = points.reduce((n, p) => n + p.value, 0), { at, on } = useChoice(points.length, true)
  return <Figure title={title} sub={sub} head={head} rows={points.map(p => [p.long ?? p.label, format(p.value)])}><div className="bars"><div className="guides" aria-hidden>{marks.map(m => <i key={m} style={{ left: `${m / top * 100}%` }}><span>{short(m)}</span></i>)}</div>
    <div className={`barrows ${at === null ? '' : 'chosen'}`} role="group" aria-label={`${title}. Use the arrow keys to read each bar.`} {...on}>{points.map((p, i) => <div key={p.label} className={i === at ? 'on' : ''} style={{ '--n': i } as CSSProperties}><span>{p.label}</span><em>{format(p.value)}{i === at && share && total > 0 && <small>{Math.round(p.value / total * 100)}%</small>}</em><b>{p.value > 0 && <i style={{ width: `${(p.value / top) * 100}%` }} />}</b>{p.note && <small>{p.note}</small>}</div>)}</div></div><Said p={at === null ? null : points[at]} format={format} /></Figure>
}
const Said = ({ p, format }: { p: Pt | null; format: (n: number) => string }) => <span className="sr" role="status">{p && `${p.long ?? p.label}: ${format(p.value)}`}</span>
/** Bars over time. The chosen one shows its own value. */
export function Columns({ title, sub, points, format = String, head, unit, short = format }: Common & { short?: (n: number) => string }) {
  const marks = ticks(Math.max(0, ...points.map(p => p.value)), unit), top = marks.at(-1)!, n = points.length, { at, on } = useChoice(n, false), p = at === null ? null : points[at], gap = Math.ceil(n / 6)
  return <Figure title={title} sub={sub} head={head} rows={points.map(p => [p.long ?? p.label, format(p.value)])}><div className="cols">
    <div className="colmarks" aria-hidden>{marks.map(m => <i key={m} style={{ bottom: `${m / top * 100}%` }}><span>{short(m)}</span></i>)}</div>
    <div className={`columns ${p ? 'chosen' : ''}`} role="group" aria-label={`${title}. Use the arrow keys to read each bar.`} {...on}>{points.map((p, i) => <div key={i} className={i === at ? 'on' : ''} style={{ '--n': i } as CSSProperties}><i style={{ height: `${(p.value / top) * 100}%` }} /></div>)}
      {p && <div className="tip" style={{ left: `clamp(62px, ${(at! + .5) / n * 100}%, calc(100% - 62px))`, top: `${(1 - p.value / top) * 100}%` }}><strong>{format(p.value)}</strong><span>{p.long ?? p.label}</span>{p.note && <span>{p.note}</span>}</div>}</div>
    <div className="colx" aria-hidden>{points.map((p, i) => <span key={i}>{(n - 1 - i) % gap === 0 && <span>{p.label}</span>}</span>)}</div></div><Said p={p} format={format} /></Figure>
}
/** How far through something is: done, under way, and what is left. */
export function Progress({ rows }: { rows: { label: ReactNode; key: string; total: number; learnt: number; learning: number }[] }) {
  return <ul className="meters">{rows.map(r => <li key={r.key}><span>{r.label}</span><em>{r.learnt} of {r.total}</em><b aria-hidden>{r.learnt > 0 && <i style={{ flexGrow: r.learnt }} />}{r.learning > 0 && <i className="half" style={{ flexGrow: r.learning }} />}{r.total > r.learnt + r.learning && <i className="left" style={{ flexGrow: r.total - r.learnt - r.learning }} />}</b></li>)}</ul>
}
