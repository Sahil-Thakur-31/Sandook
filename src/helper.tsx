// The page of a cook, cleaner or driver: days off, advances and the month's pay.
import { CalendarOff, HandCoins, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { absences, advanceLeft, dayOff, monthName, monthOf, nextToPay, payHelper, unpaidMonths, wages, type WageInput } from '../shared/helpers.ts'
import { isOver } from '../shared/logic.ts'
import { fieldOf, type Rec } from '../shared/schema.ts'
import { Edit, KidDocs } from './detail.tsx'
import { openForm } from './files.tsx'
import { FieldRow, unreadable } from './form.tsx'
import { apply, askDiscard, attempt, useIx, useToday, type ApiError } from './store.ts'
import { Call, Card, Dialog, fmtDate, fmtMoney, plural, Seg } from './ui.tsx'

const days = (n: number) => n === .5 ? 'half a day' : `${n}\u00a0${n === 1 ? 'day' : 'days'}`
const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => <div><dt>{label}</dt><dd>{children}</dd></div>
export function Helper({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday(), [pay, setPay] = useState<WageInput['kind'] | ''>(''), [all, setAll] = useState(false), month = nextToPay(ix, r, today), m = monthOf(ix, r, month), late = unpaidMonths(ix, r, today), left = advanceLeft(ix, r.id), off = absences(ix, r.id), paid = wages(ix, r.id), isOff = off.some(a => a.date === today), working = !isOver(r)
  return <>
    <Card title={monthName(month)} className={late.length ? 'late-card' : ''}>
      <div className="duecard"><div className="grow"><p className="big">{m.due == null ? 'No pay set' : fmtMoney(m.due)}</p><p className="sub">{late.length > 1 ? `${plural(late.length, 'month')} not paid. This is the oldest.` : late.length ? 'Not paid yet' : month > today.slice(0, 7) ? `Next to pay. ${monthName(today.slice(0, 7))} is paid` : 'So far this month'}</p></div>{working && <button type="button" className="primary" onClick={() => setPay('Salary')}><HandCoins size={16} aria-hidden />Pay salary</button>}</div>
      {working && <div className="row wrap"><button type="button" disabled={isOff} onClick={() => { const c = dayOff(ix, r, today); if (c) void attempt(apply(c)) }}><CalendarOff size={16} aria-hidden />{isOff ? 'Off today, noted' : 'Off today'}</button><button type="button" onClick={() => setPay('Advance')}><Plus size={16} aria-hidden />Give advance</button>{r.phone && <Call to={r.phone} name={r.title} button />}</div>}
      <dl className="facts">{m.pay != null && <Fact label="Pay for a month">{fmtMoney(m.pay)}</Fact>}<Fact label="Days off">{m.off ? days(m.off) : 'None'}{m.off > 0 && r.days_ok != null && ` (${r.days_ok} agreed)`}</Fact>{m.cut > 0 && <Fact label="Cut for extra days">{fmtMoney(m.cut)}</Fact>}<Fact label="Advance not taken back">{left ? fmtMoney(left) : 'None'}</Fact></dl>
    </Card>
    <Card title="Days off" action={<button type="button" onClick={() => openForm({ type: 'absence', parent: r.id, initial: { title: 'Day off', date: today } })}><Plus size={15} aria-hidden />Add</button>}>{off.length ? <ul className="rows">{(all ? off : off.slice(0, 5)).map(a => <li key={a.id}><span className="grow"><strong>{fmtDate(a.date)}</strong><small className="about">{[a.half ? 'Half day' : a.title !== 'Day off' && a.title, a.notes].filter(Boolean).join('\u00a0· ')}</small></span><Edit r={a} /></li>)}</ul> : <p className="sub">None noted. Tap “Off today” on the day.</p>}{off.length > 5 && <button type="button" className="linky" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${off.length}`}</button>}</Card>
    <Card title="Paid so far">{paid.length ? <ul className="rows">{paid.map(w => <li key={w.id}><div className="grow"><strong>{w.title}</strong>{w.amount != null && <strong className="num">{fmtMoney(w.amount)}</strong>}<p className="sub">{[w.kind, w.date && fmtDate(w.date), w.how, w.taken_back && `${fmtMoney(w.taken_back)} taken off the advance`].filter(Boolean).join('\u00a0· ')}</p>{w.notes && <p className="prewrap sub">{w.notes}</p>}<KidDocs k={w} /></div><Edit r={w} /></li>)}</ul> : <p className="sub">Salaries, advances and bonuses collect here.</p>}</Card>
    {pay && <PayDialog r={r} start={pay} onClose={() => setPay('')} />}</>
}

const KINDS = [['Salary', 'Salary'], ['Advance', 'Advance'], ['Bonus', 'Bonus']] as const
const read = (v: unknown) => { const s = String(v ?? '').replace(/[,₹\s]/g, ''); return s ? +s : null }
function PayDialog({ r, start, onClose }: { r: Rec; start: WageInput['kind']; onClose: () => void }) {
  const ix = useIx(), today = useToday(), left = advanceLeft(ix, r.id), form = useRef<HTMLFormElement>(null), dirty = useRef(false), [kind, setKind] = useState(start), [data, setData] = useState<Record<string, any>>({ month: nextToPay(ix, r, today), date: today, how: null, taken_back: '' }), [own, setOwn] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({}), [fail, setFail] = useState(''), [busy, setBusy] = useState(false), [tries, setTries] = useState(0)
  useEffect(() => { if (tries) form.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus() }, [tries])
  const salary = kind === 'Salary', m = data.month ? monthOf(ix, r, data.month) : null, back = salary ? read(data.taken_back) ?? 0 : 0
  // Worked out until another amount is typed.
  const sum = own ?? (salary && m?.due != null && Number.isFinite(back) ? String(Math.max(0, m.due - back)) : '')
  const put = (k: string, v: unknown) => { dirty.current = true; setFail(''); setErrors(({ [k]: _, ...e }) => e); k === 'amount' ? setOwn(String(v ?? '')) : setData(d => ({ ...d, [k]: v })) }
  async function submit(e: FormEvent) {
    e.preventDefault(); setFail('')
    const wrong: Record<string, string> = Object.fromEntries(unreadable(form.current).map(x => [x.name, 'This is not a complete, valid date'])), amount = read(sum)
    if (amount == null || !Number.isFinite(amount) || amount < 0 || (!amount && !back)) wrong.amount = 'Enter the amount given'
    if (!Number.isFinite(back) || back < 0) wrong.taken_back = 'Enter a number'; else if (back > left) wrong.taken_back = `Only ${fmtMoney(left)} of advance is left`
    if (salary && !data.month) wrong.month ??= 'Choose the month'
    if (!data.date) wrong.date ??= 'Choose the day'
    if (Object.keys(wrong).length) { setErrors(wrong); setFail('Check the marked fields.'); setTries(t => t + 1); return }
    setBusy(true)
    try { await apply(payHelper(r, { kind, amount: amount!, date: data.date, month: data.month, taken_back: back || null, how: data.how, notes: data.notes })); onClose() } catch (x) { const er = x as ApiError; setErrors(er.fields ?? {}); setFail(er.message); setBusy(false); setTries(t => t + 1) }
  }
  const row = (k: string, hint?: string) => { const f = fieldOf('wage', k)!; return <FieldRow key={k} f={hint ? { ...f, hint } : f} value={k === 'amount' ? sum : data[k]} onChange={v => put(k, v)} error={errors[k]} /> }
  return <Dialog title={`Pay ${r.title}`} onClose={onClose} guard={() => !dirty.current || askDiscard()}><form ref={form} onSubmit={submit} noValidate><div className="dialog-body">
      <Seg label="What is it" value={kind} options={KINDS} onPick={k => { setKind(k); setOwn(null); setErrors({}) }} />
      {salary && m && <p className="note">{m.pay == null ? 'No monthly pay is set, so enter the amount.' : <>{monthName(m.month)}: {fmtMoney(m.pay)}{m.cut > 0 && `, less ${fmtMoney(m.cut)} for ${m.extra} extra ${m.extra === 1 ? 'day' : 'days'} off`}{back > 0 && `, less ${fmtMoney(back)} of advance`}.</>}{m.paid && ' A salary for this month is noted already.'}</p>}
      {kind === 'Advance' && left > 0 && <p className="note">{fmtMoney(left)} of earlier advance has not been taken back.</p>}
      <div className="fields">{salary && row('month')}{salary && left > 0 && row('taken_back', `${fmtMoney(left)} is left. Leave empty to take nothing back`)}{row('amount')}{row('date')}{row('how')}{row('notes')}</div>
    </div><div className="dialog-foot">{fail && <p className="error" role="alert">{fail}</p>}<button type="button" onClick={async () => { if (!dirty.current || await askDiscard()) onClose() }}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div></form></Dialog>
}
