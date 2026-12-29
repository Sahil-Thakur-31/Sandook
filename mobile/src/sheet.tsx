// Everything that covers the page: sheets from the bottom, and the small messages. Kept in one stack of our own, so one sheet can open another on both phones.
import { AlertTriangle, X } from 'lucide-react-native'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type ComponentRef, type Ref } from 'react'
import { AccessibilityInfo, Animated, BackHandler, Easing, Keyboard, PanResponder, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { dismiss, live, useToasts } from './data.ts'
import { useTheme } from './theme.ts'
import { Grow, IconBtn, Press, T } from './ui.tsx'
import { face } from './theme.ts'

const layers = live<{ id: number; node: ReactNode }[]>([]); let count = 0
export const useLayers = layers.use
/** Draws its contents above every page, wherever it is written. */
export function Portal({ children }: { children: ReactNode }) {
  const id = useRef(0)
  useLayoutEffect(() => { const all = layers.get(); if (!id.current) { id.current = ++count; layers.set([...all, { id: id.current, node: children }]) } else layers.set(all.map(l => l.id === id.current ? { ...l, node: children } : l)) })
  useLayoutEffect(() => () => { layers.set(layers.get().filter(l => l.id !== id.current)); id.current = 0 }, [])
  return null
}
export const Layers = () => <>{layers.use().map(l => <Fragment key={l.id}>{l.node}</Fragment>)}</>

let calm = false
AccessibilityInfo.isReduceMotionEnabled().then(v => { calm = v }, () => {}); AccessibilityInfo.addEventListener('reduceMotionChanged', v => { calm = v })
/** How much of the screen the keyboard covers. */
export function useKeyboard() {
  // Android counts from the top of the strip along the bottom edge, iPhone from the edge itself.
  const bar = useSafeAreaInsets().bottom * (Platform.OS === 'android' ? 1 : 0)
  const [h, setH] = useState(0)
  useEffect(() => { const ios = Platform.OS === 'ios', a = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', e => setH(e.endCoordinates.height)), b = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setH(0)); return () => { a.remove(); b.remove() } }, [])
  return h && h + bar
}
type Guard = () => boolean | Promise<boolean>
/** `guard` can hold it open, to ask about what was typed. `foot` stays in sight below the part that scrolls. */
export function Sheet({ title, children, foot, onClose, guard, still, scroll }: { title: string; children: ReactNode; foot?: ReactNode; onClose: () => void; guard?: Guard; /** For contents that scroll by themselves. */ still?: boolean; scroll?: Ref<ComponentRef<typeof ScrollView>> }) {
  const t = useTheme(), edge = useSafeAreaInsets(), { height } = useWindowDimensions(), keys = useKeyboard(), y = useRef(new Animated.Value(1)).current, pull = useRef(new Animated.Value(0)).current, gone = useRef(false)
  const leave = () => { if (gone.current) return; gone.current = true; Keyboard.dismiss(); Animated.timing(y, { toValue: 1, duration: calm ? 0 : 170, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => onClose()) }
  const close = async () => { if (!guard || await guard()) leave(); else Animated.spring(pull, { toValue: 0, useNativeDriver: true }).start() }
  const latest = useRef(close); latest.current = close
  useEffect(() => { Animated.timing(y, { toValue: 0, duration: calm ? 0 : 290, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); const b = BackHandler.addEventListener('hardwareBackPress', () => { void latest.current(); return true }); return () => b.remove() }, [])
  // The sheet follows the finger from its top edge, and closes when pulled far or fast enough.
  const drag = useRef(PanResponder.create({ onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && g.dy > Math.abs(g.dx), onPanResponderMove: (_, g) => pull.setValue(Math.max(0, g.dy)), onPanResponderRelease: (_, g) => { if (g.dy > 110 || g.vy > .8) void latest.current(); else Animated.spring(pull, { toValue: 0, useNativeDriver: true }).start() }, onPanResponderTerminate: () => pull.setValue(0) })).current
  const room = height - edge.top - 26, low = keys ? keys : edge.bottom
  return <Portal><View style={{ position: 'absolute', inset: 0, justifyContent: 'flex-end' }} accessibilityViewIsModal>
    <Animated.View style={{ position: 'absolute', inset: 0, backgroundColor: '#04100ccc', opacity: y.interpolate({ inputRange: [0, 1], outputRange: [.75, 0] }) }}><Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={() => void close()} /></Animated.View>
    <Animated.View style={{ maxHeight: room, backgroundColor: t.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden', paddingBottom: low, transform: [{ translateY: Animated.add(pull, y.interpolate({ inputRange: [0, 1], outputRange: [0, height] })) }] }}>
      <View {...drag.panHandlers}><View style={{ alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: t.edge, marginTop: 9 }} /><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 20, paddingRight: 8, paddingTop: 4, paddingBottom: 4 }}><Grow><T k="h1" numberOfLines={2} style={{ fontSize: 21, lineHeight: 27, letterSpacing: -.4 }}>{title}</T></Grow><IconBtn icon={X} label="Close" onPress={() => void close()} /></View></View>
      {still ? <View style={{ flexShrink: 1 }}>{children}</View> : <ScrollView ref={scroll} style={{ flexShrink: 1, flexGrow: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 20, gap: 16 }}>{children}</ScrollView>}
      {foot && <View style={{ borderTopWidth: 1, borderColor: t.line, paddingHorizontal: 20, paddingVertical: 12, gap: 8 }}>{foot}</View>}
    </Animated.View></View></Portal>
}
/** Two buttons side by side, with what went wrong above them. */
export const Foot = ({ fail, children }: { fail?: string; children: ReactNode }) => <>{fail ? <T k="error" accessibilityLiveRegion="assertive">{fail}</T> : null}<View style={{ flexDirection: 'row', gap: 10 }}>{children}</View></>

export function Toasts() {
  const list = useToasts(), t = useTheme(), edge = useSafeAreaInsets(), keys = useKeyboard(), last = list.at(-1), over = layers.use().length > 0
  useEffect(() => { if (last) AccessibilityInfo.announceForAccessibility(last.text) }, [last?.id])
  return <View pointerEvents="box-none" style={{ position: 'absolute', left: 14, right: 14, gap: 8, /* The buttons of an open sheet stay free. */ ...(over ? { top: edge.top + 10 } : { bottom: (keys || edge.bottom + 72) + 10 }) }}>{list.map(m => <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 4, minHeight: 52, borderRadius: 16, backgroundColor: m.bad ? t.danger : t.dark ? '#ecf3f0' : '#14211d', elevation: 8, shadowColor: '#000', shadowOpacity: .3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } }}>
    {m.bad && <AlertTriangle size={18} color="#fff" />}<Grow style={{ paddingVertical: 10 }}><T style={{ fontFamily: face[500], fontSize: 14.5, lineHeight: 20 }} color={m.bad ? '#fff' : t.dark ? '#14211d' : '#ecf3f0'}>{m.text}</T></Grow>
    {m.action && <Press hitSlop={6} onPress={() => { m.action!.run(); dismiss(m.id) }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}><T style={{ fontFamily: face[700] }} color={m.bad ? '#fff' : t.dark ? '#0b6f5b' : '#5fd6ba'}>{m.action.label}</T></Press>}
    <IconBtn icon={X} label="Dismiss" size={16} color={m.bad ? '#fff' : t.dark ? '#54635d' : '#a3b3ac'} onPress={() => dismiss(m.id)} /></View>)}</View>
}
