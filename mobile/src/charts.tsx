import { useState } from 'react'
import { type GestureResponderEvent, View } from 'react-native'
import { ticks } from '../../shared/spending.ts'
import { face, useTheme } from './theme.ts'
import { Grow, Press, Row, T } from './ui.tsx'

/** long is the full name shown when a bar is chosen. */
export type Pt = { label: string; value: number; long?: string }
type Common = { title: string; sub?: string; points: Pt[]; format: (n: number) => string; short: (n: number) => string }
/** One bar a row, with its value beside the name. */
export function Bars({ title, sub, points, format, share }: Common & { share?: boolean }) {
  const t = useTheme(), top = ticks(Math.max(0, ...points.map(p => p.value))).at(-1)!, total = points.reduce((n, p) => n + p.value, 0), [at, setAt] = useState<number | null>(null)
  return <View style={{ gap: 12 }}><View><T k="h2">{title}</T>{sub && <T k="sub">{sub}</T>}</View>{points.map((p, i) => <Press key={p.label + i} scale={1} accessibilityLabel={`${p.long ?? p.label}: ${format(p.value)}${share && total ? `, ${Math.round(p.value / total * 100)}%` : ''}`} onPress={() => setAt(at === i ? null : i)} style={{ gap: 5, opacity: at === null || at === i ? 1 : .45 }}>
    <Row><Grow><T k="sub" color={t.ink} numberOfLines={2}>{p.label}</T></Grow><T k="strong">{format(p.value)}{at === i && share && total > 0 ? ` · ${Math.round(p.value / total * 100)}%` : ''}</T></Row><View style={{ height: 10, borderRadius: 5, backgroundColor: t.grid }}>{p.value > 0 && <View style={{ height: 10, borderRadius: 5, minWidth: 4, width: `${p.value / top * 100}%`, backgroundColor: t.series }} />}</View></Press>)}</View>
}
/** Bars over time. Tap or slide a finger across to read one. */
export function Columns({ title, sub, points, format, short }: Common) {
  const t = useTheme(), marks = ticks(Math.max(0, ...points.map(p => p.value))), top = marks.at(-1)!, n = points.length, gap = Math.ceil(n / 6), [at, setAt] = useState<number | null>(null), [w, setW] = useState(1), p = at === null ? null : points[at]
  const near = (e: GestureResponderEvent) => setAt(Math.max(0, Math.min(n - 1, Math.floor(e.nativeEvent.locationX / w * n))))
  return <View style={{ gap: 12 }}><View><T k="h2">{title}</T><T k="sub">{p ? `${p.long ?? p.label}: ${format(p.value)}` : sub}</T></View>
    <Row gap={8} style={{ alignItems: 'stretch', height: 170 }}><View style={{ width: 44 }}>{marks.map(m => <T key={m} k="small" maxFontSizeMultiplier={1.2} style={{ position: 'absolute', right: 0, bottom: `${m / top * 100}%`, marginBottom: -9, fontSize: 11.5 }}>{short(m)}</T>)}</View>
      <View style={{ flex: 1 }}>{marks.map(m => <View key={m} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: `${m / top * 100}%`, height: 1, backgroundColor: t.grid }} />)}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end' }} pointerEvents="none">{points.map((x, i) => <View key={i} style={{ flex: 1, height: '100%', justifyContent: 'flex-end', paddingHorizontal: n > 20 ? 1 : 3 }}><View style={{ height: `${x.value / top * 100}%`, minHeight: x.value ? 3 : 0, borderTopLeftRadius: 5, borderTopRightRadius: 5, backgroundColor: t.series, opacity: at === null || at === i ? 1 : .4 }} /></View>)}</View>
        <View accessible accessibilityLabel={`${title}. ${points.filter(x => x.value).map(x => `${x.long ?? x.label}: ${format(x.value)}`).join('. ')}`} style={{ position: 'absolute', inset: 0 }} onLayout={e => setW(e.nativeEvent.layout.width)} onStartShouldSetResponder={() => true} onResponderGrant={near} onResponderMove={near} /></View></Row>
    <Row gap={0} style={{ marginLeft: 52, alignItems: 'flex-start' }}>{points.map((x, i) => <View key={i} style={{ flex: 1, alignItems: 'center' }}>{(n - 1 - i) % gap === 0 && <T k="small" maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ fontSize: 11.5, width: 52, textAlign: 'center', fontFamily: face[500] }}>{x.label}</T>}</View>)}</Row></View>
}
