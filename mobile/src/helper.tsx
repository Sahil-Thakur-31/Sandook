// The page of a cook, cleaner or driver: days off, advances and the month's pay.
import { CalendarOff, HandCoins, Plus } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { View } from 'react-native'
import { absences, advanceLeft, dayOff, monthName, monthOf, nextToPay, payHelper, unpaidMonths, wages, type WageInput } from '../../shared/helpers.ts'
import { isOver } from '../../shared/logic.ts'
import { fieldOf, type Rec } from '../../shared/schema.ts'
import { apply, askDiscard, attempt, useIx, useToday, type Failure } from './data.ts'
import { AddBtn, Due, Edit, Kid } from './detail.tsx'
import { KidDocs } from './files.tsx'
import { FieldRow, openForm } from './form.tsx'
import { Foot, Sheet } from './sheet.tsx'
import { Btn, Call, Card, dots, Fact, Facts, fmtDate, fmtMoney, Item, Lines, Link, Note, plural, Row, Seg, T } from './ui.tsx'

const days = (n: number) => n === .5 ? 'half a day' : plural(n, 'day')
export function Helper({ r }: { r: Rec }) {
  const ix = useIx(), today = useToday(), [pay, setPay] = useState<WageInput['kind'] | ''>(''), [all, setAll] = useState(false), month = nextToPay(ix, r, today), m = monthOf(ix, r, month), late = unpaidMonths(ix, r, today), left = advanceLeft(ix, r.id), off = absences(ix, r.id), paid = wages(ix, r.id), isOff = off.some(a => a.date === today), working = !isOver(r)
  return <><Card title={monthName(month)} late={late.length > 0}>
      <Due big={m.due == null ? 'No pay set' : fmtMoney(m.due)} sub={late.length > 1 ? `${plural(late.length, 'month')} not paid. This is the oldest.` : late.length ? 'Not paid yet' : month > today.slice(0, 7) ? `Next to pay. ${monthName(today.slice(0, 7))} is paid` : 'So far this month'}>{working && <><Btn title="Pay salary" icon={HandCoins} kind="primary" onPress={() => setPay('Salary')} /><Btn title={isOff ? 'Off today, noted' : 'Off today'} icon={CalendarOff} disabled={isOff} onPress={() => { const c = dayOff(ix, r, today); if (c) void attempt(apply(c)) }} /><Btn title="Give advance" icon={Plus} onPress={() => setPay('Advance')} />{r.phone && <Call to={r.phone} name={r.title} button />}</>}</Due>
      <Facts>{m.pay != null && <Fact label="Pay for a month">{fmtMoney(m.pay)}</Fact>}<Fact label="Days off">{`${m.off ? days(m.off) : 'None'}${m.off > 0 && r.days_ok != null ? ` (${r.days_ok} agreed)` : ''}`}</Fact>{m.cut > 0 && <Fact label="Cut for extra days">{fmtMoney(m.cut)}</Fact>}<Fact label="Advance not taken back">{left ? fmtMoney(left) : 'None'}</Fact></Facts></Card>
    <Card title="Days off" action={<AddBtn label="Add a day off" onPress={() => openForm({ type: 'absence', parent: r.id, initial: { title: 'Day off', date: today } })} />}>{off.length ? <Lines>{(all ? off : off.slice(0, 5)).map(a => <Item key={a.id} title={fmtDate(a.date)} sub={dots(a.half ? 'Half day' : a.title !== 'Day off' && a.title, a.notes)} end={<Edit r={a} />} />)}</Lines> : <T k="sub">None noted. Tap “Off today” on the day.</T>}{off.length > 5 && <Link onPress={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${off.length}`}</Link>}</Card>
    <Card title="Paid so far">{paid.length ? <Lines>{paid.map(w => <Kid key={w.id} k={w} sum={w.amount}><T k="sub">{dots(w.kind, w.date && fmtDate(w.date), w.how, w.taken_back && `${fmtMoney(w.taken_back)} taken off the advance`)}</T>{w.notes && <T k="sub">{w.notes}</T>}<KidDocs k={w} /></Kid>)}</Lines> : <T k="sub">Salaries, advances and bonuses collect here.</T>}</Card>
    {pay && <PaySheet r={r} start={pay} onClose={() => setPay('')} />}</>
}
const read = (v: unknown) => { const s = String(v ?? '').replace(/[,₹\s]/g, ''); return s ? +s : null }
function PaySheet({ r, start, onClose }: { r: Rec; start: WageInput['kind']; onClose: () => void }) {
  const ix = useIx(), today = useToday(), left = advanceLeft(ix, r.id), dirty = useRef(false), [kind, setKind] = useState(start), [data, setData] = useState<Record<string, any>>({ month: nextToPay(ix, r, today), date: today, how: null, taken_back: '' }), [own, setOwn] = useState<string | null>(null), [errors, setErrors] = useState<Record<string, string>>({}), [fail, setFail] = useState(''), [busy, setBusy] = useState(false)
  const salary = kind === 'Salary', m = data.month ? monthOf(ix, r, data.month) : null, back = salary ? read(data.taken_back) ?? 0 : 0
  // Worked out until another amount is typed.
  const sum = own ?? (salary && m?.due != null && Number.isFinite(back) ? String(Math.max(0, m.due - back)) : '')
  const put = (k: string, v: unknown) => { dirty.current = true; setFail(''); setErrors(({ [k]: _, ...e }) => e); if (k === 'amount') setOwn(String(v ?? '')); else setData(d => ({ ...d, [k]: v })) }
  async function submit() {
    setFail(''); const wrong: Record<string, string> = {}, amount = read(sum)
    if (amount == null || !Number.isFinite(amount) || amount < 0 || (!amount && !back)) wrong.amount = 'Enter the amount given'
    if (!Number.isFinite(back) || back < 0) wrong.taken_back = 'Enter a number'; else if (back > left) wrong.taken_back = `Only ${fmtMoney(left)} of advance is left`
    if (salary && !data.month) wrong.month = 'Choose the month'
    if (!data.date) wrong.date = 'Choose the day'
    if (Object.keys(wrong).length) { setErrors(wrong); setFail('Check the marked fields.'); return }
    setBusy(true); try { await apply(payHelper(r, { kind, amount: amount!, date: data.date, month: data.month, taken_back: back || null, how: data.how, notes: data.notes })); onClose() } catch (x) { const er = x as Failure; setErrors(er.fields ?? {}); setFail(er.message); setBusy(false) }
  }
  const row = (k: string, hint?: string) => { const f = fieldOf('wage', k)!; return <FieldRow key={k} f={hint ? { ...f, hint } : f} value={k === 'amount' ? sum : data[k]} onChange={v => put(k, v)} error={errors[k]} /> }, guard = () => !dirty.current || askDiscard()
  return <Sheet title={`Pay ${r.title}`} onClose={onClose} guard={guard} foot={<Foot fail={fail}><Btn title="Cancel" style={{ flex: 1 }} onPress={async () => { if (await guard()) onClose() }} /><Btn title={busy ? 'Saving…' : 'Save'} kind="primary" disabled={busy} style={{ flex: 1 }} onPress={() => void submit()} /></Foot>}>
    <Seg label="What is it" value={kind} options={[['Salary', 'Salary'], ['Advance', 'Advance'], ['Bonus', 'Bonus']]} onPick={k => { setKind(k); setOwn(null); setErrors({}) }} />
    {salary && m && <Note>{m.pay == null ? 'No monthly pay is set, so enter the amount.' : `${monthName(m.month)}: ${fmtMoney(m.pay)}${m.cut > 0 ? `, less ${fmtMoney(m.cut)} for ${m.extra} extra ${m.extra === 1 ? 'day' : 'days'} off` : ''}${back > 0 ? `, less ${fmtMoney(back)} of advance` : ''}.`}{m.paid ? ' A salary for this month is noted already.' : ''}</Note>}
    {kind === 'Advance' && left > 0 && <Note>{fmtMoney(left)} of earlier advance has not been taken back.</Note>}
    <View style={{ gap: 16 }}>{salary && row('month')}{salary && left > 0 && row('taken_back', `${fmtMoney(left)} is left. Leave empty to take nothing back`)}{row('amount')}{row('date')}{row('how')}{row('notes')}</View><Row><T k="small"> </T></Row></Sheet>
}
