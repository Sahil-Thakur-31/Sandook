// The home screen widgets on iPhone. Each function marked 'widget' runs apart from the app, so everything it needs is written inside it.
import { HStack, Image, Link, Spacer, Text, VStack } from '@expo/ui/swift-ui'
import { background, containerBackground, cornerRadius, font, foregroundStyle, frame, lineLimit, widgetURL } from '@expo/ui/swift-ui/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import { iso, type Index, type Settings } from '../../shared/logic.ts'
import { snapshot } from '../../shared/widgets.ts'

export type DueProps = { due: { on: string; label: string; title: string; id: string }[] }
const Due = (props: DueProps, env: WidgetEnvironment) => {
  'widget'
  const dark = env.colorScheme === 'dark', c = dark ? { bg: '#18211e', ink: '#ecf3f0', soft: '#a3b3ac', late: '#ff9d95', now: '#f5c069', pen: '#5fd6ba' } : { bg: '#ffffff', ink: '#14211d', soft: '#54635d', late: '#b3261e', now: '#8a5200', pen: '#0b6f5b' }
  const n = env.date ?? new Date(), day = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5, today = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']
  const when = (d: number, on: string) => d < 0 ? `Late, ${+on.slice(8, 10)} ${MON[+on.slice(5, 7) - 1]}` : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `${+on.slice(8, 10)} ${MON[+on.slice(5, 7) - 1]}`
  const small = env.widgetFamily === 'systemSmall', rows = props.due.map(x => ({ ...x, left: day(x.on) - today })).slice(0, env.widgetFamily === 'systemLarge' ? 7 : small ? 2 : 3)
  const line = (x: typeof rows[number]) => <VStack key={x.id + x.label + x.on} alignment="leading" spacing={1}><Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(c.ink), lineLimit(1)]}>{x.title}</Text><Text modifiers={[font({ size: 12 }), foregroundStyle(x.left < 0 ? c.late : x.left < 2 ? c.now : c.soft), lineLimit(1)]}>{`${when(x.left, x.on)} · ${x.label}`}</Text></VStack>
  return <VStack alignment="leading" spacing={7} modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }), containerBackground(c.bg, 'widget'), widgetURL('gharbook://go/')]}>
    <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(c.pen)]}>What is due</Text>
    {rows.length ? rows.map(x => small ? line(x) : <Link key={x.id + x.label + x.on} destination={'gharbook://go/r/' + x.id}>{line(x)}</Link>) : <Text modifiers={[font({ size: 13 }), foregroundStyle(c.soft)]}>Nothing is coming up.</Text>}<Spacer />
  </VStack>
}
const Add = (_: object, env: WidgetEnvironment) => {
  'widget'
  const dark = env.colorScheme === 'dark', bg = dark ? '#18211e' : '#ffffff', tile = dark ? '#16362f' : '#dcf2ec', ink = dark ? '#ecf3f0' : '#14211d', pen = dark ? '#5fd6ba' : '#0b6f5b'
  const all = [['snap', 'camera', 'Photo'], ['add/pay', 'indianrupeesign', 'Paid'], ['add/serve', 'wrench', 'Repair'], ['add', 'plus', 'More']] as const
  return <HStack spacing={14} modifiers={[frame({ maxWidth: 10000, maxHeight: 10000 }), containerBackground(bg, 'widget')]}>{all.map(([to, icon, name]) => <Link key={to} destination={'gharbook://' + to}><VStack spacing={6}><Image systemName={icon} size={22} color={pen} modifiers={[frame({ width: 54, height: 54 }), background(tile), cornerRadius(17)]} /><Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(ink)]}>{name}</Text></VStack></Link>)}</HStack>
}
const due = createWidget<DueProps>('GharbookDue', Due, { due: [] }), add = createWidget('GharbookAdd', Add, {})
let said = ''
export function showWidgets(ix: Index, settings: Settings) {
  const today = new Date(), list = snapshot(ix, settings, iso(today)).due.slice(0, 40).map(({ on, label, title, id }) => ({ on, label, title, id })), now = iso(today) + JSON.stringify(list)
  if (now === said) return
  // One drawing for each coming midnight, so "Tomorrow" turns into "Today" while the app stays closed.
  const days = Array.from({ length: 30 }, (_, i) => i ? new Date(today.getFullYear(), today.getMonth(), today.getDate() + i) : today)
  try { due.updateTimeline(days.map(date => ({ date, props: { due: list } }))); if (!said) add.updateSnapshot({}); said = now } catch (e) { console.warn('The widget was not updated', e) }
}
