// Reminders. shared/reminders.ts works out what to say on each coming morning; here it is handed to the phone, which says it even when the app is closed.
import * as N from 'expo-notifications'
import { Platform } from 'react-native'
import { iso } from '../../shared/logic.ts'
import { reminders } from '../../shared/reminders.ts'
import { bodyOf, waiting } from '../../shared/waiting.ts'
import type { Index, Settings } from '../../shared/logic.ts'

const CHANNEL = 'due', WEB = Platform.OS === 'web'
/** An iPhone keeps at most 64 waiting messages for an app. */
const MOST = Platform.OS === 'ios' ? 60 : 120
if (!WEB) N.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) })
const channel = async () => { if (Platform.OS === 'android') await N.setNotificationChannelAsync(CHANNEL, { name: 'What is due', importance: N.AndroidImportance.DEFAULT, lockscreenVisibility: N.AndroidNotificationVisibility.PRIVATE }) }

let line = Promise.resolve(), said = ''
/** One at a time, and only when something is different. */
export function plan(ix: Index, settings: Settings) {
  if (WEB) return
  const list = waiting(ix, settings, new Date(), MOST), now = JSON.stringify(list); if (now === said) return; said = now
  line = line.then(async () => {
    if (said !== now) return
    for (const x of await N.getAllScheduledNotificationsAsync()) if (x.identifier !== 'test') await N.cancelScheduledNotificationAsync(x.identifier)
    if (!list.length) return
    await channel()
    for (const x of list) await N.scheduleNotificationAsync({ identifier: x.id, content: { title: x.m.title, body: bodyOf(x.m) }, trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: x.when, channelId: CHANNEL } })
  }).catch(e => { said = ''; console.warn('Reminders were not set', e) })
}
export type Notify = { allowed: boolean; /** False once the phone will not ask again, so only its settings page helps. */ canAsk: boolean }
export const notifyState = async (): Promise<Notify> => { if (WEB) return { allowed: true, canAsk: true }; const p = await N.getPermissionsAsync(); return { allowed: p.granted, canAsk: p.canAskAgain } }
export const askNotify = async (): Promise<Notify> => { if (WEB) return { allowed: true, canAsk: true }; await channel(); const p = await N.requestPermissionsAsync(); return { allowed: p.granted, canAsk: p.canAskAgain } }
/** Today's message through the same road as a real one, in about a minute. */
export async function testReminder(ix: Index, settings: Settings) {
  if (WEB) return
  await channel(); const m = reminders(ix, { ...settings, remind: { ...settings.remind, on: true } }, iso(new Date())).mornings.find(x => x.day === iso(new Date()))
  await N.scheduleNotificationAsync({ identifier: 'test', content: m ? { title: m.title, body: bodyOf(m) } : { title: 'Reminders are working', body: 'There is nothing new to say today.' }, trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now() + 60000), channelId: CHANNEL } })
}
