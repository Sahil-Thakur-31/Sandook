// What the home screen widgets show. How they look is in layouts.android.tsx and layouts.ios.tsx.
import type { Widget } from 'expo-widgets'
import { Platform } from 'react-native'
import { iso, type Index, type Settings } from '../../shared/logic.ts'
import { widgetData } from '../../shared/widgets.ts'
import { widgets } from './layouts'

let said = ''
export function showWidgets(ix: Index, settings: Settings) {
  if (!widgets) return
  const today = new Date(), { due, bills, month, spent, call } = widgetData(ix, settings, iso(today)), now = iso(today) + JSON.stringify([due, bills, spent, call])
  if (now === said) return
  // On iPhone, one drawing for each coming midnight, so "Tomorrow" turns into "Today" while the app stays closed. Android draws again by itself every few hours.
  const days = Array.from({ length: 30 }, (_, i) => i ? new Date(today.getFullYear(), today.getMonth(), today.getDate() + i) : today)
  const show = <P extends object>(w: Widget<P>, props: P) => Platform.OS === 'ios' ? w.updateTimeline(days.map(date => ({ date, props }))) : w.updateSnapshot(props)
  try {
    show(widgets.due, { due, bills }); show(widgets.next, { due }); show(widgets.money, { bills, month, spent }); widgets.call.updateSnapshot({ call })
    if (!said) widgets.add.updateSnapshot({})
    said = now
  } catch (e) { console.warn('The widgets were not updated', e) }
}
