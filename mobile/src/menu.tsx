// The sheets behind the bar at the bottom: Add, All, and Search.
import { CalendarDays, Camera, ChartNoAxesColumn, FolderHeart, Home, Settings, Share2, Siren, Trash2, type LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { dayOff } from '../../shared/helpers.ts'
import { finish, fullTitle, iso, isOver, rootOf, search } from '../../shared/logic.ts'
import { GROUPS, MODULES, TYPES, type Rec, type RecordType } from '../../shared/schema.ts'
import { openAct } from './act.tsx'
import { apply, attempt, go, live, open, toast, useIx } from './data.ts'
import { addPaper } from './files.tsx'
import { openForm } from './form.tsx'
import { Sheet } from './sheet.tsx'
import { areaOf, face, useTheme, type Area } from './theme.ts'
import { ICONS, Item, Mark, Press, SearchBox, T, Tile } from './ui.tsx'

type Entry = [route: string, label: string, icon: LucideIcon]
const top = (g: string) => TYPES.filter(t => MODULES[t].group === g), mod = (t: RecordType): Entry => [`list/${t}`, MODULES[t].plural, ICONS[t]]
export const NAV: [string, Entry[]][] = [['', [['', 'Today', Home], ['calendar', 'Calendar', CalendarDays], ['spending', 'Spending', ChartNoAxesColumn], ['emergency', 'Emergency page', Siren], ['family', 'Family file', FolderHeart]]], ...GROUPS.map((g): [string, Entry[]] => [g, top(g).map(mod)]), ['Sandook', [['share', 'Share with family', Share2], ['settings', 'Settings', Settings], ['trash', 'Trash', Trash2]]]]
const AREAS: Record<string, Area> = { Home: 'home', Money: 'money', People: 'people', Vault: 'vault' }
const areaAt = (page: string): Area => page === 'emergency' ? 'people' : page === 'spending' || page === 'family' ? 'money' : AREAS[NAV.find(([, items]) => items.some(([to]) => to === page))?.[0] ?? ''] ?? 'app'
/** Things that happen again and again to a record that is already here. */
const HAPPENED = { pay: { label: 'Paid a bill', types: ['bill', 'policy'], ask: 'Which one was paid?', icon: 'payment' }, serve: { label: 'Service or repair', types: ['thing', 'vehicle'], ask: 'What was serviced or repaired?', icon: 'service' }, claim: { label: 'Insurance claim', types: ['policy'], ask: 'Which policy is it under?', icon: 'claim' }, off: { label: 'Helper’s day off', types: ['helper'], ask: 'Who is off today?', icon: 'absence' } } as const satisfies Record<string, { label: string; types: RecordType[]; ask: string; icon: RecordType }>
export type Happened = keyof typeof HAPPENED
export const isHappened = (s: string): s is Happened => s in HAPPENED
type Which = '' | 'find' | 'add' | 'all' | Happened
const menu = live<Which>(''); export const useMenu = menu.use, openMenu = menu.set
const shut = () => menu.set('')
export function MenuHost({ here }: { here: string }) { const m = menu.use(); return m === 'find' ? <Find /> : m === 'add' ? <Add /> : m === 'all' ? <All here={here} /> : m ? <ForWhich key={m} what={m} /> : null }

const Tiles = ({ title, children }: { title: string; children: React.ReactNode }) => <View style={{ gap: 8 }}>{!!title && <T k="h3" color={useTheme().soft}>{title}</T>}<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>{children}</View></View>
function Big({ mark, title, note, on, onPress, disabled }: { mark: React.ReactNode; title: string; note?: number; on?: boolean; onPress: () => void; disabled?: boolean }) { const t = useTheme(); return <Press disabled={disabled} accessibilityState={{ selected: !!on, disabled: !!disabled }} onPress={onPress} style={{ width: '31.5%', flexGrow: 1, minHeight: 96, padding: 10, gap: 8, borderRadius: 17, backgroundColor: on ? t.wash : t.sunk, borderWidth: 1.5, borderColor: on ? t.accent : 'transparent' }}>{mark}<T style={{ fontFamily: face[600], fontSize: 13.5, lineHeight: 18 }}>{title}</T>{!!note && <T k="small" style={{ position: 'absolute', top: 11, right: 12 }}>{note}</T>}</Press> }
function Add() {
  const ix = useIx()
  return <Sheet title="Add" onClose={shut}><Tiles title="Just now"><Big mark={<Mark icon={Camera} area="vault" />} title="Photo of a paper" onPress={() => { shut(); addPaper() }} />{(Object.keys(HAPPENED) as Happened[]).filter(k => k !== 'off' || ix.byType.get('helper')?.length).map(k => <Big key={k} mark={<Tile t={HAPPENED[k].icon} />} title={HAPPENED[k].label} disabled={!HAPPENED[k].types.some(t => ix.byType.get(t)?.length)} onPress={() => openMenu(k)} />)}</Tiles>
    {GROUPS.map(g => <Tiles key={g} title={g}>{top(g).map(t => <Big key={t} mark={<Tile t={t} />} title={MODULES[t].label} onPress={() => { shut(); openForm({ type: t, then: open }) }} />)}</Tiles>)}</Sheet>
}
/** Which bill was paid, or what was repaired. */
function ForWhich({ what }: { what: Happened }) {
  const ix = useIx(), [q, setQ] = useState(''), h = HAPPENED[what], types: readonly RecordType[] = h.types, all = ix.all.filter(r => types.includes(r.type) && !isOver(r)).sort((a, b) => what === 'pay' ? String(a.next_due ?? '9999').localeCompare(b.next_due ?? '9999') : b.updated.localeCompare(a.updated)), rows = all.filter(r => fullTitle(ix, r).toLowerCase().includes(q.toLowerCase().trim())).slice(0, 40)
  const pick = (r: Rec) => { shut(); if (what === 'off') { const c = dayOff(ix, r, iso(new Date())); if (c) void attempt(apply(c)); else toast('That day off is noted already') } else if (what === 'claim') openForm({ type: 'claim', parent: r.id, then: () => open(r) }); else openAct({ rec: r, f: finish(r, what === 'pay' ? 'next_due' : 'service_due')!, own: what === 'serve' }) }
  return <Sheet title={h.ask} onClose={shut}>{all.length > 6 && <SearchBox value={q} onChange={setQ} label="Search" />}<View>{rows.map(r => <Item key={r.id} mark={<Tile t={r.type} />} title={fullTitle(ix, r)} sub={[MODULES[r.type].label, r.brand ?? r.company ?? r.insurer ?? r.reg_no].filter(Boolean).join(', ')} onPress={() => pick(r)} />)}</View>{!rows.length && <T k="sub">{q ? `Nothing matches “${q}”.` : 'Nothing to choose from yet.'}</T>}</Sheet>
}
function All({ here }: { here: string }) { const ix = useIx(); return <Sheet title="Everything" onClose={shut}>{NAV.map(([g, items]) => <Tiles key={g} title={g}>{items.map(([to, label, I]) => <Big key={to} mark={<Mark icon={I} area={areaAt(to)} />} title={label} note={to.startsWith('list/') ? ix.byType.get(to.slice(5) as RecordType)?.length : 0} on={here === to} onPress={() => { shut(); go(to) }} />)}</Tiles>)}</Sheet> }
function Find() {
  const ix = useIx(), [q, setQ] = useState(''), pages = NAV.flatMap(([, i]) => i).filter(([, l]) => q.trim() && l.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 3), recs = search(ix, q, 12)
  return <Sheet title="Search" onClose={shut}><SearchBox auto value={q} onChange={setQ} label="Name, number or plumber…" /><View style={{ minHeight: 120 }}>{q.trim() && !recs.length && !pages.length ? <T k="sub">Nothing matches “{q}”.</T> : null}{recs.map(r => <Item key={r.id} mark={<Mark icon={ICONS[r.type]} area={areaOf(r.type)} />} title={fullTitle(ix, r)} end={<T k="small">{MODULES[r.type].label}</T>} onPress={() => { shut(); open(rootOf(ix, r)) }} />)}{pages.map(([to, l, I]) => <Item key={to} mark={<Mark icon={I} area={areaAt(to)} />} title={l} end={<T k="small">Page</T>} onPress={() => { shut(); go(to) }} />)}</View></Sheet>
}
