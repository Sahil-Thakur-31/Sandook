// Sandook's own dropdown, calendar and time picker, each on a sheet from the bottom.
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Plus } from 'lucide-react-native'
import { useMemo, useRef, useState, type ComponentRef } from 'react'
import { FlatList, ScrollView, View } from 'react-native'
import { addDays, calendar, calState, fullTitle, search, type CalState } from '../../shared/logic.ts'
import { DOC_GROUPS, DOC_TYPES, MODULES, TYPES, type Field, type Rec, type RecordType } from '../../shared/schema.ts'
import { attempt, save, toast, useIx, useToday } from './data.ts'
import { Sheet } from './sheet.tsx'
import { areaOf, face, useTheme, type Theme } from './theme.ts'
import { base, Btn, Chip, Chips, fmtDate, fmtTime, Grow, IconBtn, ICONS, Press, Row, SearchBox, T, Tile, toneColor } from './ui.tsx'

/** A closed field that opens something to choose from. */
function Closed({ label, text, blank, icon: I = ChevronDown, onPress, bad, dot }: { label: string; text: string; blank?: boolean; icon?: typeof ChevronDown; onPress: () => void; bad?: boolean; dot?: string }) {
  const t = useTheme(), s = base(t)
  return <Press scale={.99} accessibilityRole="combobox" accessibilityLabel={label} accessibilityValue={{ text: blank ? 'Not set' : text }} onPress={onPress} style={[s.input, bad && s.inputBad, { flexDirection: 'row', alignItems: 'center', gap: 9 }]}>{dot && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />}<Grow><T numberOfLines={1} style={{ fontSize: 16 }} color={blank ? t.soft : t.ink}>{text}</T></Grow><I size={18} color={t.soft} /></Press>
}
export type Option = { value: string; label: string; group?: string }
/** A field's choices. Document kinds come in groups. */
export const optionsOf = (f: Field): Option[] => f.key === 'kind' && f.options === DOC_TYPES ? Object.entries(DOC_GROUPS).flatMap(([group, o]) => o.map(x => ({ value: x, label: x, group }))) : f.options!.map(x => ({ value: x, label: x }))
/** `empty` adds a first row that clears the value. */
export function Select({ value, options, onChange, label, placeholder = 'Choose', empty, dots, bad }: { value: string; options: Option[]; onChange: (v: string) => void; label: string; placeholder?: string; empty?: string; dots?: boolean; bad?: boolean }) {
  const t = useTheme(), [open, setOpen] = useState(false), [q, setQ] = useState(''), now = options.find(o => o.value === value && value), long = options.length > 12
  const rows = [...(empty && !q ? [{ value: '', label: empty } as Option] : []), ...options.filter(o => `${o.label} ${o.group ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))], pick = (v: string) => { setOpen(false); setQ(''); if (v !== value) onChange(v) }
  return <><Closed label={label} text={now?.label ?? placeholder} blank={!now} bad={bad} dot={dots && now ? toneColor(t, value)[0] : undefined} onPress={() => setOpen(true)} />
    {open && <Sheet title={label} onClose={() => { setOpen(false); setQ('') }} still>
      {long && <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}><SearchBox value={q} onChange={setQ} label={`Search ${label.toLowerCase()}`} /></View>}
      <FlatList data={rows} keyExtractor={o => o.value} keyboardShouldPersistTaps="handled" initialNumToRender={60} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 16 }} ListEmptyComponent={<T k="sub" style={{ padding: 12 }}>Nothing matches “{q}”</T>}
        renderItem={({ item: o, index: i }) => <>{o.group && o.group !== rows[i - 1]?.group && <T k="small" style={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: 3, fontFamily: face[700] }}>{o.group}</T>}<Press scale={.99} accessibilityRole="menuitem" accessibilityState={{ selected: o.value === value }} onPress={() => pick(o.value)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 12, borderRadius: 13, backgroundColor: o.value === value ? t.wash : undefined }}>{dots && !!o.value && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: toneColor(t, o.value)[0] }} />}<Grow><T style={{ fontFamily: face[o.value === value ? 600 : 400] }} color={o.value ? t.ink : t.soft}>{o.label}</T></Grow>{o.value === value && <Check size={18} strokeWidth={2.8} color={t.accent} />}</Press></>} />
    </Sheet>}</>
}

// Other records ------------------------------------------------------------------------------------
/** Things a document, bill or policy can belong to. */
const LINKABLE = TYPES.filter(t => !['document', 'payment', 'medicine', 'absence', 'wage'].includes(t)), CREATABLE: RecordType[] = ['contact', 'person']
export function RefPicker({ f, value, onChange, self, bad }: { f: Field; value: string[]; onChange: (v: string[]) => void; self?: string; bad?: boolean }) {
  const ix = useIx(), [open, setOpen] = useState(false), [q, setQ] = useState(''), single = f.type === 'ref', types = f.to ? [f.to] : LINKABLE, name = q.trim()
  const found = useMemo(() => (name ? search(ix, q, 200) : types.flatMap(t => ix.byType.get(t) ?? []).sort((a, b) => b.updated.localeCompare(a.updated))).filter(r => types.includes(r.type) && r.id !== self && !(single && value.includes(r.id))).slice(0, 60), [ix, q, value])
  const can = !!name && !!f.to && CREATABLE.includes(f.to) && !(ix.byType.get(f.to) ?? []).some(r => r.title.toLowerCase() === name.toLowerCase()), shut = () => { setOpen(false); setQ('') }
  const pick = (r: Rec) => { if (single) { onChange([r.id]); shut() } else onChange(value.includes(r.id) ? value.filter(x => x !== r.id) : [...value, r.id]) }
  const create = async () => { const r = await attempt(save([{ op: 'create', type: f.to!, data: { title: name } }])); if (r) { onChange(single ? [r[0].id] : [...value, r[0].id]); setQ(''); if (single) shut(); toast(`Added ${MODULES[f.to!].label.toLowerCase()}: ${name}`) } }
  return <View style={{ gap: 8 }}>{value.length > 0 && <Chips>{value.map(v => { const r = ix.byId.get(v); return <Chip key={v} title={r ? fullTitle(ix, r) : 'In trash'} icon={r && ICONS[r.type]} area={r && areaOf(r.type)} onRemove={() => onChange(value.filter(x => x !== v))} /> })}</Chips>}
    {!(single && value.length) && <Closed label={f.label} text={value.length ? 'Add another' : 'Choose'} blank bad={bad} onPress={() => setOpen(true)} />}
    {open && <Sheet title={f.label} onClose={shut} still foot={single ? undefined : <Btn title="Done" kind="primary" onPress={shut} />}><View style={{ paddingHorizontal: 20, paddingBottom: 6 }}><SearchBox value={q} onChange={setQ} label={f.to && CREATABLE.includes(f.to) ? 'Search or type a new one' : 'Search'} /></View>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16 }}>{can && <Btn title={`Add “${name}”`} icon={Plus} style={{ alignSelf: 'flex-start', marginVertical: 8 }} onPress={() => void create()} />}
        {found.map(r => <Line key={r.id} r={r} title={fullTitle(ix, r)} on={value.includes(r.id)} onPress={() => pick(r)} />)}{!found.length && !can && <T k="sub" style={{ paddingVertical: 14 }}>{name ? 'Nothing found' : 'Nothing to choose from yet.'}</T>}</ScrollView></Sheet>}</View>
}
function Line({ r, title, on, onPress }: { r: Rec; title: string; on?: boolean; onPress: () => void }) { const t = useTheme(); return <Press scale={.99} style={base(t).row} accessibilityState={{ selected: !!on }} onPress={onPress}><Tile t={r.type} size={38} /><Grow><T k="strong" numberOfLines={2}>{title}</T><T k="small">{MODULES[r.type].label}</T></Grow>{on && <Check size={19} strokeWidth={2.8} color={t.accent} />}</Press> }

// Dates and times --------------------------------------------------------------------------------
type Kind = 'date' | 'month' | 'time' | 'datetime'
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const show = (k: Kind, v: string) => !v ? '' : k === 'time' ? fmtTime(v) : k === 'datetime' ? `${fmtDate(v)}, ${fmtTime(v.slice(11))}` : fmtDate(v)
export const shift = (ym: string, n: number) => { const m = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n; return `${String(Math.floor(m / 12)).padStart(4, '0')}-${String((m % 12) + 1).padStart(2, '0')}` }
/** The Monday on or before the first of a month. */
export const gridStart = (ym: string) => addDays(ym + '-01', -((new Date(ym + '-01T00:00:00Z').getUTCDay() + 6) % 7))
export const stateColor = (t: Theme, s: CalState) => t[s]

export function DateInput({ kind, value, onChange, label, bad }: { kind: Kind; value: string; onChange: (v: string) => void; label: string; bad?: boolean }) {
  const [open, setOpen] = useState(false)
  return <><Closed label={label} text={value ? show(kind, value) : 'Choose'} blank={!value} icon={kind === 'time' ? Clock : CalendarDays} bad={bad} onPress={() => setOpen(true)} />{open && <When kind={kind} value={value} label={label} onClose={() => setOpen(false)} onPick={v => { setOpen(false); onChange(v) }} />}</>
}
function When({ kind, value, label, onPick, onClose }: { kind: Kind; value: string; label: string; onPick: (v: string) => void; onClose: () => void }) {
  const today = useToday(), timed = kind === 'time' || kind === 'datetime', [day, setDay] = useState(value.slice(0, 10)), [time, setTime] = useState((kind === 'time' ? value : value.slice(11, 16)) || '09:00')
  return <Sheet title={label} onClose={onClose} foot={<Row>{!!value && <Btn title="Clear" kind="quiet" onPress={() => onPick('')} />}<Grow />{kind === 'date' && <Btn title="Today" onPress={() => onPick(today)} />}{kind === 'month' && <Btn title="This month" onPress={() => onPick(today.slice(0, 7))} />}
    {timed && <Btn title={kind === 'datetime' && !day ? 'Pick a day' : `Set ${kind === 'time' ? fmtTime(time) : show('datetime', `${day}T${time}`)}`} kind="primary" disabled={kind === 'datetime' && !day} onPress={() => onPick(kind === 'time' ? time : `${day}T${time}`)} />}</Row>}>
    {kind !== 'time' && <Month months={kind === 'month'} value={kind === 'datetime' ? day : value} today={today} onPick={v => kind === 'datetime' ? setDay(v) : onPick(v)} />}{timed && <Time value={time} onChange={setTime} />}</Sheet>
}
/** Days, with months and years behind the heading. Days that already hold something from Sandook carry a dot in the colour of their state. */
function Month({ value, today, onPick, months }: { value: string; today: string; onPick: (v: string) => void; months?: boolean }) {
  const ix = useIx(), t = useTheme(), [view, setView] = useState<'days' | 'months' | 'years'>(months ? 'months' : 'days'), [ym, setYm] = useState((value || today).slice(0, 7)), y = +ym.slice(0, 4), from = gridStart(ym)
  const busy = useMemo(() => { const m = new Map<string, { state: CalState; what: string[] }>(); if (!months) for (const c of calendar(ix)) if (!c.done) { const b = m.get(c.date) ?? { state: calState(c, today), what: [] }; b.what.push(`${c.label}, ${c.title}`); m.set(c.date, b) } return m }, [ix])
  const step = (n: number) => { const to = shift(ym, view === 'days' ? n : n * 12); if (+to.slice(0, 4) >= 1900 && +to.slice(0, 4) < 2200) setYm(to) }, years = Array.from({ length: +today.slice(0, 4) + 31 - 1920 }, (_, i) => 1920 + i), what = view === 'days' ? 'month' : 'year'
  const cell = (key: string, text: string, on: boolean, now: boolean, press: () => void, label?: string) => <Press key={key} accessibilityLabel={label ?? text} accessibilityState={{ selected: on }} onPress={press} style={{ width: '31%', minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.pen : t.sunk, borderWidth: now ? 1.5 : 0, borderColor: t.accent }}><T k="strong" color={on ? t.onPen : t.ink}>{text}</T></Press>
  return <View style={{ gap: 6 }}><Row><Press accessibilityLabel={`${view === 'days' ? `${MONTHS[+ym.slice(5) - 1]} ${y}` : y}. ${view === 'years' ? 'Go back' : 'Choose a year'}`} onPress={() => setView(view === 'years' ? months ? 'months' : 'days' : 'years')} style={{ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}><T k="h2">{view === 'days' ? `${MONTHS[+ym.slice(5) - 1]} ${y}` : view === 'years' ? 'Choose a year' : y}</T><ChevronDown size={17} color={t.soft} /></Press>{view !== 'years' && <><IconBtn icon={ChevronLeft} label={`Previous ${what}`} onPress={() => step(-1)} /><IconBtn icon={ChevronRight} label={`Next ${what}`} onPress={() => step(1)} /></>}</Row>
    {view === 'days' && <><Row gap={0}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <T key={i} k="small" style={{ flex: 1, textAlign: 'center' }}>{d}</T>)}</Row><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{Array.from({ length: 42 }, (_, i) => addDays(from, i)).map(d => { const b = busy.get(d), on = d === value; return <View key={d} style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 2 }}><Press accessibilityLabel={`${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}${b ? `. Already here: ${b.what.join('; ')}` : ''}`} accessibilityState={{ selected: on }} onPress={() => onPick(d)} style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.pen : undefined, borderWidth: d === today ? 1.5 : 0, borderColor: t.accent }}><T maxFontSizeMultiplier={1.3} style={{ fontFamily: face[on || d === today ? 700 : 500] }} color={on ? t.onPen : d.slice(0, 7) === ym ? t.ink : t.edge}>{+d.slice(8)}</T>{b && <View style={{ position: 'absolute', bottom: 4, width: 5, height: 5, borderRadius: 3, backgroundColor: on ? t.onPen : stateColor(t, b.state) }} />}</Press></View> })}</View></>}
    {view === 'months' && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{MONTHS.map((m, i) => { const v = `${ym.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`; return cell(m, m.slice(0, 3), v === (months ? value : ym), v === today.slice(0, 7), () => { if (months) onPick(v); else { setYm(v); setView('days') } }, `${m} ${y}`) })}</View>}
    {view === 'years' && <FlatList style={{ height: 300 }} nestedScrollEnabled data={years} numColumns={3} keyExtractor={String} columnWrapperStyle={{ gap: 8, marginBottom: 8 }} getItemLayout={(_, i) => ({ length: 56, offset: 56 * i, index: i })} initialScrollIndex={Math.max(0, Math.floor((y - 1920) / 3) - 2)} renderItem={({ item: n }) => cell(String(n), String(n), n === y, n === +today.slice(0, 4), () => { setYm(`${n}-${ym.slice(5)}`); setView('months') })} />}</View>
}
const HOURS = ['12', ...Array.from({ length: 11 }, (_, i) => String(i + 1))], MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')), HALVES = ['am', 'pm'], ROW = 44
/** Hour, minute and half of the day, each on a wheel that settles on a value. */
function Time({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useTheme(), now = useRef({ h: +value.slice(0, 2), m: +value.slice(3) }), set = (p: Partial<{ h: number; m: number }>) => { now.current = { ...now.current, ...p }; onChange(`${String(now.current.h).padStart(2, '0')}:${String(now.current.m).padStart(2, '0')}`) }, { h, m } = now.current
  return <View style={{ alignItems: 'center' }}><View style={{ position: 'absolute', top: ROW * 2, left: 0, right: 0, height: ROW, borderRadius: 13, backgroundColor: t.wash }} /><Row gap={4}><Wheel label="Hour" items={HOURS} at={h % 12} onAt={i => set({ h: i + (now.current.h >= 12 ? 12 : 0) })} /><T k="h2">:</T><Wheel label="Minute" items={MINUTES} at={m} onAt={i => set({ m: i })} /><Wheel label="am or pm" items={HALVES} at={h >= 12 ? 1 : 0} onAt={i => set({ h: now.current.h % 12 + i * 12 })} /></Row></View>
}
function Wheel({ label, items, at, onAt }: { label: string; items: string[]; at: number; onAt: (i: number) => void }) {
  const t = useTheme(), ref = useRef<ComponentRef<typeof ScrollView>>(null), put = (i: number) => { const n = Math.max(0, Math.min(items.length - 1, i)); ref.current?.scrollTo({ y: n * ROW, animated: true }); onAt(n) }
  return <ScrollView ref={ref} nestedScrollEnabled showsVerticalScrollIndicator={false} snapToInterval={ROW} decelerationRate="fast" contentOffset={{ x: 0, y: at * ROW }} onLayout={() => ref.current?.scrollTo({ y: at * ROW, animated: false })} scrollEventThrottle={48} style={{ height: ROW * 5, width: 74 }} contentContainerStyle={{ paddingVertical: ROW * 2 }}
    accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: items[at] }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={e => put(at + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
    onScroll={e => { const i = Math.max(0, Math.min(items.length - 1, Math.round(e.nativeEvent.contentOffset.y / ROW))); if (i !== at) onAt(i) }}>{items.map((x, i) => <Press key={x} onPress={() => put(i)} style={{ height: ROW, alignItems: 'center', justifyContent: 'center' }}><T maxFontSizeMultiplier={1.3} style={{ fontFamily: face[i === at ? 700 : 500], fontSize: i === at ? 21 : 18, lineHeight: 28 }} color={i === at ? t.ink : t.soft}>{x}</T></Press>)}</ScrollView>
}
