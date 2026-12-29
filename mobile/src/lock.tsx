// The app lock. The phone itself checks the finger, face or PIN; Sandook only hears yes or no.
import * as Auth from 'expo-local-authentication'
import * as Screen from 'expo-screen-capture'
import { useEffect, useRef, useState } from 'react'
import { AppState, BackHandler, Platform, View } from 'react-native'
import { getLocal, oldLock, setLocal } from './backend'
import { live } from './data.ts'
import { useTheme } from './theme.ts'
import { Btn, Logo, T } from './ui.tsx'

const WEB = Platform.OS === 'web', AWAY = 60e3
/** Read before anything is shown, so the records never flash up first. Until it is chosen here, the choice made in the earlier Android app counts. */
const chosen = live(WEB ? false : getLocal<boolean>('lock') ?? oldLock()), shut = live(chosen.get())
export const useLocked = shut.use, useLockOn = chosen.use
/** False when the phone has no screen lock, because then there is nothing to ask for. */
export const canLock = async () => !WEB && await Auth.getEnrolledLevelAsync() !== Auth.SecurityLevel.NONE
const check = async (why: string) => (await Auth.authenticateAsync({ promptMessage: why, cancelLabel: 'Cancel', disableDeviceFallback: false })).success
/** Hides the page in the list of open apps. Android can only do that by stopping screenshots too. */
const cover = (on: boolean) => { if (WEB) return; void (Platform.OS === 'ios' ? on ? Screen.enableAppSwitcherProtectionAsync() : Screen.disableAppSwitcherProtectionAsync() : on ? Screen.preventScreenCaptureAsync('lock') : Screen.allowScreenCaptureAsync('lock')).catch(() => {}) }
/** Turning it on or off both need the finger, face or PIN. */
export async function setLock(on: boolean) { if (!await check(on ? 'Turn on the app lock' : 'Turn off the app lock')) return; setLocal('lock', on); chosen.set(on); cover(on) }
/** Locks again after a minute away. */
export function useLockClock() {
  const left = useRef(0)
  useEffect(() => { cover(chosen.get()); const s = AppState.addEventListener('change', a => { if (a === 'background') left.current ||= Date.now(); else if (a === 'active') { if (left.current && chosen.get() && Date.now() - left.current > AWAY) shut.set(true); left.current = 0 } }); return () => s.remove() }, [])
}
export function LockScreen() {
  const t = useTheme(), asking = useRef(false), [no, setNo] = useState(false)
  const ask = async () => { if (asking.current) return; asking.current = true; try { if (!await canLock() || await check('Open Sandook')) shut.set(false); else setNo(true) } catch { setNo(true) } asking.current = false }
  useEffect(() => { void ask(); const b = BackHandler.addEventListener('hardwareBackPress', () => { BackHandler.exitApp(); return true }); return () => b.remove() }, [])
  return <View accessibilityViewIsModal style={{ position: 'absolute', inset: 0, backgroundColor: t.page, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 32 }}><Logo size={76} /><T k="h1">Sandook is locked</T>{no && <T k="sub">Use your finger, face or phone PIN to open it.</T>}<Btn title="Unlock" kind="primary" style={{ minWidth: 180 }} onPress={() => void ask()} /></View>
}
