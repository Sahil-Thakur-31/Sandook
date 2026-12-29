import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ticks } from '../shared/spending.ts'
import { useSeen } from './motion.ts'

/** long is the full name shown when a bar is chosen, note anything else worth saying about it. */
export type Pt = { label: string; value: number; long?: string; note?: string }
type Unit = 'number' | 'count'
type Common = { title: string; sub?: ReactNode; points: Pt[]; format?: (n: number) => string; head: [string, string]; unit?: Unit }
/** Every chart carries the same numbers as a table, so nothing depends on seeing the picture. */
const Figure = ({ title, sub, head, rows, children }: { title: string; sub?: ReactNode; head: [string, string]; rows: [string, string][]; children: ReactNode }) => { const [ref, seen] = useSeen<HTMLElement>(); return <figure ref={ref} className={`chart ${seen ? '' : 'wait'}`}><figcaption><strong>{title}</strong>{sub && <span>{sub}</span>}</figcaption>{children}<details><summary>Show as table</summary><table><thead><tr><th>{head[0]}</th><th>{head[1]}</th></tr></thead><tbody>{rows.map((r, i) => <tr key={i}><td>{r[0]}</td><td className="num">{r[1]}</td></tr>)}</tbody></table></details></figure> }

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
