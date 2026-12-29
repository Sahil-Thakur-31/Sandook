import { native } from './node.ts'
export const pdfPages = (id: string) => { try { return native<number>('pdfPages', id) } catch { return 0 } }
/** Shows dates in the phone's calendar app, which asks before adding them. */
export const openCalendar = (ics: string) => { native('calendar', ics) }
export const openFile = (id: string) => { try { native('open', id) } catch (e) { dispatchEvent(new CustomEvent('gharbook-toast', { detail: { text: (e as Error).message, bad: true } })) } }

// The small window a home screen widget opens (src/sheet.tsx).
const tell = (name: string, ...a: unknown[]) => { if (window.Android) native(name, ...a) }
export const windowReady = () => tell('sheetReady')
export const closeWindow = () => tell('sheetClose')
export const openApp = (route: string) => tell('sheetOpenApp', route)
export const studySaved = () => tell('studySaved')
/** Asks the home screen to add a widget. False when this launcher cannot do that. */
export const pinWidget = (name: string) => native<boolean>('pinWidget', name)
