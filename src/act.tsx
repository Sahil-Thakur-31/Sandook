// Finishing something that was due: paid, serviced, refilled, renewed. One tap when nothing has to be asked, a short form otherwise.
import { Check } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { doFinish, iso, pay, refillUntil, serve, setDate, shortDate, unpaid, type Change, type Finish } from '../shared/logic.ts'
import { addMonths, periodName } from '../shared/repeat.ts'
import { fieldOf, type Field, type Rec } from '../shared/schema.ts'
import { openAct, type Act } from './files.tsx'
import { FieldRow, unreadable } from './form.tsx'
import { apply, askDiscard, attempt, useIx, useToday, type ApiError } from './store.ts'
import { Dialog, fmtDate, plural } from './ui.tsx'

/** Does it straight away, or asks first when something is missing. */
export function begin(rec: Rec, f: Finish) {
  const c = f.ask ? null : doFinish(rec, f, iso(new Date()))
  c ? void attempt(apply(c)) : openAct({ rec, f })
}
export const FinishButton = ({ rec, f, big }: { rec: Rec; f: Finish; big?: boolean }) => <button type="button" className={big ? 'primary' : 'finish'} aria-label={`${f.label}: ${rec.title}`} onClick={() => begin(rec, f)}><Check size={15} strokeWidth={2.6} aria-hidden />{f.label}{f.ask ? '…' : ''}</button>

const TITLES: Record<Finish['how'], (r: Rec) => string> = { pay: r => `Payment for ${r.title}`, serve: r => `Service or repair: ${r.title}`, refill: r => `Refilled: ${r.title}`, date: r => `Renewed: ${r.title}`, done: r => r.title }
const of = (type: 'payment' | 'service', keys: string[]) => keys.map(k => fieldOf(type, k)!)

export function ActDialog({ act, onClose }: { act: Act; onClose: () => void }) {
  const ix = useIx(), today = useToday(), { f, own } = act, r = ix.byId.get(act.rec.id) ?? act.rec, form = useRef<HTMLFormElement>(null), dirty = useRef(false)
  const [data, setData] = useState<Record<string, any>>(() => f.how === 'pay' ? { date: today, amount: r.varies ? '' : r.amount ?? '', how: r.auto_pay ? 'Auto-pay' : null, on: !!r.next_due }
    : f.how === 'serve' ? { date: today, title: own ? '' : 'Service', by: r.service_by ?? null, on: !own } : f.how === 'refill' ? { value: refillUntil(r, today) ?? '' } : { value: '' })
  const [errors, setErrors] = useState<Record<string, string>>({}), [fail, setFail] = useState(''), [busy, setBusy] = useState(false), [tries, setTries] = useState(0)
  useEffect(() => { if (tries) form.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus() }, [tries])
  const put = (k: string, v: unknown) => { dirty.current = true; setData(d => ({ ...d, [k]: v })); setErrors(({ [k]: _, ...e }) => e) }
  const due: string | null = r.next_due ?? null, late = f.how === 'pay' ? unpaid(r, today).filter(d => d < today) : []
  const date = fieldOf(r.type, f.key), base = r[f.key] && r[f.key] >= today ? r[f.key] : today
  const fields: Field[] = f.how === 'pay' ? of('payment', [...(data.on ? [] : ['title']), 'amount', 'date', 'how', 'reference']) : f.how === 'serve' ? of('service', ['title', 'date', 'cost', 'by', ...(r.type === 'vehicle' ? ['odometer'] : []), 'kind', 'good_until', 'free', 'notes'])
    : [{ ...date!, key: 'value', label: f.how === 'refill' ? 'It will last until' : date!.label, hint: f.how === 'refill' ? undefined : 'As printed on the new paper', required: true }]
  const schedule = r.type === 'vehicle' ? r.service_due || r.service_every || r.service_km || r.service_due_km : r.service_due || r.service_every

  async function submit(e: FormEvent) {
    e.preventDefault(); setFail('')
    const wrong: Record<string, string> = Object.fromEntries(unreadable(form.current).map(x => [x.name, 'This is not a complete, valid date'])), n = (k: string) => { const s = String(data[k] ?? '').replace(/[,₹\s]/g, ''); if (!s) return null; const v = +s; if (!Number.isFinite(v) || v < 0) wrong[k] = 'Enter a number'; return v }
    const amount = n('amount'), cost = n('cost'), odometer = n('odometer')
    if ((f.how === 'refill' || f.how === 'date') && !data.value) wrong.value ??= 'Choose the new date'
    if (f.how === 'serve' && !String(data.title ?? '').trim()) wrong.title = 'Say what was done'
    if (Object.keys(wrong).length) { setErrors(wrong); setFail('Check the marked fields.'); setTries(t => t + 1); return }
    const c: Change = f.how === 'pay' ? pay(r, today, { amount, date: data.date, how: data.how, reference: data.reference, title: data.on ? undefined : data.title, covers: !!data.on && !!due })
      : f.how === 'serve' ? serve(r, today, { title: data.title, date: data.date, cost, by: data.by, odometer, kind: data.kind, good_until: data.good_until || null, free: data.free, notes: data.notes, regular: !!data.on && !!schedule })
        : setDate(r, f.key, data.value, `${r.title}: ${date!.label.toLowerCase()} ${shortDate(data.value)}`)
    setBusy(true)
    try { await apply(c); onClose(); act.then?.(c.say) } catch (x) { const er = x as ApiError; setErrors(er.fields ?? {}); setFail(Object.keys(er.fields ?? {}).length ? 'Check the marked fields.' : er.message); setBusy(false); setTries(t => t + 1) }
  }
  return <Dialog title={TITLES[f.how](r)} onClose={onClose} guard={() => !dirty.current || askDiscard()}><form ref={form} onSubmit={submit} noValidate>
    <div className="dialog-body">
      {f.how === 'pay' && due && <label className="check block"><input type="checkbox" checked={!!data.on} onChange={e => put('on', e.target.checked)} /><span>This is the one due {fmtDate(due)}{r.every && r.every !== 'One time' ? ` (${periodName(due, r.every)})` : ''}<small className="about">{late.length > 1 ? `${plural(late.length, 'payment')} are late. The oldest is settled first.` : 'The due date moves on when this is ticked.'}</small></span></label>}
      {f.how === 'serve' && schedule && <label className="check block"><input type="checkbox" checked={!!data.on} onChange={e => put('on', e.target.checked)} /><span>This was the regular service<small className="about">The next one is counted from this day. Leave it off for a repair.</small></span></label>}
      {f.how === 'date' && <div className="chips" role="group" aria-label="Common periods">{[6, 12, 24, 36, 60, 120].map(m => { const to = addMonths(base, m); return <button type="button" className="chip" key={m} aria-pressed={data.value === to} onClick={() => put('value', to)}>{m < 12 ? `${m} months` : plural(m / 12, 'year')}</button> })}</div>}
      <div className="fields">{fields.map(x => <FieldRow key={x.key} f={x} value={data[x.key]} onChange={v => put(x.key, v)} error={errors[x.key]} />)}</div>
    </div>
    <div className="dialog-foot">{fail && <p className="error" role="alert">{fail}</p>}<button type="button" onClick={async () => { if (!dirty.current || await askDiscard()) onClose() }}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>
  </form></Dialog>
}
