import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native'
import type { RecordType } from '../../shared/schema.ts'
import { useApp } from './data.ts'

const light = {
  dark: false, page: '#f3f6f4', surface: '#ffffff', sunk: '#f6f9f7', ink: '#14211d', soft: '#54635d', line: '#e2e9e5', edge: '#c1cec8', pen: '#0b6f5b', onPen: '#ffffff', accent: '#0b6f5b', wash: '#dcf2ec',
  rose: '#cc2560', roseBg: '#fde9f0', blue: '#2a55c9', blueBg: '#e6ecff', orange: '#b54a06', orangeBg: '#ffeddf', violet: '#7440d6', violetBg: '#f0e9fe',
  good: '#0a6b38', goodBg: '#def5e7', live: '#2a4bad', liveBg: '#e7edff', danger: '#b3261e', bad: '#b3261e', badBg: '#fdeae8', warn: '#8a5200', warnBg: '#fdf0d6',
  late: '#d03b3b', now: '#eda100', next: '#2f5bd6', maybe: '#76867f', done: '#0f8a5f', series: '#0b6f5b', grid: '#e7ece9', bar: '#ffffff', tint: '#14211d12', rim: '#00000000',
}
export type Theme = typeof light
const dark: Theme = {
  dark: true, page: '#0d1412', surface: '#18211e', sunk: '#131b18', ink: '#ecf3f0', soft: '#a3b3ac', line: '#28332f', edge: '#43524c', pen: '#128069', onPen: '#ffffff', accent: '#5fd6ba', wash: '#16362f',
  rose: '#ff8fb1', roseBg: '#3a1c2e', blue: '#93adff', blueBg: '#1f2a55', orange: '#ffaa6e', orangeBg: '#38251c', violet: '#bda3ff', violetBg: '#2a2348',
  good: '#6bdb9a', goodBg: '#15332a', live: '#9db1ff', liveBg: '#212b52', danger: '#c4372e', bad: '#ff9d95', badBg: '#3b1f26', warn: '#f5c069', warnBg: '#36290f',
  late: '#e85d55', now: '#d99a1c', next: '#7d9bff', maybe: '#a3b3ac', done: '#1fa36c', series: '#1f9d84', grid: '#28332f', bar: '#141c19', tint: '#ecf3f014', rim: '#ffffff0e',
}
export function useTheme(): Theme { const system = useColorScheme(), chosen = useApp().settings.theme; return (chosen === 'light' || chosen === 'dark' ? chosen : system) === 'dark' ? dark : light }

/** Each part of the app has its own colour. It marks icons, meters and dates. */
export type Area = 'app' | 'home' | 'money' | 'people' | 'vault'
export const ink = (t: Theme, a: Area): [string, string] => a === 'home' ? [t.blue, t.blueBg] : a === 'money' ? [t.orange, t.orangeBg] : a === 'people' ? [t.rose, t.roseBg] : a === 'vault' ? [t.violet, t.violetBg] : [t.accent, t.wash]
const IN: Record<RecordType, Area> = { thing: 'home', vehicle: 'home', service: 'home', bill: 'money', payment: 'money', policy: 'money', claim: 'money', account: 'money', helper: 'people', absence: 'people', wage: 'people', person: 'people', health: 'people', medicine: 'people', contact: 'people', document: 'vault' }
export const areaOf = (t: RecordType): Area => IN[t]

/** One family per weight, because a phone cannot make weights of a font by itself. */
export const face = { 400: 'Hanken400', 500: 'Hanken500', 600: 'Hanken600', 700: 'Hanken700', 800: 'Hanken800', mono: 'Plex400' } as const
/** Styles that depend on the colours, made once for each set. */
export function styles<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(make: (t: Theme) => T) { const done = new Map<Theme, T>(); return (t: Theme): T => { let s = done.get(t); if (!s) done.set(t, s = StyleSheet.create(make(t)) as T); return s } }
