// The home screen widgets on Android. Each function marked 'widget' runs apart from the app, so everything it needs is written inside it.
import { Box, Column, Image, LazyColumn, Row, Spacer, Text } from '@expo/ui/jetpack-compose'
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, padding, size, width } from '@expo/ui/jetpack-compose/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import { iso, type Index, type Settings } from '../../shared/logic.ts'
import { snapshot } from '../../shared/widgets.ts'

export type DueProps = { due: { on: string; label: string; title: string; id: string }[] }
const Due = (props: DueProps, env: WidgetEnvironment) => {
  'widget'
  const dark = env.colorScheme === 'dark', c = dark ? { bg: '#18211e', ink: '#ecf3f0', soft: '#a3b3ac', late: '#ff9d95', now: '#f5c069', next: '#93adff', pen: '#5fd6ba' } : { bg: '#ffffff', ink: '#14211d', soft: '#54635d', late: '#b3261e', now: '#8a5200', next: '#2f5bd6', pen: '#0b6f5b' }
  const n = new Date(), day = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5, today = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']
  const when = (d: number, on: string) => d < 0 ? `Late, ${+on.slice(8, 10)} ${MON[+on.slice(5, 7) - 1]}` : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `${+on.slice(8, 10)} ${MON[+on.slice(5, 7) - 1]}`
  const rows = props.due.map(x => ({ ...x, left: day(x.on) - today })).slice(0, 30)
  return <Column modifiers={[fillMaxSize(), background(c.bg), cornerRadius(24), padding(16, 12, 12, 8)]}>
    <Row verticalAlignment="center" modifiers={[fillMaxWidth(), padding(0, 2, 0, 6), openURL('gharbook://go/')]}><Text color={c.pen} style={{ fontSize: 15, fontWeight: 'bold' }}>What is due</Text></Row>
    {rows.length ? <LazyColumn modifiers={[fillMaxWidth()]}>{rows.map(x => <Column key={x.id + x.label + x.on} modifiers={[fillMaxWidth(), padding(0, 6, 0, 6), openURL('gharbook://go/r/' + x.id)]}><Text color={c.ink} maxLines={1} style={{ fontSize: 14.5, fontWeight: '500' }}>{x.title}</Text><Text color={x.left < 0 ? c.late : x.left < 2 ? c.now : c.soft} maxLines={1} style={{ fontSize: 12.5 }}>{`${when(x.left, x.on)} · ${x.label}`}</Text></Column>)}</LazyColumn>
      : <Text color={c.soft} modifiers={[openURL('gharbook://go/')]} style={{ fontSize: 14 }}>Nothing is coming up.</Text>}
  </Column>
}
const Add = (_: object, env: WidgetEnvironment) => {
  'widget'
  const dark = env.colorScheme === 'dark', bg = dark ? '#18211e' : '#ffffff', tile = dark ? '#16362f' : '#dcf2ec', ink = dark ? '#ecf3f0' : '#14211d', pen = dark ? '#5fd6ba' : '#0b6f5b'
  const all = [['snap', 'i_camera', 'Photo'], ['add/pay', 'i_indian_rupee', 'Paid'], ['add/serve', 'i_wrench', 'Repair'], ['add', 'i_plus', 'More']]
  return <Row verticalAlignment="center" modifiers={[fillMaxSize(), background(bg), cornerRadius(24), padding(14, 10, 14, 10)]}>
    {all.map(([to, icon, name], i) => <Row key={to}>{i > 0 && <Spacer modifiers={[width(12)]} />}<Column horizontalAlignment="center" modifiers={[width(60), openURL('gharbook://' + to)]}><Box contentAlignment="center" modifiers={[size(48, 48), background(tile), cornerRadius(16)]}><Image source={{ uri: icon }} tint={pen} modifiers={[size(24, 24)]} /></Box><Spacer modifiers={[height(4)]} /><Text color={ink} maxLines={1} style={{ fontSize: 12 }}>{name}</Text></Column></Row>)}
  </Row>
}
const due = createWidget<DueProps>('GharbookDue', Due, { due: [] }); createWidget('GharbookAdd', Add, {})
let said = ''
export function showWidgets(ix: Index, settings: Settings) {
  const list = snapshot(ix, settings, iso(new Date())).due.slice(0, 40).map(({ on, label, title, id }) => ({ on, label, title, id })), now = JSON.stringify(list)
  if (now === said) return; said = now
  try { due.updateSnapshot({ due: list }) } catch (e) { said = ''; console.warn('The widget was not updated', e) }
}
