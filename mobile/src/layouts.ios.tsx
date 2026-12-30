// The home screen widgets on iPhone. Each function marked 'widget' runs apart from the app, so everything it needs is written inside it.
// This file is also read by itself while the app is built, so it must not use files from the shared folder.
// After an update a layout is first drawn with what the older version had saved, so every list may be missing.
import { HStack, Image, Link, Spacer, Text, VStack } from '@expo/ui/swift-ui'
import { background, containerBackground, cornerRadius, font, foregroundStyle, frame, lineLimit, widgetURL } from '@expo/ui/swift-ui/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import type { CallProps, DueProps, MoneyProps, NextProps } from './layouts'

const Due = (props: DueProps, env: WidgetEnvironment) => {
  'widget'
  const due = props.due ?? [], bills = props.bills ?? []
  const dark = env.colorScheme === 'dark', c = dark ? { bg: '#18211e', ink: '#ecf3f0', soft: '#a3b3ac', late: '#ff9d95', now: '#f5c069', pen: '#5fd6ba' } : { bg: '#ffffff', ink: '#14211d', soft: '#54635d', late: '#b3261e', now: '#8a5200', pen: '#0b6f5b' }
  const n = env.date ?? new Date(), day = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5, today = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']
  const when = (d: number, on: string) => d < 0 ? `Late, ${+on.slice(8, 10)} ${MON[+on.slice(5, 7) - 1]}` : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `${+on.slice(8, 10)} ${MON[+on.slice(5, 7) - 1]}`
  const small = env.widgetFamily === 'systemSmall', money = (x: number) => '₹' + String(Math.round(x)).replace(/(\d)(?=(\d\d)+\d$)/g, '$1,'), sum = bills.filter(b => day(b.on) - today <= 30).reduce((a, b) => a + (b.amount ?? 0), 0), rows = due.map(x => ({ ...x, left: day(x.on) - today })).slice(0, env.widgetFamily === 'systemLarge' ? 7 : small ? 2 : 3)
  const line = (x: typeof rows[number]) => <HStack key={x.id + x.label + x.on} spacing={8}><VStack alignment="leading" spacing={1}><Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(c.ink), lineLimit(1)]}>{x.title}</Text><Text modifiers={[font({ size: 12 }), foregroundStyle(x.left < 0 ? c.late : x.left < 2 ? c.now : c.soft), lineLimit(1)]}>{`${when(x.left, x.on)} · ${x.label}`}</Text></VStack><Spacer />{!small && x.amount != null && <Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(c.ink)]}>{money(x.amount)}</Text>}</HStack>
  return <VStack alignment="leading" spacing={7} modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }), containerBackground(c.bg, 'widget'), widgetURL('gharbook://go/')]}>
    <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(c.pen)]}>{sum && !small ? `${money(sum)} to pay in 30 days` : 'What is due'}</Text>
    {rows.length ? rows.map(x => small ? line(x) : <Link key={x.id + x.label + x.on} destination={'gharbook://go/r/' + x.id}>{line(x)}</Link>) : <Text modifiers={[font({ size: 13 }), foregroundStyle(c.soft)]}>Nothing is coming up.</Text>}<Spacer />
  </VStack>
}
const Next = (props: NextProps, env: WidgetEnvironment) => {
  'widget'
  const due = props.due ?? []
  const dark = env.colorScheme === 'dark', c = dark ? { bg: '#18211e', ink: '#ecf3f0', soft: '#a3b3ac', late: '#ff9d95', now: '#f5c069', next: '#93adff', pen: '#5fd6ba' } : { bg: '#ffffff', ink: '#14211d', soft: '#54635d', late: '#b3261e', now: '#8a5200', next: '#2f5bd6', pen: '#0b6f5b' }
  const n = env.date ?? new Date(), day = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5, today = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5
  const x = due[0], left = x ? day(x.on) - today : 0, ink = !x ? c.pen : left < 0 ? c.late : left < 2 ? c.now : c.next, big = !x ? 'All clear' : left === 0 ? 'Today' : left === 1 ? 'Tomorrow' : `${Math.abs(left)} ${left === -1 ? 'day' : 'days'}${left < 0 ? ' late' : ''}`
  return <VStack alignment="leading" spacing={5} modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'leading' }), containerBackground(c.bg, 'widget'), widgetURL(x ? 'gharbook://go/r/' + x.id : 'gharbook://go/')]}>
    <Text modifiers={[font({ size: 24, weight: 'bold' }), foregroundStyle(ink), lineLimit(1)]}>{big}</Text><Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(c.ink), lineLimit(2)]}>{x ? x.title : 'Nothing is coming up.'}</Text>{x && <Text modifiers={[font({ size: 12 }), foregroundStyle(c.soft), lineLimit(1)]}>{x.label}</Text>}
  </VStack>
}
const Money = (props: MoneyProps, env: WidgetEnvironment) => {
  'widget'
  const bills = props.bills ?? []
  const dark = env.colorScheme === 'dark', c = dark ? { bg: '#18211e', ink: '#ecf3f0', soft: '#a3b3ac', pen: '#5fd6ba' } : { bg: '#ffffff', ink: '#14211d', soft: '#54635d', pen: '#0b6f5b' }
  const n = env.date ?? new Date(), day = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5, today = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5
  const money = (x: number) => '₹' + String(Math.round(x)).replace(/(\d)(?=(\d\d)+\d$)/g, '$1,'), sum = bills.filter(b => day(b.on) - today <= 30).reduce((a, b) => a + (b.amount ?? 0), 0), same = props.month === `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`
  return <VStack alignment="leading" spacing={3} modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'leading' }), containerBackground(c.bg, 'widget'), widgetURL('gharbook://go/spending')]}>
    <Text modifiers={[font({ size: 12 }), foregroundStyle(c.soft)]}>To pay in 30 days</Text><Text modifiers={[font({ size: 23, weight: 'bold' }), foregroundStyle(c.ink), lineLimit(1)]}>{money(sum)}</Text><Text modifiers={[font({ size: 12 }), foregroundStyle(c.soft)]}>Spent this month</Text><Text modifiers={[font({ size: 18, weight: 'bold' }), foregroundStyle(c.pen), lineLimit(1)]}>{money(same ? props.spent ?? 0 : 0)}</Text>
  </VStack>
}
const Call = (props: CallProps, env: WidgetEnvironment) => {
  'widget'
  const call = props.call ?? []
  const dark = env.colorScheme === 'dark', c = dark ? { bg: '#18211e', ink: '#ecf3f0', soft: '#a3b3ac', late: '#ff9d95' } : { bg: '#ffffff', ink: '#14211d', soft: '#54635d', late: '#b3261e' }
  const all = [{ name: 'Emergency', what: '112', phone: '112' }, ...call].slice(0, env.widgetFamily === 'systemLarge' ? 7 : 3)
  return <VStack alignment="leading" spacing={8} modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }), containerBackground(c.bg, 'widget')]}>
    {all.map((x, i) => <Link key={i + x.phone} destination={'gharbook://call/' + encodeURIComponent(x.phone)}><VStack alignment="leading" spacing={1}><Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(i ? c.ink : c.late), lineLimit(1)]}>{x.name}</Text><Text modifiers={[font({ size: 12 }), foregroundStyle(c.soft), lineLimit(1)]}>{x.what}</Text></VStack></Link>)}<Spacer />
  </VStack>
}
const Add = (_: object, env: WidgetEnvironment) => {
  'widget'
  const dark = env.colorScheme === 'dark', bg = dark ? '#18211e' : '#ffffff', tile = dark ? '#16362f' : '#dcf2ec', ink = dark ? '#ecf3f0' : '#14211d', pen = dark ? '#5fd6ba' : '#0b6f5b'
  const all = [['snap', 'camera', 'Photo'], ['add/pay', 'indianrupeesign', 'Paid'], ['add/serve', 'wrench', 'Repair'], ['add', 'plus', 'More']] as const
  return <HStack spacing={14} modifiers={[frame({ maxWidth: 10000, maxHeight: 10000 }), containerBackground(bg, 'widget')]}>{all.map(([to, icon, name]) => <Link key={to} destination={'gharbook://' + to}><VStack spacing={6}><Image systemName={icon} size={22} color={pen} modifiers={[frame({ width: 54, height: 54 }), background(tile), cornerRadius(17)]} /><Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(ink)]}>{name}</Text></VStack></Link>)}</HStack>
}
export const widgets = {
  due: createWidget<DueProps>('GharbookDue', Due, { due: [], bills: [] }), next: createWidget<NextProps>('GharbookNext', Next, { due: [] }), money: createWidget<MoneyProps>('GharbookMoney', Money, { bills: [], month: '', spent: 0 }),
  call: createWidget<CallProps>('GharbookCall', Call, { call: [] }), add: createWidget('GharbookAdd', Add, {}),
}
