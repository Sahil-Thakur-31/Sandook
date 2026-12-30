import type { Widget } from 'expo-widgets'
import type { WidgetData } from '../../shared/widgets.ts'
export type DueProps = Pick<WidgetData, 'due' | 'bills'>
export type NextProps = Pick<WidgetData, 'due'>
export type MoneyProps = Pick<WidgetData, 'bills' | 'month' | 'spent'>
export type CallProps = Pick<WidgetData, 'call'>
export type Widgets = { due: Widget<DueProps>; next: Widget<NextProps>; money: Widget<MoneyProps>; call: Widget<CallProps>; add: Widget }
/** Home screen widgets exist on phones only. See layouts.android.tsx and layouts.ios.tsx. This file must end in .tsx too: a .ts file here would be taken instead of them. */
export const widgets = null as Widgets | null
