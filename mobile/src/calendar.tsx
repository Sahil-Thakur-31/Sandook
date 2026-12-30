import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { PanResponder, View } from 'react-native'
import { addDays, calendar, CAL_STATES, calState, toIcs, type CalItem, type CalState } from '../../shared/logic.ts'
import { attempt, toast, useIx, useLocal, useToday } from './data.ts'
import { openCalendar } from './files.tsx'
import { gridStart, MONTHS, shift, stateColor } from './pick.tsx'
import { Foot, Sheet } from './sheet.tsx'
import { face, useTheme } from './theme.ts'
import { Agenda, DateTile } from './today.tsx'
import { Act, Btn, Card, fmtDate, fmtTime, Grow, IconBtn, Link, Page, plural, Press, Row, T, Tick } from './ui.tsx'

const STATES = Object.keys(CAL_STATES) as CalState[]
/** How many of these are in each state, the most pressing first. */
const tally = (cs: CalItem[], today: string) => STATES.map(s => [s, cs.filter(c => calState(c, today) === s).length] as const).filter(([, n]) => n)
export function CalendarPage({ find }: { find: () => void }) {
  const ix = useIx(), today = useToday(), t = useTheme(), [ym, setYm] = useState(today.slice(0, 7)), [day, setDay] = useState(''), [sending, setSending] = useState(false)
  const items = calendar(ix, today), first = ym + '-01', start = gridStart(ym), last = addDays(shift(ym, 1) + '-01', -1), lead = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7, weeks = Math.ceil((lead + +last.slice(8)) / 7)
  const month = items.filter(c => c.date <= last && (c.end ?? c.date) >= first), on = (d: string) => items.filter(c => c.date === d || (c.end && c.date <= d && c.end >= d)), show = (to: string) => { setDay(''); setYm(to) }, listed = day ? on(day) : month, ahead = items.filter(c => c.date >= today && !c.done && !c.tentative)
  // Swiping sideways turns the month.
  const turn = useRef(show); turn.current = show; const at = useRef(ym); at.current = ym
  const swipe = useRef(PanResponder.create({ onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 18 && Math.abs(g.dx) > 2 * Math.abs(g.dy), onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 50) turn.current(shift(at.current, g.dx < 0 ? 1 : -1)) } })).current
  return <Page title="Calendar" find={find} actions={<Act label="Add to calendar app" icon={CalendarPlus} onPress={() => ahead.length ? setSending(true) : toast('No upcoming dates yet. Add a bill or an expiry date first.')} />}>
    <Card title={`${MONTHS[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`} action={<Row gap={0}><IconBtn icon={ChevronLeft} label="Previous month" onPress={() => show(shift(ym, -1))} /><Btn small title="Today" onPress={() => show(today.slice(0, 7))} /><IconBtn icon={ChevronRight} label="Next month" onPress={() => show(shift(ym, 1))} /></Row>}>
      <View {...swipe.panHandlers} style={{ gap: 4 }}><Row gap={0}>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <T key={d} k="small" maxFontSizeMultiplier={1.1} style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>{d}</T>)}</Row>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i)).map(d => {
          const cs = on(d), parts = tally(cs, today), out = d.slice(0, 7) !== ym, said = parts.map(([s, n]) => `${n} ${CAL_STATES[s].toLowerCase()}`).join(', ')
          return <View key={d} style={{ width: `${100 / 7}%`, padding: 1.5 }}><Press plain disabled={!cs.length} accessibilityLabel={`${fmtDate(d)}${cs.length ? `: ${plural(cs.length, 'event')}, ${said}` : ''}`} accessibilityState={{ selected: d === day }} onPress={() => setDay(d === day ? '' : d)} style={{ height: 52, borderRadius: 12, alignItems: 'center', paddingTop: 6, gap: 3, backgroundColor: d === day ? t.wash : cs.length ? t.sunk : undefined, borderWidth: d === today || d === day ? 1.5 : 0, borderColor: t.accent }}>
            <T maxFontSizeMultiplier={1.2} style={{ fontFamily: face[d === today ? 800 : 500], fontSize: 15, lineHeight: 19 }} color={out ? t.edge : t.ink}>{+d.slice(8)}</T>
            {cs.length > 0 && <Row gap={2}>{cs.length > 3 ? <T maxFontSizeMultiplier={1.1} style={{ fontFamily: face[700], fontSize: 12, lineHeight: 14 }} color={stateColor(t, parts[0][0])}>{cs.length}</T> : cs.map((c, i) => <View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: stateColor(t, calState(c, today)) }} />)}</Row>}</Press></View> })}</View></View>
      <Row wrap gap={14}>{STATES.map(s => <Row key={s} gap={5}><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: stateColor(t, s) }} /><T k="small">{CAL_STATES[s]} <T k="small" style={{ fontFamily: face[700] }} color={t.ink}>{month.filter(c => calState(c, today) === s).length}</T></T></Row>)}</Row></Card>
    <Card title={day ? fmtDate(day) : 'This month'} action={day ? <Btn small title="Show whole month" onPress={() => setDay('')} /> : undefined}>{listed.length ? <Agenda items={listed} today={today} /> : <T k="sub">No dates this month.</T>}</Card>
    <T k="sub">To be told on the morning something is due, turn on <Link to="settings">reminders</Link>.</T>{sending && <SendDates items={ahead} onClose={() => setSending(false)} />}</Page>
}
/** Dates already handed to the calendar on this phone are not added twice. A moved date counts as new. */
function SendDates({ items, onClose }: { items: CalItem[]; onClose: () => void }) {
  const [before, keep] = useLocal<string[]>('calendar-sent', []), [sent] = useState(() => new Set(before)), [on, setOn] = useState(() => new Set(items.filter(c => !sent.has(c.key)).map(c => c.key))), all = on.size === items.length, t = useTheme()
  const flip = (k: string) => setOn(s => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n })
  const send = async () => { if (await attempt(openCalendar(toIcs(items.filter(c => on.has(c.key)), new Date())).then(() => true))) { keep(items.filter(c => sent.has(c.key) || on.has(c.key)).map(c => c.key)); onClose() } }
  return <Sheet title="Choose dates to add" onClose={onClose} foot={<Foot><Btn title="Cancel" style={{ flex: 1 }} onPress={onClose} /><Btn kind="primary" style={{ flex: 1 }} disabled={!on.size} title={on.size ? `Add ${plural(on.size, 'date')}` : 'Nothing selected'} onPress={() => void send()} /></Foot>}>
    <Tick title="Select all" on={all} some={on.size > 0 && !all} onChange={() => setOn(new Set(all ? [] : items.map(c => c.key)))} end={<T k="small">{on.size} of {items.length}</T>} />
    <View style={{ gap: 6 }}>{items.map(c => <Tick key={c.key} on={on.has(c.key)} onChange={() => flip(c.key)} title={c.label} about={`${c.title}${c.time ? `, ${fmtTime(c.time)}` : ''}${sent.has(c.key) ? '. Sent before' : ''}`} end={<DateTile date={c.date} color={t.ink} back={t.sunk} />} />)}</View><Grow style={{ flex: 0 }} /></Sheet>
}
