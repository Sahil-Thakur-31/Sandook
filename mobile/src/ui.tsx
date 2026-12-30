import * as Clipboard from 'expo-clipboard'
import { ArrowLeft, Car, CalendarOff, Check, ChevronRight, Copy, FileText, HandCoins, HandHelping, HeartPulse, IndianRupee, Landmark, Lock, Phone, Pill, Receipt, Search, ShieldCheck, ShieldQuestion, UserRound, WashingMachine, Wrench, X, type LucideIcon } from 'lucide-react-native'
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type ComponentRef, type Ref } from 'react'
import { Animated, Linking, Platform, Pressable, ScrollView, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { iso } from '../../shared/logic.ts'
import { fieldOf, MODULES, type Field, type Rec, type RecordType } from '../../shared/schema.ts'
import { getIx, go, goBack, open, toast, useIx } from './data.ts'
import { areaOf, face, ink, styles, useTheme, type Area, type Theme } from './theme.ts'

export const ICONS: Record<RecordType, LucideIcon> = {
  thing: WashingMachine, vehicle: Car, service: Wrench, bill: Receipt, payment: IndianRupee, policy: ShieldCheck, claim: ShieldQuestion, account: Landmark,
  person: UserRound, health: HeartPulse, medicine: Pill, contact: Phone, helper: HandHelping, absence: CalendarOff, wage: HandCoins, document: FileText,
}

// Formatting -------------------------------------------------------------------------------------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'], NB = '\u00a0'
export const fmtMonth = (s: string) => MON[+s.slice(5, 7) - 1]
/** Held together with no-break spaces, so "18 Jan" and "2027" never end up on two lines. */
export const fmtDate = (s?: string | null) => !s ? '' : [...(s.length === 7 ? [] : [String(+s.slice(8, 10))]), fmtMonth(s), s.slice(0, 4)].join(NB)
/** The local day of a saved moment, which is stored in UTC. */
export const fmtDay = (stamp?: string | null) => stamp ? fmtDate(iso(new Date(stamp))) : ''
export const fmtTime = (t?: string | null) => { if (!t) return ''; const h = +t.slice(0, 2); return `${h % 12 || 12}:${t.slice(3, 5)}${NB}${h < 12 ? 'am' : 'pm'}` }
export const weekday = (s: string) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(s + 'T00:00:00Z').getUTCDay()]
/** Groups digits the Indian way, as in 12,34,567. */
export const group = (n: number) => { const [a, b] = Math.abs(n).toFixed(n % 1 ? 2 : 0).split('.'), head = a.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ','); return (n < 0 ? '-' : '') + (head ? head + ',' : '') + a.slice(-3) + (b ? '.' + b : '') }
export const fmtMoney = (n: number) => (n < 0 ? '-' : '') + '₹' + group(Math.abs(n))
export const fmtSize = (n: number) => n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))}${NB}KB` : `${(n / 1024 / 1024).toFixed(1)}${NB}MB`
export const fmtKm = (n: number) => `${group(n)}${NB}km`
export const plural = (n: number, one: string, many = one + 's') => `${n}${NB}${n === 1 ? one : many}`
export const dots = (...a: (string | number | false | null | undefined)[]) => a.filter(Boolean).join(`${NB}· `)

// Text -------------------------------------------------------------------------------------------
const type = styles(t => ({
  body: { fontFamily: face[400], fontSize: 15.5, lineHeight: 22, color: t.ink }, h1: { fontFamily: face[800], fontSize: 27, lineHeight: 32, letterSpacing: -.7, color: t.ink }, h2: { fontFamily: face[700], fontSize: 17.5, lineHeight: 23, letterSpacing: -.2, color: t.ink }, h3: { fontFamily: face[700], fontSize: 15, lineHeight: 21, color: t.ink },
  strong: { fontFamily: face[600], fontSize: 15.5, lineHeight: 21, color: t.ink }, sub: { fontFamily: face[400], fontSize: 14, lineHeight: 20, color: t.soft }, small: { fontFamily: face[500], fontSize: 13, lineHeight: 18, color: t.soft }, big: { fontFamily: face[800], fontSize: 33, lineHeight: 38, letterSpacing: -1.2, color: t.ink },
  link: { fontFamily: face[600], fontSize: 14.5, lineHeight: 21, color: t.accent, textDecorationLine: 'underline' }, mono: { fontFamily: face.mono, fontSize: 14, lineHeight: 20, color: t.ink }, error: { fontFamily: face[500], fontSize: 14, lineHeight: 20, color: t.bad },
}))
type Kind = 'body' | 'h1' | 'h2' | 'h3' | 'strong' | 'sub' | 'small' | 'big' | 'link' | 'mono' | 'error'
export function T({ k = 'body', style, color, children, ...o }: TextProps & { k?: Kind; color?: string }) {
  const t = useTheme(), head = k === 'h1' || k === 'h2' || k === 'h3'
  return <Text accessibilityRole={head ? 'header' : undefined} {...o} style={[type(t)[k], color ? { color } : null, style]}>{children}</Text>
}
export const Link = ({ children, to, onPress, ...o }: TextProps & { to?: string }) => <T k="link" accessibilityRole="link" suppressHighlighting {...o} onPress={onPress ?? (() => go(to!))}>{children}</T>
/** Opens a page in the phone's browser, which has the internet access Sandook does without. */
export const visit = (url: string) => { Linking.openURL(url).catch(() => toast('No app on this phone can open that', { bad: true })) }

// Buttons ----------------------------------------------------------------------------------------
const css = styles(t => ({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, paddingVertical: 9, paddingHorizontal: 16, borderRadius: 13, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface }, primary: { backgroundColor: t.pen, borderColor: t.pen }, danger: { backgroundColor: t.danger, borderColor: t.danger }, quiet: { borderColor: 'transparent', backgroundColor: 'transparent', paddingHorizontal: 8 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 13 }, card: { backgroundColor: t.surface, borderRadius: 20, padding: 16, gap: 14, borderWidth: 1, borderColor: t.dark ? t.rim : 'transparent', shadowColor: '#182050', shadowOpacity: t.dark ? 0 : .07, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: t.dark ? 0 : 1 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 34 }, tile: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingVertical: 5, paddingHorizontal: 13, borderRadius: 99, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface }, chipOn: { backgroundColor: t.ink, borderColor: t.ink },
  status: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 3, paddingHorizontal: 10, borderRadius: 99, alignSelf: 'flex-start' }, note: { backgroundColor: t.wash, borderRadius: 13, paddingVertical: 12, paddingHorizontal: 15 }, input: { minHeight: 48, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 13, borderWidth: 1.5, borderColor: t.line, backgroundColor: t.sunk, color: t.ink, fontFamily: face[400], fontSize: 16 }, inputOn: { borderColor: t.accent, backgroundColor: t.surface }, inputBad: { borderColor: t.bad },
  box: { width: 23, height: 23, borderRadius: 7, borderWidth: 1.75, borderColor: t.edge, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface }, boxOn: { backgroundColor: t.pen, borderColor: t.pen }, seg: { flexDirection: 'row', padding: 4, borderRadius: 15, backgroundColor: t.tint }, segOne: { flex: 1, minHeight: 40, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 6 }, segOn: { backgroundColor: t.surface, shadowColor: '#000', shadowOpacity: .14, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 54, paddingHorizontal: 8, backgroundColor: t.page }, line: { height: 1, backgroundColor: t.line }, row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 12 }, table: { borderTopWidth: 1, borderColor: t.line, paddingVertical: 12, gap: 8 },
}))
export const base = css
type BtnKind = 'plain' | 'primary' | 'danger' | 'quiet'
export function Press({ style, children, scale = .97, plain, ...o }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: ReactNode; scale?: number; /** Looks the same when it cannot be pressed. */ plain?: boolean }) {
  return <Pressable accessibilityRole="button" {...o} style={({ pressed }) => [style, pressed ? { opacity: .8, transform: [{ scale }] } : null, o.disabled && !plain ? { opacity: .45 } : null]}>{children}</Pressable>
}
export function Btn({ title, icon: I, kind = 'plain', small, style, label, ...o }: Omit<PressableProps, 'style' | 'children'> & { title: string; icon?: LucideIcon; kind?: BtnKind; small?: boolean; style?: StyleProp<ViewStyle>; label?: string }) {
  const t = useTheme(), s = css(t), color = kind === 'primary' || kind === 'danger' ? t.onPen : kind === 'quiet' ? t.accent : t.ink
  return <Press accessibilityLabel={label ?? title} hitSlop={small ? 5 : 0} {...o} style={[s.btn, kind !== 'plain' && s[kind], small && { minHeight: 36, paddingVertical: 5, paddingHorizontal: kind === 'quiet' ? 6 : 12 }, style]}>{I && <I size={small ? 15 : 17} color={color} />}<T style={{ fontFamily: face[600], fontSize: small ? 14 : 15, lineHeight: 20, flexShrink: 1, textAlign: 'center' }} color={color}>{title}</T></Press>
}
export function IconBtn({ icon: I, label, color, size = 20, style, ...o }: Omit<PressableProps, 'style' | 'children'> & { icon: LucideIcon; label: string; color?: string; size?: number; style?: StyleProp<ViewStyle> }) { const t = useTheme(); return <Press accessibilityLabel={label} {...o} style={[css(t).icon, style]}><I size={size} color={color ?? t.soft} /></Press> }

// Marks ------------------------------------------------------------------------------------------
export function Mark({ icon: I, area = 'app', size = 42 }: { icon: LucideIcon; area?: Area; size?: number }) { const t = useTheme(), [c, bg] = ink(t, area); return <View style={[css(t).tile, { backgroundColor: bg, width: size, height: size }]} importantForAccessibility="no" accessible={false}><I size={size * .5} color={c} /></View> }
export const Tile = ({ t, size }: { t: RecordType; size?: number }) => <Mark icon={ICONS[t]} area={areaOf(t)} size={size} />
export function Chip({ title, icon: I, on, onPress, onRemove, area = 'app', note }: { title: string; icon?: LucideIcon; on?: boolean; onPress?: () => void; onRemove?: () => void; area?: Area; note?: string }) {
  const t = useTheme(), s = css(t), inside = <>{I && <I size={14} color={on ? t.page : ink(t, area)[0]} />}<T style={{ fontFamily: face[600], fontSize: 14, lineHeight: 19, flexShrink: 1 }} color={on ? t.page : t.ink}>{title}</T>{note && <T k="small">{note}</T>}</>
  if (onRemove) return <View style={s.chip}>{inside}<Press accessibilityLabel={`Remove ${title}`} hitSlop={12} onPress={onRemove}><X size={14} color={t.soft} /></Press></View>
  return <Press style={[s.chip, on && s.chipOn]} hitSlop={3} accessibilityState={on === undefined ? undefined : { selected: on }} onPress={onPress}>{inside}</Press>
}
export const Chips = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, style]}>{children}</View>
export const RecChip = ({ r }: { r: Rec }) => <Chip title={r.title} icon={ICONS[r.type]} area={areaOf(r.type)} onPress={() => open(r)} />
const GOOD = ['Paid', 'Paid in part', 'Approved', 'Free under warranty'], LIVE = ['In use', 'Active', 'Taking', 'Working', 'Filed', 'Getting papers', 'More papers asked'], BAD = ['Lapsed', 'Refused']
export const tone = (s?: string) => !s ? 'none' : GOOD.includes(s) ? 'good' : LIVE.includes(s) ? 'live' : BAD.includes(s) ? 'bad' : 'none'
export const toneColor = (t: Theme, s?: string): [string, string] => { const k = tone(s); return k === 'good' ? [t.good, t.goodBg] : k === 'live' ? [t.live, t.liveBg] : k === 'bad' ? [t.bad, t.badBg] : [t.soft, t.tint] }
export function Status({ s }: { s?: string }) { const t = useTheme(), [c, bg] = toneColor(t, s), k = tone(s); return s ? <View style={[css(t).status, { backgroundColor: bg }]}>{k === 'good' ? <Check size={12} strokeWidth={3} color={c} /> : k === 'bad' ? <X size={12} strokeWidth={3} color={c} /> : <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c }} />}<T style={{ fontFamily: face[600], fontSize: 13, lineHeight: 17 }} color={c}>{s}</T></View> : null }
/** Marks a record that stays out of every share file. */
export function OnlyMe() { const t = useTheme(); return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Lock size={12} color={t.soft} /><T k="small">Only me</T></View> }
export function Ring({ part, color, children, size = 88 }: { part: number; color: string; children?: ReactNode; size?: number }) {
  const p = Math.min(1, Math.max(0, part)), round = 2 * Math.PI * 43
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}><Svg viewBox="0 0 100 100" width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}><Circle cx={50} cy={50} r={43} fill="none" stroke={color} strokeOpacity={.2} strokeWidth={9} />{p > 0 && <Circle cx={50} cy={50} r={43} fill="none" stroke={color} strokeWidth={9} strokeLinecap="round" strokeDasharray={[round, round]} strokeDashoffset={round * (1 - p)} />}</Svg>{children}</View>
}
export const Logo = ({ size = 28 }: { size?: number }) => <Svg viewBox="0 0 64 64" width={size} height={size}><Rect width={64} height={64} rx={14} fill="#0b6f5b" /><Path d="M16 33v13.5a3.5 3.5 0 0 0 3.5 3.5h25a3.5 3.5 0 0 0 3.5-3.5V33" fill="none" stroke="#b9e6da" strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" /><Path d="M13 30v-4a11 11 0 0 1 11-11h16a11 11 0 0 1 11 11v4z" fill="none" stroke="#fff" strokeWidth={5} strokeLinejoin="round" /><Rect x={27} y={28} width={10} height={12} rx={3} fill="#fff" /></Svg>
export function House() { const t = useTheme(); return <Svg viewBox="0 0 64 56" width={64} height={56}><Path d="M6 27 32 6l26 21M13 24v22a4 4 0 0 0 4 4h30a4 4 0 0 0 4-4V24M27 50V35h10v15" fill="none" stroke={t.accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /></Svg> }

// Layout -----------------------------------------------------------------------------------------
export const Row = ({ children, style, gap = 8, wrap }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number; wrap?: boolean }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, wrap && { flexWrap: 'wrap' }, style]}>{children}</View>
export const Grow = ({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flex: 1, minWidth: 0 }, style]}>{children}</View>
export function Card({ title, note, action, children, style, late }: { title?: string; note?: string; action?: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle>; late?: boolean }) {
  const t = useTheme(), s = css(t)
  return <View style={[s.card, late && { borderWidth: 1.5, borderColor: t.bad }, style]}>{(title || action) && <View style={s.cardHead}>{title ? <Grow><T k="h2">{title}{note ? <T k="small"> {note}</T> : null}</T></Grow> : <Grow />}{action}</View>}{children}</View>
}
export function Lines({ children }: { children: ReactNode[] }) { const t = useTheme(), all = children.flat().filter(Boolean); return <View>{all.map((c, i) => <View key={(c as { key?: string }).key ?? i} style={i ? { borderTopWidth: 1, borderColor: t.line } : null}>{c}</View>)}</View> }
export const Note = ({ children, bad, onPress }: { children: ReactNode; bad?: boolean; onPress?: () => void }) => { const t = useTheme(), s = [css(t).note, bad && { backgroundColor: t.badBg }], text = <T style={{ fontSize: 14.5, lineHeight: 21 }} color={bad ? t.bad : t.ink}>{children}</T>; return onPress ? <Press style={s} onPress={onPress}>{text}</Press> : <View style={s}>{text}</View> }
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) { return <Card style={{ gap: 18, alignItems: 'flex-start', padding: 24 }}><House /><T color={useTheme().soft}>{children}</T>{action}</Card> }
/** One line of a list: a mark, a name with a smaller line under it, and something at the end. */
export function Item({ mark, title, sub, end, aside, onPress, go: arrow, label, below }: { /** A button of its own beside the line. Kept outside it, or screen readers cannot reach it. */ aside?: ReactNode; mark?: ReactNode; title: string; sub?: ReactNode; end?: ReactNode; onPress?: () => void; go?: boolean; label?: string; below?: ReactNode }) {
  const t = useTheme(), inside = <>{mark}<Grow><T k="strong" numberOfLines={2}>{title}</T>{typeof sub === 'string' ? sub ? <T k="small" numberOfLines={2}>{sub}</T> : null : sub}{below}</Grow>{end}{arrow && <ChevronRight size={17} color={t.edge} />}</>
  const line = onPress ? <Press style={[css(t).row, !!aside && { flex: 1 }]} onPress={onPress} accessibilityLabel={label} scale={.99}>{inside}</Press> : <View style={css(t).row}>{inside}</View>
  return aside ? <Row>{line}{aside}</Row> : line
}
/** A page's button beside its title: an icon only, with its name for screen readers. */
export const Act = (o: { icon: LucideIcon; label: string; onPress: () => void }) => { const t = useTheme(); return <IconBtn size={22} color={t.accent} {...o} /> }
/** The same inside a card, with an edge around it so it reads as a button. */
export const Mini = ({ icon, ...o }: Omit<PressableProps, 'style' | 'children'> & { icon: LucideIcon; label: string }) => { const t = useTheme(); return <IconBtn icon={icon} size={18} color={t.accent} hitSlop={3} style={{ width: 40, height: 40, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface }} {...o} /> }

export function Fact({ label, children, full }: { label: string; children?: ReactNode; full?: boolean }) { return children == null || children === false || children === '' ? null : <View style={{ minWidth: '45%', flexGrow: 1, flexBasis: full ? '100%' : '45%', gap: 1 }}><T k="small">{label}</T>{typeof children === 'string' ? <T k="strong" selectable>{children}</T> : children}</View> }
export const Facts = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 14 }}>{children}</View>

/** A page: a bar that keeps the title beside the app icon with the page's buttons at its end, then everything else. */
export function Page({ title, sub, actions, below, children, deep, find, scroll, tile }: { title: string; sub?: ReactNode; /** Icons in the bar. */ actions?: ReactNode; /** Under the title. */ below?: ReactNode; children?: ReactNode; deep?: string; find?: () => void; scroll?: Ref<ComponentRef<typeof ScrollView>>; tile?: ReactNode }) {
  const t = useTheme(), s = css(t), edge = useSafeAreaInsets(), under = useRef(new Animated.Value(0)).current, [low, setLow] = useState(false)
  return <View style={{ flex: 1, backgroundColor: t.page }}>
    <View style={[s.bar, { paddingTop: edge.top, minHeight: 54 + edge.top }]}>
      {deep ? <IconBtn icon={ArrowLeft} label={`Back to ${deep}`} size={23} onPress={goBack} /> : <Press accessibilityLabel="Today" style={s.icon} onPress={() => go('')}><Logo /></Press>}
      <Grow><T k="h1" numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ fontSize: deep ? 17.5 : 22, lineHeight: 30, letterSpacing: -.4 }}>{deep ? low ? title : deep : title}</T></Grow>
      <Row gap={0}>{actions}{find && <IconBtn icon={Search} label="Search" size={22} onPress={find} />}</Row>
    </View>
    <Animated.View style={{ height: 1, backgroundColor: t.line, opacity: under }} />
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: 40, gap: 14 }} scrollEventThrottle={32} onScroll={e => { const y = e.nativeEvent.contentOffset.y; under.setValue(Math.min(1, y / 20)); setLow(y > 60) }}>
      {(deep || sub || below) && <View style={{ gap: 12 }}>{(deep || sub) && <Row gap={14}>{tile}<Grow>{deep && <T k="h1">{title}</T>}{typeof sub === 'string' ? <T k="sub">{sub}</T> : sub}</Grow></Row>}{below}</View>}
      {children}
    </ScrollView></View>
}

// Things to press in a line of text ----------------------------------------------------------------
/** A phone number that opens the dialler. It never calls by itself. */
export function Call({ to, name, button }: { to: string; name?: string; button?: boolean }) {
  const t = useTheme(), dial = () => { Linking.openURL('tel:' + to.replace(/[^\d+*#,;]/g, '')).catch(() => toast('This device cannot make calls', { bad: true })) }, label = `Call ${name ?? ''} ${to}`.replace(/  +/, ' ')
  if (button) return <Btn title={`Call ${name ?? to}`} icon={Phone} kind="primary" label={label} onPress={dial} />
  return <Press accessibilityLabel={label} hitSlop={10} onPress={dial} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}><Phone size={14} color={t.accent} /><T style={{ fontFamily: face[600] }} color={t.accent}>{to}</T></Press>
}
export const copy = (text: string, say = `Copied ${text}`) => Clipboard.setStringAsync(text).then(() => toast(say), () => toast('Could not copy', { bad: true }))
export function Copyable({ text }: { text: string }) { const t = useTheme(); return <Press accessibilityLabel={`Copy ${text}`} hitSlop={10} onPress={() => void copy(text)} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start' }}><T k="mono" style={{ flexShrink: 1 }}>{text}</T><Copy size={13} color={t.soft} /></Press> }
export function Value({ f, v }: { f: Field; v: any }): ReactNode {
  const ix = useIx()
  if (f.type === 'ref' || f.type === 'refs') { const rs = (f.type === 'ref' ? [v] : v).map((id: string) => ix.byId.get(id)).filter(Boolean) as Rec[]; return rs.length ? <Chips style={{ marginTop: 3 }}>{rs.map(r => <RecChip key={r.id} r={r} />)}</Chips> : <T k="sub">In the trash</T> }
  if (f.type === 'url') return <Link onPress={() => visit(v)}>{v.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '').slice(0, 60)}</Link>
  if (f.type === 'lines') return <View>{v.map((x: string) => <T key={x}>• {x}</T>)}</View>
  if (f.tel) return <Call to={String(v)} />
  if (f.id) return <Copyable text={String(v)} />
  const s = f.type === 'date' || f.type === 'month' ? fmtDate(v) : f.type === 'datetime' ? `${fmtDate(v)}, ${fmtTime(v.slice(11))}` : f.type === 'time' ? fmtTime(v) : f.type === 'money' ? fmtMoney(v) : f.type === 'bool' ? v ? 'Yes' : 'No' : f.type === 'list' ? v.join(', ') : String(v)
  return f.type === 'long' ? <T selectable>{s}</T> : <T k="strong" selectable>{s}</T>
}
export function subtitle(r: Rec) {
  return dots(...(MODULES[r.type].subtitle ?? []).map(k => { const f = fieldOf(r.type, k)!, v = r[k]; return v == null || v === '' ? null : f.type === 'ref' ? getIx().byId.get(v)?.title ?? null : f.type === 'datetime' ? `${fmtDate(v)}, ${fmtTime(v.slice(11))}` : f.type === 'date' || f.type === 'month' ? fmtDate(v) : String(v) }))
}

// Fields -----------------------------------------------------------------------------------------
/**
 * A text field. On phones the field keeps its own text while someone types: writing every letter back to it can lose
 * the next one. Text that comes from elsewhere, such as the clear button, is still put in.
 */
const WEB = Platform.OS === 'web'
export function Box({ ref, bad, mono, style, value, onChangeText, ...o }: TextInputProps & { ref?: Ref<ComponentRef<typeof TextInput>>; bad?: boolean; mono?: boolean }) {
  const t = useTheme(), s = css(t), [on, setOn] = useState(false), own = useRef<ComponentRef<typeof TextInput>>(null), start = useRef(value), typed = useRef<{ x: string; at: number }[]>([{ x: value ?? '', at: -Infinity }]), [turn, setTurn] = useState(0)
  useImperativeHandle(ref, () => own.current!, [turn])
  useEffect(() => {
    if (WEB || value === undefined || typed.current.some(e => e.x === value && (e === typed.current.at(-1) || Date.now() - e.at < 1000))) return
    typed.current = [{ x: value, at: -Infinity }]; start.current = value
    if (value === '') own.current?.clear(); else setTurn(n => n + 1)
  }, [value])
  const said = (x: string) => { typed.current = [...typed.current.slice(-20), { x, at: Date.now() }]; onChangeText?.(x) }
  return <TextInput key={turn} ref={own} placeholderTextColor={t.soft} selectionColor={t.accent} cursorColor={t.accent} autoComplete="off" {...o} {...(WEB ? { value } : { defaultValue: start.current })} onChangeText={said} onFocus={e => { setOn(true); o.onFocus?.(e) }} onBlur={e => { setOn(false); o.onBlur?.(e) }} style={[s.input, mono && { fontFamily: face.mono, fontSize: 15 }, o.multiline && { minHeight: 90, textAlignVertical: 'top' }, on && s.inputOn, bad && s.inputBad, style as StyleProp<TextStyle>]} />
}
export function Tick({ on, title, about, onChange, disabled, radio, block, some, end }: { on: boolean; title: string; about?: string; onChange: (v: boolean) => void; disabled?: boolean; radio?: boolean; block?: boolean; /** Only part of what it stands for is chosen. */ some?: boolean; end?: ReactNode }) {
  const t = useTheme(), s = css(t)
  return <Press scale={.99} disabled={disabled} accessibilityRole={radio ? 'radio' : 'checkbox'} accessibilityState={{ checked: some ? 'mixed' : on, disabled: !!disabled }} accessibilityLabel={about ? `${title}. ${about}` : title} onPress={() => onChange(!on)} style={[{ flexDirection: 'row', gap: 12, minHeight: 44, alignItems: about ? 'flex-start' : 'center', paddingVertical: 4 }, block && s.note]}>
    <View style={[s.box, radio && { borderRadius: 12 }, (on || some) && s.boxOn, about ? { marginTop: 1 } : null]}>{some ? <View style={{ width: 11, height: 3, borderRadius: 2, backgroundColor: t.onPen }} /> : on ? radio ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: t.onPen }} /> : <Check size={16} strokeWidth={3.4} color={t.onPen} /> : null}</View>
    <Grow><T k="strong" style={{ fontFamily: face[500] }}>{title}</T>{about && <T k="small">{about}</T>}</Grow>{end}</Press>
}
export function Seg<V extends string>({ label, value, options, onPick }: { label: string; value: V; options: readonly (readonly [V, string, LucideIcon?])[]; onPick: (v: V) => void }) {
  const t = useTheme(), s = css(t)
  return <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>{options.map(([k, text, I]) => <Press key={k} scale={.98} accessibilityRole="radio" accessibilityState={{ checked: k === value }} onPress={() => onPick(k)} style={[s.segOne, k === value && s.segOn]}>{I && <I size={15} color={k === value ? t.ink : t.soft} />}<T numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: face[600], fontSize: 14, lineHeight: 19 }} color={k === value ? t.ink : t.soft}>{text}</T></Press>)}</View>
}
export function SearchBox({ value, onChange, label, auto }: { value: string; onChange: (v: string) => void; label: string; auto?: boolean }) { const t = useTheme(); return <View style={{ justifyContent: 'center' }}><Box value={value} onChangeText={onChange} placeholder={label} accessibilityLabel={label} autoFocus={auto} autoCorrect={false} returnKeyType="search" style={{ paddingLeft: 42, paddingRight: 42 }} /><View pointerEvents="none" style={{ position: 'absolute', left: 14 }}><Search size={17} color={t.soft} /></View>{!!value && <IconBtn icon={X} label="Clear the search" size={17} onPress={() => onChange('')} style={{ position: 'absolute', right: 2 }} />}</View> }
/** Something that can be opened to show more. */
export function More({ title, children, start, end }: { title: string; children: ReactNode; start?: boolean; end?: ReactNode }) {
  const t = useTheme(), [on, setOn] = useState(!!start)
  useEffect(() => { if (start) setOn(true) }, [start])
  return <View style={{ borderTopWidth: 1, borderColor: t.line, paddingTop: 4, gap: 10 }}><Press scale={.99} accessibilityState={{ expanded: on }} onPress={() => setOn(!on)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}><View style={{ transform: [{ rotate: on ? '90deg' : '0deg' }] }}><ChevronRight size={18} color={t.soft} /></View><Grow><T k="h3">{title}</T></Grow>{end}</Press>{on && children}</View>
}
