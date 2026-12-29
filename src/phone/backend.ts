// Runs the Gharbook server inside the phone app: answers the same /api requests, without any network.
import { Bad, Store } from '../../server/store.ts'
import { answer } from '../../server/routes.ts'
import { iso, makeIndex } from '../../shared/logic.ts'
import { reminders } from '../../shared/reminders.ts'
import { snapshot, tapped, type Tap } from '../../shared/widgets.ts'
import { native, pieces, readFileSync } from './node.ts'

let store: Store, broken = ''
try { store = new Store(window.Android.root()) } catch (e) { broken = `Your records could not be opened: ${(e as Error).message}` }
const SHEET = new URLSearchParams(location.search).has('sheet')
const daily = () => { if (!broken && !SHEET) try { store.dailyBackup(iso(new Date())); store.sweep() } catch (e) { console.error('Daily backup failed:', e) } }
daily(); document.addEventListener('visibilitychange', () => { if (!document.hidden) { daily(); show() } })

// Home screen widgets and reminders ------------------------------------------------------------------------------
let soon = 0
/** Hands Android what the widgets show and what to say on the coming mornings. Called after every change. */
function show() { clearTimeout(soon); soon = window.setTimeout(() => { if (broken) return; try { const s = store.state(), ix = makeIndex(s.records), today = iso(new Date()); native('widgets', JSON.stringify(snapshot(ix, s.settings, today))); native('reminders', JSON.stringify(reminders(ix, s.settings, today))) } catch (e) { console.error('Widgets were not updated:', e) } }, 120) }
/** Applies what was tapped on the widgets while no page was open. Anything that no longer fits is skipped. */
function taps(): boolean {
  const list = broken ? [] : native<Tap[]>('widgetTaps')
  for (const t of list) try {
    const c = tapped(makeIndex(store.state().records), t); if (c) store.batch(c.ops)
  } catch (e) { console.error('A widget change was skipped:', e) }
  if (list.length) native('widgetTapsDone', list.length)
  return list.length > 0
}
taps(); show()
// Android calls this when the page comes back after a widget changed something.
Object.assign(window, { gharbookRefresh: () => { taps(); show(); dispatchEvent(new Event('gharbook-reload')) } })

const body = async (b: BodyInit | null | undefined) => new Uint8Array(await new Response(b).arrayBuffer())
async function api(method: string, url: URL, init: RequestInit): Promise<unknown> {
  if (broken) throw new Bad(broken, 500)
  if (method !== 'GET') show()
  const pass = new Headers(init.headers).get('x-pass')
  return answer(store, { method, url, read: () => body(init.body), pass: pass ? decodeURIComponent(pass) : undefined })
}
const realFetch = window.fetch.bind(window)
window.fetch = async (input, init = {}) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href)
  if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return realFetch(input, init)
  const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
  try { const out = await api(init.method ?? 'GET', url, init); return out instanceof Uint8Array ? new Response(new Uint8Array(out)) : reply(out) } catch (e) {
    const known = e instanceof Bad; if (!known) console.error(e)
    return reply({ error: known ? e.message : `Something went wrong: ${(e as Error).message}`, fields: known ? e.fields : undefined }, known ? e.status : 500)
  }
}

// Downloads go to the phone's Downloads/Gharbook folder --------------------------------------------
async function saveAs(name: string, mime: string, write: (put: (b: Uint8Array) => Promise<void>) => Promise<void>) {
  native('saveStart', name, mime)
  try { await write(async b => { for (const x of pieces(b)) native('saveChunk', x.b64) }) } catch (e) { native('saveEnd', false); throw e }
  native('saveEnd', true)
}
async function download(a: HTMLAnchorElement) {
  const url = new URL(a.href)
  try {
    if (url.pathname === '/api/export.zip') { await saveAs(`gharbook-${iso(new Date())}.zip`, 'application/zip', put => store.exportZip(put)); store.setSettings({ last_export: iso(new Date()) }) }
    else if (url.pathname.startsWith('/files/')) { const f = store.file(url.pathname.slice(7)); if (!f) throw new Bad('That file is missing'); await saveAs(f.name, f.mime.split(';')[0], put => put(readFileSync(f.full))) }
    else { const b = await (await realFetch(a.href)).blob(); await saveAs(a.download || 'file', b.type || 'application/octet-stream', async put => put(new Uint8Array(await b.arrayBuffer()))) }
  } catch (e) { dispatchEvent(new CustomEvent('gharbook-toast', { detail: { text: `Could not save: ${(e as Error).message}`, bad: true } })) }
}
const isDownload = (a: HTMLAnchorElement) => a.hasAttribute('download') || (a.origin === location.origin && a.pathname.startsWith('/files/'))
document.addEventListener('click', e => { const a = (e.target as Element).closest?.('a'); if (a && isDownload(a)) { e.preventDefault(); void download(a) } }, true)
const click = HTMLAnchorElement.prototype.click
HTMLAnchorElement.prototype.click = function () { if (isDownload(this)) void download(this); else click.call(this) }
window.print = () => native('print', document.title)

// The phone's back button closes what is open before it goes back ------------------------------------
Object.assign(window, { gharbookBack: () => {
  const p = document.querySelector<HTMLElement>('.pick:popover-open:not(.ghost)'); if (p) { p.hidePopover(); return true }
  const d = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1)
  if (d) d.dispatchEvent(new Event('cancel', { cancelable: true })); else return false
  return true
} })
// The bottom bar stays where it is and the keyboard covers it.
const keyboard = () => { document.documentElement.toggleAttribute('data-keyboard', native<boolean>('keyboard')) }
Object.assign(window, { gharbookKeyboard: keyboard }); addEventListener('resize', keyboard)
// Status bar in the colour of the app's own theme.
const dark = matchMedia('(prefers-color-scheme: dark)'), bars = () => { const t = document.documentElement.dataset.theme; native('bars', t ? t === 'dark' : dark.matches) }
bars(); dark.addEventListener('change', bars); new MutationObserver(bars).observe(document.documentElement, { attributeFilter: ['data-theme'] })
