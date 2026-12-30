// Makes the pictures shown in Android's list of widgets, from the real layouts in src/layouts.android.tsx with made-up records.
// Run "npm run previews" after changing a layout. It needs Edge or Chrome: set BROWSER to its path if it is not found.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'

const root = path.resolve(import.meta.dirname, '..'), tool = path.join(root, 'node_modules/expo-widgets'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sandook-')), icons = path.join(root, '../android/res/drawable')
const browser = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p))
if (!browser) throw new Error('Edge or Chrome was not found. Set BROWSER to its path.')

// The day in the pictures is always the same, so running this again changes nothing by itself.
const NOW = '2027-01-04T09:00:00', item = (on, label, title, amount, done) => ({ on, label, title, id: title, amount, done })
const due = [item('2027-01-02', 'Bill due', 'Water', 640, 'next_due'), item('2027-01-05', 'Bill due', 'House rent', 18000, 'next_due'), item('2027-01-09', 'Bill due', 'Electricity', 1450, 'next_due'), item('2027-01-18', 'Service due', 'Water purifier', null, 'service_due'), item('2027-01-26', 'Premium or renewal due', 'Car insurance', 9200, 'next_due')]
const bills = due.filter(d => d.amount).map(d => ({ on: d.on, amount: d.amount }))
const SAMPLES = {
  Due: [340, 262, { due, bills }], Next: [160, 160, { due: due.slice(2) }], Money: [160, 160, { bills: bills.slice(1), month: '2027-01', spent: 6320 }],
  Call: [340, 160, { call: [{ name: 'Dr. Rao', what: 'Doctor', phone: '1' }, { name: 'Suresh', what: 'Plumber', phone: '2' }, { name: 'Meena', what: 'Neighbour', phone: '3' }, { name: 'Imran', what: 'Electrician', phone: '4' }] }], Add: [340, 92, {}],
}

const names = Object.keys(SAMPLES), file = n => path.join(tmp, n).replaceAll('\\', '/')
fs.writeFileSync(file('list.json'), JSON.stringify({ widgets: names.map(n => ({ name: 'Gharbook' + n, initialLayout: './src/layouts.android.tsx' })) }))
execFileSync(process.execPath, [path.join(tool, 'scripts/build-layout-registry.mjs'), root.replaceAll('\\', '/'), 'android', file('layouts.json'), file('list.json')], { cwd: root, stdio: 'ignore' })
const layouts = JSON.parse(fs.readFileSync(file('layouts.json'), 'utf8')).widgets
const built = path.join(tool, 'android/build/generated/expo-widgets/res/raw/expo_widgets_bundle.bundle')
if (!fs.existsSync(built)) throw new Error('Build the Android app once first: that makes the file that draws widgets.')
const ctx = vm.createContext({ console }); vm.runInContext(`globalThis.self = globalThis; { const D = Date; globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : ['${NOW}'])) } } }`, ctx); vm.runInContext(fs.readFileSync(built, 'utf8'), ctx)

const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), PLACE = { start: 'flex-start', top: 'flex-start', center: 'center', end: 'flex-end', bottom: 'flex-end' }
const BOX = { topStart: 'start start', topCenter: 'start center', topEnd: 'start end', centerStart: 'center start', center: 'center center', centerEnd: 'center end', bottomStart: 'end start', bottomCenter: 'end center', bottomEnd: 'end end' }
function css(mods = []) {
  const out = []
  for (const m of mods) switch (m.$type) {
    case 'fillMaxSize': out.push('width:100%;height:100%'); break
    case 'fillMaxWidth': out.push('width:100%'); break
    case 'size': out.push(`width:${m.width}px;height:${m.height}px;flex:none`); break
    case 'width': out.push(`width:${m.width}px;flex:none`); break
    case 'height': out.push(`height:${m.height}px;flex:none`); break
    case 'background': out.push('background:' + m.color); break
    case 'cornerRadius': out.push(`border-radius:${m.radius}px;overflow:hidden`); break
    case 'padding': out.push(`padding:${m.top}px ${m.end}px ${m.bottom}px ${m.start}px`); break
    case 'openURL': break
    default: throw new Error('This script does not know the modifier ' + m.$type)
  }
  return out.join(';')
}
function icon(name, tint) {
  const x = fs.readFileSync(path.join(icons, name + '.xml'), 'utf8'), paths = [...x.matchAll(/android:pathData="([^"]+)"/g)].map(m => `<path d="${m[1]}"/>`).join('')
  return `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="${tint}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block">${paths}</svg>`
}
function html(n) {
  if (n == null || typeof n === 'boolean') return ''
  if (Array.isArray(n)) return n.map(html).join('')
  const p = n.props ?? {}, s = css(p.modifiers), kids = () => html(p.children), flex = (dir, along, across) => `<div style="display:flex;flex-direction:${dir};justify-content:${PLACE[along] ?? 'flex-start'};align-items:${PLACE[across] ?? 'flex-start'};min-width:0;${s}">${kids()}</div>`
  switch (n.type) {
    case 'react.fragment': return kids()
    case 'ColumnView': case 'LazyColumnView': return flex('column', p.verticalArrangement, p.horizontalAlignment)
    case 'RowView': return flex('row', p.horizontalArrangement, p.verticalAlignment)
    case 'BoxView': return `<div class="box" style="place-items:${BOX[p.contentAlignment ?? 'topStart']};${s}">${kids()}</div>`
    case 'SpacerView': return `<div style="${s}"></div>`
    case 'ImageView': return `<div style="${s}">${icon(p.source.uri, p.tint)}</div>`
    case 'TextView': return `<div style="color:${p.color};font-size:${p.fontSize}px;font-weight:${p.fontWeight ?? 400};white-space:${p.maxLines === 1 ? 'pre' : 'normal'};overflow:hidden;text-overflow:ellipsis;max-width:100%;${s}">${esc(p.text)}</div>`
    default: throw new Error('This script does not know ' + n.type)
  }
}
// Right after an update a layout gets what an older version had saved, so it has to draw without any of its data too.
for (const name of names) { Object.assign(ctx, { L: layouts['Gharbook' + name].layout, P: {}, E: { colorScheme: 'light', materialColors: {} } }); vm.runInContext('globalThis.__expoWidgetLayout = eval("(" + L + ")"); __expoWidgetRender(P, E)', ctx) }
let n = 0
for (const theme of ['light', 'dark']) for (const name of names) {
  const [w, h, props] = SAMPLES[name]; Object.assign(ctx, { L: layouts['Gharbook' + name].layout, P: props, E: { colorScheme: theme, materialColors: {} } })
  const tree = JSON.parse(vm.runInContext('globalThis.__expoWidgetLayout = eval("(" + L + ")"); JSON.stringify(__expoWidgetRender(P, E))', ctx)), page = file(name + theme + '.html'), out = path.join(root, 'assets/widgets', theme, `gharbook_${name.toLowerCase()}_preview.png`)
  fs.writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{margin:0;background:transparent}body{width:${w}px;height:${h}px;overflow:hidden;font-family:Roboto,"Segoe UI",sans-serif;line-height:1.24}.box{display:grid;grid-template-columns:minmax(0,1fr)}.box>*{grid-area:1/1}</style>${html(tree)}`)
  fs.mkdirSync(path.dirname(out), { recursive: true })
  execFileSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=3', '--default-background-color=00000000', `--user-data-dir=${file('browser')}`, `--window-size=${w},${h}`, `--screenshot=${out}`, 'file:///' + page], { stdio: 'ignore' }); n++
}
try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }) } catch { /* The browser may still hold its folder. The system clears it later. */ }
console.log(`${n} pictures written to assets/widgets`)
