import { HankenGrotesk_400Regular } from '@expo-google-fonts/hanken-grotesk/400Regular'
import { HankenGrotesk_500Medium } from '@expo-google-fonts/hanken-grotesk/500Medium'
import { HankenGrotesk_600SemiBold } from '@expo-google-fonts/hanken-grotesk/600SemiBold'
import { HankenGrotesk_700Bold } from '@expo-google-fonts/hanken-grotesk/700Bold'
import { HankenGrotesk_800ExtraBold } from '@expo-google-fonts/hanken-grotesk/800ExtraBold'
import { IBMPlexMono_400Regular } from '@expo-google-fonts/ibm-plex-mono/400Regular'
import { DefaultTheme, NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack'
import { useFonts } from 'expo-font'
import * as Splash from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { CalendarDays, FileText, Home, LayoutGrid, Plus, type LucideIcon } from 'lucide-react-native'
import { Component, useEffect, useRef, type ReactNode } from 'react'
import { ActivityIndicator, Linking, Platform, View } from 'react-native'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { finish, rootOf } from '../../shared/logic.ts'
import { MODULES, TYPES, type RecordType } from '../../shared/schema.ts'
import { ActHost, openAct } from './act.tsx'
import { clearOut, daily } from './backend'
import { CalendarPage } from './calendar.tsx'
import { getIx, go, load, nav, noteHere, useApp, useClock, useHere, type Pages } from './data.ts'
import { DetailPage } from './detail.tsx'
import { EmergencyPage } from './emergency.tsx'
import { FamilyPage } from './family.tsx'
import { PreviewHost, snap, SourceHost } from './files.tsx'
import { FormHost } from './form.tsx'
import { DocumentsPage, ListPage } from './lists.tsx'
import { LockScreen, useLockClock, useLocked } from './lock.tsx'
import { isHappened, MenuHost, openMenu, useMenu } from './menu.tsx'
import { SettingsPage, TrashPage } from './settings.tsx'
import { SharePage } from './share.tsx'
import { Layers, Toasts, useLayers } from './sheet.tsx'
import { SpendingPage } from './spending.tsx'
import { face, useTheme } from './theme.ts'
import { TodayPage } from './today.tsx'
import { Btn, Empty, Logo, Page, Press, T, visit } from './ui.tsx'

void Splash.preventAutoHideAsync().catch(() => {})
clearOut()
// Lets a check in the browser preview open any page.
if (__DEV__ && Platform.OS === 'web') Object.assign(globalThis, { go })
const Stack = createNativeStackNavigator<Pages>(), find = () => openMenu('find')
function Screen({ route }: NativeStackScreenProps<Pages, 'page'>) {
  const [a, b] = route.params.route.split('/')
  switch (a) {
    case '': return <TodayPage find={find} />
    case 'calendar': return <CalendarPage find={find} />
    case 'spending': return <SpendingPage find={find} />
    case 'emergency': return <EmergencyPage find={find} />
    case 'family': return <FamilyPage find={find} />
    case 'share': return <SharePage find={find} />
    case 'settings': return <SettingsPage find={find} />
    case 'trash': return <TrashPage find={find} />
    case 'r': return <DetailPage id={b} find={find} />
    case 'list': if (b === 'document') return <DocumentsPage find={find} />; if (TYPES.includes(b as RecordType) && !MODULES[b as RecordType].parents) return <ListPage key={b} type={b as RecordType} find={find} />
  }
  return <Page title="Page not found"><Empty action={<Btn title="Go to Today" onPress={() => go('')} />}>This page does not exist.</Empty></Page>
}
/** A tap on a widget opens the app at an address such as gharbook://go/r/<id>, gharbook://add/pay, gharbook://done/<id>/next_due or gharbook://snap. */
function follow(url?: string | null) {
  const m = url?.match(/^gharbook:\/\/(go|add|done|call|snap)\/?(.*)$/); if (!m) return
  const [, what, rest] = m
  // Always the form, never done straight away: any app can open an address like this.
  if (what === 'done') { const [id, key] = rest.split('/'), rec = getIx().byId.get(id), f = rec && finish(rec, key); go(rec ? 'r/' + id : ''); if (rec && f && f.how !== 'done') openAct({ rec, f }); return }
  // On iPhone a widget can only open its own app, so the app passes the number on.
  if (what === 'call') { const n = decodeURIComponent(rest).replace(/[^\d+*#,;]/g, ''); if (n) visit('tel:' + n); return }
  if (what === 'snap') { go(''); void snap() } else if (what === 'go') go(rest); else openMenu(isHappened(rest) ? rest : 'add')
}
/** A tap that arrives while the app is locked or still opening waits here, and is followed once. */
function useLinks(ready: boolean) {
  const open = useRef(ready), waiting = useRef<string | null>(null)
  useEffect(() => { open.current = ready; if (ready && waiting.current) { const url = waiting.current; waiting.current = null; follow(url) } }, [ready])
  useEffect(() => { if (Platform.OS === 'web') return; const take = (url?: string | null) => { if (open.current) follow(url); else if (url) waiting.current = url }; void Linking.getInitialURL().then(take); const s = Linking.addEventListener('url', e => take(e.url)); return () => s.remove() }, [])
}

export function App() {
  const [fonts, broken] = useFonts({ [face[400]]: HankenGrotesk_400Regular, [face[500]]: HankenGrotesk_500Medium, [face[600]]: HankenGrotesk_600SemiBold, [face[700]]: HankenGrotesk_700Bold, [face[800]]: HankenGrotesk_800ExtraBold, [face.mono]: IBMPlexMono_400Regular })
  useEffect(() => { void load().then(() => setTimeout(daily, 3000)) }, [])
  return fonts || broken ? <SafeAreaProvider><Safe><Shell /></Safe></SafeAreaProvider> : null
}
/** A fault in one screen shows this instead of an empty page. Records are already saved by then. */
class Safe extends Component<{ children: ReactNode }, { bad: string }> {
  state = { bad: '' }
  static getDerivedStateFromError(e: Error) { return { bad: e.message || 'Unknown fault' } }
  componentDidCatch() { void Splash.hideAsync().catch(() => {}) }
  render() { return this.state.bad ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 28 }}><Logo size={64} /><T k="h2">Something went wrong</T><T k="sub" style={{ textAlign: 'center' }}>Your records are safe. {this.state.bad}</T><Btn title="Open again" kind="primary" onPress={() => { openMenu(''); this.setState({ bad: '' }) }} /></View> : this.props.children }
}
function Shell() {
  const app = useApp(), t = useTheme(), locked = useLocked(), look = { ...DefaultTheme, dark: t.dark, colors: { ...DefaultTheme.colors, background: t.page, card: t.page, text: t.ink, primary: t.accent, border: t.line } }
  useClock(); useLockClock(); useLinks(app.ready && !locked)
  useEffect(() => { void SystemUI.setBackgroundColorAsync(t.page).catch(() => {}) }, [t])
  useEffect(() => { if (app.ready || app.failed) Splash.hide() }, [app.ready, app.failed])
  return <View style={{ flex: 1, backgroundColor: t.page }}><StatusBar style={t.dark ? 'light' : 'dark'} />
    {!app.ready ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 28 }}><Logo size={64} />{app.failed ? <><T k="h2" style={{ textAlign: 'center' }}>Sandook could not open your records</T><T k="sub" style={{ textAlign: 'center' }}>{app.failed}</T><Btn title="Try again" kind="primary" onPress={() => void load()} /></> : <><ActivityIndicator color={t.accent} /><T k="sub">Opening your records…</T></>}</View>
      : <><Behind><NavigationContainer ref={nav} theme={look} onReady={noteHere} onStateChange={noteHere} documentTitle={{ enabled: false }}><Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.page } }}><Stack.Screen name="page" component={Screen} initialParams={{ route: '' }} options={({ route }) => ({ animation: route.params.route.startsWith('r/') ? 'default' : 'fade' })} /></Stack.Navigator></NavigationContainer><Tabs /></Behind>
        <Hosts /><Layers /></>}
    <Toasts />{locked && <LockScreen />}</View>
}
/** Keeps screen readers out of the page while something covers it. Apart from Shell, so that opening a sheet does not draw the page behind it again. */
function Behind({ children }: { children: ReactNode }) { const covered = [useLayers().length > 0, useLocked()].includes(true); return <View style={{ flex: 1 }} accessibilityElementsHidden={covered} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}>{children}</View> }
const Hosts = () => { const here = useHere(); return <><FormHost /><ActHost /><PreviewHost /><SourceHost /><MenuHost here={here} /></> }
/** The bar at the bottom. */
function Tabs() {
  const route = useHere(), menu = useMenu(), t = useTheme(), edge = useSafeAreaInsets(), rec = route.startsWith('r/') ? getIx().byId.get(route.slice(2)) : undefined, here = rec ? `list/${rootOf(getIx(), rec).type}` : route, at = menu === 'all' ? 'all' : ['', 'calendar', 'list/document'].includes(here) ? here : 'all'
  const tab = (key: string, label: string, I: LucideIcon, press: () => void) => { const on = at === key, c = on ? t.accent : t.soft; return <Press accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={press} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 56 }}><View key={/* Drawn anew, because Android squares the corners when only the colour changes. */ String(on)} style={{ paddingHorizontal: 15, paddingVertical: 3, borderRadius: 14, backgroundColor: on ? t.wash : undefined }}><I size={21} color={c} strokeWidth={on ? 2.4 : 2} /></View><T maxFontSizeMultiplier={1.15} numberOfLines={1} style={{ fontFamily: face[600], fontSize: 12, lineHeight: 15 }} color={c}>{label}</T></Press> }
  return <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.bar, borderTopWidth: 1, borderColor: t.line, paddingBottom: edge.bottom, paddingHorizontal: 6 }}>{tab('', 'Today', Home, () => go(''))}{tab('calendar', 'Calendar', CalendarDays, () => go('calendar'))}<View style={{ flex: 1, alignItems: 'center' }}><Press accessibilityLabel="Add" onPress={() => openMenu('add')} style={{ width: 52, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: t.pen }}><Plus size={25} color={t.onPen} /></Press></View>{tab('list/document', 'Documents', FileText, () => go('list/document'))}{tab('all', 'All', LayoutGrid, () => openMenu('all'))}</View>
}
