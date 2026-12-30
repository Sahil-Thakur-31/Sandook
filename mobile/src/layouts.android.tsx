// The home screen widgets on Android. Each function marked 'widget' runs apart from the app, so everything it needs is written inside it.
// This file is also read by itself while the app is built, so it must not use files from the shared folder.
// After an update a layout is first drawn with what the older version had saved, so every list may be missing.
// Android gives a widget no way to share out free space. A box as wide as the widget, laid over a row, puts something at its far end instead.
// After a change here, run "npm run previews" for the pictures in the phone's list of widgets.
import { Box, Column, Image, LazyColumn, Row, Spacer, Text } from '@expo/ui/jetpack-compose'
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, padding, size, width } from '@expo/ui/jetpack-compose/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import type { CallProps, DueProps, MoneyProps, NextProps } from './layouts'

const Due = (props: DueProps, env: WidgetEnvironment) => {
  'widget'
  const due = props.due ?? [], bills = props.bills ?? []
  const dark = env.colorScheme === 'dark', c = dark ? { bg: '#18211e', ink: '#ecf3f0', soft: '#a3b3ac', late: '#ff9d95', now: '#f5c069', next: '#93adff', pen: '#5fd6ba', tile: '#16362f', lateBg: '#46231f', nowBg: '#3d2f14', nextBg: '#232c47' } : { bg: '#ffffff', ink: '#14211d', soft: '#54635d', late: '#b3261e', now: '#8a5200', next: '#2f5bd6', pen: '#0b6f5b', tile: '#dcf2ec', lateBg: '#fbe3e1', nowBg: '#fbeccd', nextBg: '#e4eafb' }
  const n = new Date(), day = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5, today = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']
  const money = (x: number) => '₹' + String(Math.round(x)).replace(/(\d)(?=(\d\d)+\d$)/g, '$1,'), when = (d: number) => d < -1 ? `${-d} days late` : d === -1 ? '1 day late' : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `in ${d} days`
  const rows = due.map(x => ({ ...x, left: day(x.on) - today })).slice(0, 30), late = rows.filter(x => x.left < 0).length, pay = bills.filter(b => day(b.on) - today <= 30), sum = pay.reduce((a, b) => a + (b.amount ?? 0), 0)
  return <Column modifiers={[fillMaxSize(), background(c.bg), cornerRadius(24), padding(12, 10, 12, 4)]}>
    <Box contentAlignment="centerStart" modifiers={[fillMaxWidth(), padding(2, 0, 0, 4)]}>
      <Row verticalAlignment="center" modifiers={[openURL('gharbook://go/')]}><Text color={c.ink} maxLines={1} style={{ fontSize: 16, fontWeight: 'bold' }}>{sum ? money(sum) : 'What is due'}</Text>{sum > 0 && <Text color={c.soft} maxLines={1} style={{ fontSize: 12.5 }}>{'  to pay in 30 days'}</Text>}{late > 0 && <Text color={c.late} maxLines={1} style={{ fontSize: 12.5, fontWeight: 'bold' }}>{`  ${late} late`}</Text>}</Row>
      <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}><Box contentAlignment="center" modifiers={[size(32, 32), background(c.tile), cornerRadius(11), openURL('gharbook://add')]}><Image source={{ uri: 'i_plus' }} tint={c.pen} contentDescription="Add" modifiers={[size(18, 18)]} /></Box></Box>
    </Box>
    {rows.length ? <LazyColumn modifiers={[fillMaxWidth()]}>{rows.map(x => { const ink = x.left < 0 ? c.late : x.left < 2 ? c.now : c.next, tick = !!x.done && x.left <= 7; return <Box key={x.id + x.label + x.on} contentAlignment="centerStart" modifiers={[fillMaxWidth(), padding(0, 4, 0, 4), openURL('gharbook://go/r/' + x.id)]}>
      <Row verticalAlignment="center" modifiers={[fillMaxWidth(), padding(0, 0, tick ? 118 : 80, 0)]}>
        <Column horizontalAlignment="center" verticalArrangement="center" modifiers={[size(40, 40), background(x.left < 0 ? c.lateBg : x.left < 2 ? c.nowBg : c.nextBg), cornerRadius(12)]}><Text color={ink} maxLines={1} style={{ fontSize: 15, fontWeight: 'bold' }}>{String(+x.on.slice(8, 10))}</Text><Text color={ink} maxLines={1} style={{ fontSize: 10.5 }}>{MON[+x.on.slice(5, 7) - 1]}</Text></Column>
        <Spacer modifiers={[width(10)]} />
        <Column><Text color={c.ink} maxLines={1} style={{ fontSize: 14, fontWeight: '500' }}>{x.title}</Text><Text color={c.soft} maxLines={1} style={{ fontSize: 12 }}>{x.label}</Text></Column>
      </Row>
      <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}><Row verticalAlignment="center"><Column horizontalAlignment="end">{x.amount != null && <Text color={c.ink} maxLines={1} style={{ fontSize: 14, fontWeight: 'bold' }}>{money(x.amount)}</Text>}<Text color={ink} maxLines={1} style={{ fontSize: 12 }}>{when(x.left)}</Text></Column>{tick && <Spacer modifiers={[width(8)]} />}{tick && <Box contentAlignment="center" modifiers={[size(32, 32), background(c.tile), cornerRadius(11), openURL(`gharbook://done/${x.id}/${x.done}`)]}><Image source={{ uri: 'i_check' }} tint={c.pen} contentDescription={`Done: ${x.title}`} modifiers={[size(18, 18)]} /></Box>}</Row></Box>
    </Box> })}</LazyColumn>
      : <Text color={c.soft} modifiers={[padding(2, 6, 0, 0), openURL('gharbook://go/')]} style={{ fontSize: 14 }}>Nothing is coming up.</Text>}
  </Column>
}
const Next = (props: NextProps, env: WidgetEnvironment) => {
  'widget'
  const due = props.due ?? []
  const dark = env.colorScheme === 'dark', c = dark ? { bg: '#18211e', ink: '#ecf3f0', soft: '#a3b3ac', late: '#ff9d95', now: '#f5c069', next: '#93adff', pen: '#5fd6ba' } : { bg: '#ffffff', ink: '#14211d', soft: '#54635d', late: '#b3261e', now: '#8a5200', next: '#2f5bd6', pen: '#0b6f5b' }
  const n = new Date(), day = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5, today = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5
  const x = due[0], left = x ? day(x.on) - today : 0, ink = left < 0 ? c.late : left < 2 ? c.now : c.next, late = due.filter(d => day(d.on) < today).length
  return <Column verticalArrangement="center" modifiers={[fillMaxSize(), background(c.bg), cornerRadius(24), padding(16, 10, 12, 10), openURL(x ? 'gharbook://go/r/' + x.id : 'gharbook://go/')]}>
    {x ? <Column><Row verticalAlignment="center"><Text color={ink} maxLines={1} style={{ fontSize: left === 0 || left === 1 ? 25 : 36, fontWeight: 'bold' }}>{left === 0 ? 'Today' : left === 1 ? 'Tomorrow' : String(Math.abs(left))}</Text>{left !== 0 && left !== 1 && <Text color={ink} maxLines={1} style={{ fontSize: 14, fontWeight: 'bold' }}>{`  ${left === -1 ? 'day' : 'days'}${left < 0 ? ' late' : ''}`}</Text>}</Row>
      <Text color={c.ink} maxLines={2} style={{ fontSize: 15, fontWeight: 'bold' }}>{x.title}</Text><Text color={c.soft} maxLines={1} style={{ fontSize: 12.5 }}>{x.label}</Text>{late > 1 && <Text color={c.late} maxLines={1} style={{ fontSize: 12 }}>{`and ${late - 1} more late`}</Text>}</Column>
      : <Column><Text color={c.pen} maxLines={1} style={{ fontSize: 20, fontWeight: 'bold' }}>All clear</Text><Text color={c.soft} maxLines={2} style={{ fontSize: 13 }}>Nothing is coming up.</Text></Column>}
  </Column>
}
const Money = (props: MoneyProps, env: WidgetEnvironment) => {
  'widget'
  const bills = props.bills ?? []
  const dark = env.colorScheme === 'dark', c = dark ? { bg: '#18211e', ink: '#ecf3f0', soft: '#a3b3ac', late: '#ff9d95', pen: '#5fd6ba' } : { bg: '#ffffff', ink: '#14211d', soft: '#54635d', late: '#b3261e', pen: '#0b6f5b' }
  const n = new Date(), day = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5, today = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5, MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  const money = (x: number) => '₹' + String(Math.round(x)).replace(/(\d)(?=(\d\d)+\d$)/g, '$1,'), pay = bills.filter(b => day(b.on) - today <= 30), sum = pay.reduce((a, b) => a + (b.amount ?? 0), 0), open = pay.filter(b => b.amount == null).length, late = pay.filter(b => day(b.on) < today).length
  // The month may have changed since the app was last opened.
  const same = props.month === `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`
  return <Column verticalArrangement="center" modifiers={[fillMaxSize(), background(c.bg), cornerRadius(24), padding(16, 10, 12, 10)]}>
    <Column modifiers={[fillMaxWidth(), openURL('gharbook://go/list/bill')]}><Text color={c.soft} maxLines={1} style={{ fontSize: 12.5 }}>To pay in 30 days</Text><Text color={c.ink} maxLines={1} style={{ fontSize: 23, fontWeight: 'bold' }}>{money(sum)}</Text>{late > 0 ? <Text color={c.late} maxLines={1} style={{ fontSize: 12, fontWeight: 'bold' }}>{`${late} late`}</Text> : open > 0 && <Text color={c.soft} maxLines={1} style={{ fontSize: 12 }}>{`and ${open} that ${open === 1 ? 'varies' : 'vary'}`}</Text>}</Column>
    <Spacer modifiers={[height(8)]} />
    <Column modifiers={[fillMaxWidth(), openURL('gharbook://go/spending')]}><Text color={c.soft} maxLines={1} style={{ fontSize: 12.5 }}>{`Spent in ${MONTH[n.getMonth()]}`}</Text><Text color={c.pen} maxLines={1} style={{ fontSize: 18, fontWeight: 'bold' }}>{money(same ? props.spent ?? 0 : 0)}</Text></Column>
  </Column>
}
const Call = (props: CallProps, env: WidgetEnvironment) => {
  'widget'
  const call = props.call ?? []
  const dark = env.colorScheme === 'dark', c = dark ? { bg: '#18211e', ink: '#ecf3f0', soft: '#a3b3ac', late: '#ff9d95', lateBg: '#46231f', pen: '#5fd6ba', tile: '#16362f' } : { bg: '#ffffff', ink: '#14211d', soft: '#54635d', late: '#b3261e', lateBg: '#fbe3e1', pen: '#0b6f5b', tile: '#dcf2ec' }
  const pairs = call.flatMap((_, i) => i % 2 ? [] : [call.slice(i, i + 2)])
  return <Column modifiers={[fillMaxSize(), background(c.bg), cornerRadius(24), padding(12, 10, 12, 4)]}>
    <Box contentAlignment="centerStart" modifiers={[fillMaxWidth(), padding(2, 0, 0, 4)]}>
      <Text color={c.ink} maxLines={1} modifiers={[openURL('gharbook://go/emergency')]} style={{ fontSize: 16, fontWeight: 'bold' }}>Call</Text>
      <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}><Row verticalAlignment="center" modifiers={[height(32), background(c.lateBg), cornerRadius(11), padding(12, 0, 12, 0), openURL('tel:112')]}><Text color={c.late} maxLines={1} style={{ fontSize: 14, fontWeight: 'bold' }}>112</Text><Text color={c.late} maxLines={1} style={{ fontSize: 12.5 }}>{'  Emergency'}</Text></Row></Box>
    </Box>
    {pairs.length ? <LazyColumn modifiers={[fillMaxWidth()]}>{pairs.map(two => <Row key={two[0].name + two[0].phone} modifiers={[fillMaxWidth(), padding(0, 4, 0, 4)]}>{two.map((x, i) => <Row key={i} verticalAlignment="center" modifiers={[width(128), openURL('tel:' + encodeURIComponent(x.phone))]}><Box contentAlignment="center" modifiers={[size(38, 38), background(c.tile), cornerRadius(12)]}><Image source={{ uri: 'i_phone' }} tint={c.pen} modifiers={[size(19, 19)]} /></Box><Spacer modifiers={[width(9)]} /><Column><Text color={c.ink} maxLines={1} style={{ fontSize: 14, fontWeight: '500' }}>{x.name}</Text><Text color={c.soft} maxLines={1} style={{ fontSize: 12 }}>{x.what}</Text></Column></Row>)}</Row>)}</LazyColumn>
      : <Text color={c.soft} modifiers={[padding(2, 6, 0, 0), openURL('gharbook://go/list/contact')]} style={{ fontSize: 13.5 }}>Save a plumber, doctor or neighbour with a phone number, and call them from here.</Text>}
  </Column>
}
const Add = (_: object, env: WidgetEnvironment) => {
  'widget'
  const dark = env.colorScheme === 'dark', bg = dark ? '#18211e' : '#ffffff', tile = dark ? '#16362f' : '#dcf2ec', ink = dark ? '#ecf3f0' : '#14211d', pen = dark ? '#5fd6ba' : '#0b6f5b'
  const all = [['snap', 'i_camera', 'Photo'], ['add/pay', 'i_indian_rupee', 'Paid'], ['add/serve', 'i_wrench', 'Repair'], ['add', 'i_plus', 'More']]
  return <Row verticalAlignment="center" horizontalArrangement="center" modifiers={[fillMaxSize(), background(bg), cornerRadius(24), padding(8, 8, 8, 8)]}>
    {all.map(([to, icon, name], i) => <Row key={to}>{i > 0 && <Spacer modifiers={[width(12)]} />}<Column horizontalAlignment="center" modifiers={[width(64), openURL('gharbook://' + to)]}><Box contentAlignment="center" modifiers={[size(48, 48), background(tile), cornerRadius(16)]}><Image source={{ uri: icon }} tint={pen} modifiers={[size(24, 24)]} /></Box><Spacer modifiers={[height(4)]} /><Text color={ink} maxLines={1} style={{ fontSize: 12 }}>{name}</Text></Column></Row>)}
  </Row>
}
export const widgets = {
  due: createWidget<DueProps>('GharbookDue', Due, { due: [], bills: [] }), next: createWidget<NextProps>('GharbookNext', Next, { due: [] }), money: createWidget<MoneyProps>('GharbookMoney', Money, { bills: [], month: '', spent: 0 }),
  call: createWidget<CallProps>('GharbookCall', Call, { call: [] }), add: createWidget('GharbookAdd', Add, {}),
}
