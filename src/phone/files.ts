import { native, pieces } from './node.ts'
export const pdfPages = (id: string) => { try { return native<number>('pdfPages', id) } catch { return 0 } }
/** Shows dates in the phone's calendar app, which asks before adding them. */
export const openCalendar = (ics: string) => { native('calendar', ics) }
export const openFile = (id: string) => { try { native('open', id) } catch (e) { dispatchEvent(new CustomEvent('gharbook-toast', { detail: { text: (e as Error).message, bad: true } })) } }

// The small window a home screen widget opens (src/sheet.tsx).
const tell = (name: string, ...a: unknown[]) => { if (window.Android) native(name, ...a) }
export const windowReady = () => tell('sheetReady')
export const closeWindow = () => tell('sheetClose')
export const openApp = (route: string) => tell('sheetOpenApp', route)
/** Asks the home screen to add a widget. False when this launcher cannot do that. */
export const pinWidget = (name: string) => native<boolean>('pinWidget', name)

// Reminders, the app lock and sending a file. Android side: Reminders.java and Bridge.java.
export type Notify = { allowed: boolean; /** False once Android will not ask again, so only its settings page helps. */ canAsk: boolean }
export const notifyState = () => native<Notify>('notifyState')
/** Asks Android for permission. The answer arrives as a gharbook-notify event. */
export const askNotify = () => { native('notifyAsk') }
export const notifySettings = () => { native('notifySettings') }
/** Sends today's reminder through the same alarm as a real one, in about a minute. */
export const testReminder = () => { native('remindTest') }
export type LockState = { on: boolean; /** False when the phone itself has no PIN, pattern or fingerprint. */ ready: boolean }
export const lockState = () => native<LockState>('lockState')
/** Android asks for the fingerprint or PIN first. The answer arrives as a gharbook-lock event. */
export const setLock = (on: boolean) => { native('lockSet', on) }
/** Opens Android's list of apps to send a file with. */
export async function sendFile(name: string, b: Blob) { native('sendStart', name); for (const x of pieces(new Uint8Array(await b.arrayBuffer()))) native('sendChunk', x.b64); native('sendEnd') }
/** Opens the camera. Resolves with nothing when it is closed again without a photo. */
export const photograph = () => new Promise<Blob | null>(done => {
  addEventListener('gharbook-photo', e => { if ((e as CustomEvent<boolean>).detail) void fetch('/shot.jpg').then(r => r.blob()).then(done, () => done(null)); else done(null) }, { once: true })
  native('photo')
})
