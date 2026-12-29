// Finishing something that was due: paid, serviced, refilled, renewed. One tap when nothing has to be asked, a short form otherwise.
import { Check } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { View } from 'react-native'
import { doFinish, iso, pay, refillUntil, serve, setDate, shortDate, unpaid, type Change, type Finish } from '../../shared/logic.ts'
import { addMonths, periodName } from '../../shared/repeat.ts'
import { fieldOf, type Field, type Rec } from '../../shared/schema.ts'
import { apply, askDiscard, attempt, live, useIx, useToday, type Failure } from './data.ts'
import { FieldRow } from './form.tsx'
import { Foot, Sheet } from './sheet.tsx'
import { Btn, Chip, Chips, fmtDate, plural, Tick } from './ui.tsx'

/** `own` is set when it was started from the record itself rather than from something due. */
export type Act = { rec: Rec; f: Finish; own?: boolean }
const act = live<Act | null>(null)
export const openAct = (a: Act) => act.set(a)
export const ActHost = () => { const a = act.use(); return a && <ActSheet key={a.rec.id + a.f.key} act={a} onClose={() => act.set(null)} /> }
/** Does it straight away, or asks first when something is missing. */
export function begin(rec: Rec, f: Finish) { const c = f.ask ? null : doFinish(rec, f, iso(new Date())); if (c) void attempt(apply(c)); else openAct({ rec, f }) }
export const FinishButton = ({ rec, f, big }: { rec: Rec; f: Finish; big?: boolean }) => <Btn title={f.label + (f.ask ? '…' : '')} icon={Check} label={`${f.label}: ${rec.title}`} kind={big ? 'primary' : 'plain'} small={!big} onPress={() => begin(rec, f)} />

const TITLES: Record<Finish['how'], (r: Rec) => string> = { pay: r => `Payment for ${r.title}`, serve: r => `Service or repair: ${r.title}`, refill: r => `Refilled: ${r.title}`, date: r => `Renewed: ${r.title}`, done: r => r.title }
const of = (type: 'payment' | 'service', keys: string[]) => keys.map(k => fieldOf(type, k)!)
function ActSheet({ act: { rec, f, own }, onClose }: { act: Act; onClose: () => void }) {
  const ix = useIx(), today = useToday(), r = ix.byId.get(rec.id) ?? rec, dirty = useRef(false)
  const [data, setData] = useState<Record<string, any>>(() => f.how === 'pay' ? { date: today, amount: r.varies ? '' : r.amount ?? '', how: r.auto_pay ? 'Auto-pay' : null, on: !!r.next_due } : f.how === 'serve' ? { date: today, title: own ? '' : 'Service', by: r.service_by ?? null, on: !own } : f.how === 'refill' ? { value: refillUntil(r, today) ?? '' } : { value: '' })
  const [errors, setErrors] = useState<Record<string, string>>({}), [fail, setFail] = useState(''), [busy, setBusy] = useState(false)
  const put = (k: string, v: unknown) => { dirty.current = true; setData(d => ({ ...d, [k]: v })); setErrors(({ [k]: _, ...e }) => e) }
  const due: string | null = r.next_due ?? null, late = f.how === 'pay' ? unpaid(r, today).filter(d => d < today) : [], date = fieldOf(r.type, f.key), from = r[f.key] && r[f.key] >= today ? r[f.key] : today
  const fields: Field[] = f.how === 'pay' ? of('payment', [...(data.on ? [] : ['title']), 'amount', 'date', 'how', 'reference']) : f.how === 'serve' ? of('service', ['title', 'date', 'cost', 'by', ...(r.type === 'vehicle' ? ['odometer'] : []), 'kind', 'good_until', 'free', 'notes'])
    : [{ ...date!, key: 'value', label: f.how === 'refill' ? 'It will last until' : date!.label, hint: f.how === 'refill' ? undefined : 'As printed on the new paper', required: true }]
  const schedule = r.type === 'vehicle' ? r.service_due || r.service_every || r.service_km || r.service_due_km : r.service_due || r.service_every
  async function submit() {
    setFail('')
    const wrong: Record<string, string> = {}, n = (k: string) => { const s = String(data[k] ?? '').replace(/[,₹\s]/g, ''); if (!s) return null; const v = +s; if (!Number.isFinite(v) || v < 0) wrong[k] = 'Enter a number'; return v }, amount = n('amount'), cost = n('cost'), odometer = n('odometer')
    if ((f.how === 'refill' || f.how === 'date') && !data.value) wrong.value = 'Choose the new date'
    if (f.how === 'serve' && !String(data.title ?? '').trim()) wrong.title = 'Say what was done'
    if (Object.keys(wrong).length) { setErrors(wrong); setFail('Check the marked fields.'); return }
    const c: Change = f.how === 'pay' ? pay(r, today, { amount, date: data.date, how: data.how, reference: data.reference, title: data.on ? undefined : data.title, covers: !!data.on && !!due })
      : f.how === 'serve' ? serve(r, today, { title: data.title, date: data.date, cost, by: data.by, odometer, kind: data.kind, good_until: data.good_until || null, free: data.free, notes: data.notes, regular: !!data.on && !!schedule }) : setDate(r, f.key, data.value, `${r.title}: ${date!.label.toLowerCase()} ${shortDate(data.value)}`)
    setBusy(true); try { await apply(c); onClose() } catch (x) { const er = x as Failure; setErrors(er.fields ?? {}); setFail(Object.keys(er.fields ?? {}).length ? 'Check the marked fields.' : er.message); setBusy(false) }
  }
  const guard = () => !dirty.current || askDiscard()
  return <Sheet title={TITLES[f.how](r)} onClose={onClose} guard={guard} foot={<Foot fail={fail}><Btn title="Cancel" style={{ flex: 1 }} onPress={async () => { if (await guard()) onClose() }} /><Btn title={busy ? 'Saving…' : 'Save'} kind="primary" disabled={busy} style={{ flex: 1 }} onPress={() => void submit()} /></Foot>}>
    {f.how === 'pay' && due && <Tick block on={!!data.on} onChange={v => put('on', v)} title={`This is the one due ${fmtDate(due)}${r.every && r.every !== 'One time' ? ` (${periodName(due, r.every)})` : ''}`} about={late.length > 1 ? `${plural(late.length, 'payment')} are late. The oldest is settled first.` : 'The due date moves on when this is ticked.'} />}
    {f.how === 'serve' && schedule && <Tick block on={!!data.on} onChange={v => put('on', v)} title="This was the regular service" about="The next one is counted from this day. Leave it off for a repair." />}
    {f.how === 'date' && <Chips>{[6, 12, 24, 36, 60, 120].map(m => { const to = addMonths(from, m); return <Chip key={m} title={m < 12 ? `${m} months` : plural(m / 12, 'year')} on={data.value === to} onPress={() => put('value', to)} /> })}</Chips>}
    <View style={{ gap: 16 }}>{fields.map(x => <FieldRow key={x.key} f={x} value={data[x.key]} onChange={v => put(x.key, v)} error={errors[x.key]} />)}</View></Sheet>
}
