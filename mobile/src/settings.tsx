import { Bell, CalendarCheck, Download, Hourglass, LayoutGrid, Lock, MonitorSmartphone, Moon, Phone, RotateCcw, Sun, Trash2, Upload as UploadIcon, Wallet } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { AppState, Linking, Platform, View } from 'react-native'
import { MIN_PASS } from '../../shared/crypt.ts'
import { MODULES, type Rec } from '../../shared/schema.ts'
import { backup, importZip, restore, type Upload } from './backend'
import { ask, attempt, getIx, load, save, saveSettings, toast, useApp, useBack, type Failure } from './data.ts'
import { pickOne } from './files.tsx'
import { canLock, setLock, useLockOn } from './lock.tsx'
import { askNotify, notifyState, testReminder, type Notify } from './notify.ts'
import { DateInput } from './pick.tsx'
import { PassField, Ready } from './share.tsx'
import { Foot, Sheet } from './sheet.tsx'
import { face } from './theme.ts'
import { Act, Box, Btn, Card, Empty, fmtDate, fmtDay, fmtSize, fmtTime, Grow, IconBtn, Item, Lines, Link, Mark, More, Note, Page, plural, Row, Seg, T, Tick } from './ui.tsx'

const IOS = Platform.OS === 'ios', PHONE = IOS ? 'iPhone' : 'phone'
const stamp = (s: string) => `${fmtDay(s)}, ${fmtTime(new Date(s).toTimeString().slice(0, 5))}`
type Restored = { records: number; files: number; missing: number }
export function SettingsPage({ find }: { find: () => void }) {
  const { settings } = useApp(), [again, setAgain] = useState(0)
  return <Page title="Settings" find={find}><HomeForm key={again} /><RemindCard />
    <Card title="Appearance"><Seg label="Theme" value={(settings.theme ?? 'system') as 'system' | 'light' | 'dark'} options={[['system', 'System', MonitorSmartphone], ['light', 'Light', Sun], ['dark', 'Dark', Moon]]} onPick={t => void attempt(saveSettings({ theme: t }))} /></Card>
    <LockCard /><WidgetsCard /><BackupCard onDone={() => setAgain(n => n + 1)} />
    <Card title="Where your data is"><T>Only on this {PHONE}, inside the app. Sandook never uses the internet. Your computer and other phones have their own records: use <Link to="share">Share with family</Link> to bring them together, or a backup to move everything at once.</T>{IOS && <T k="sub">If iCloud Backup is on, your {PHONE}'s own backup includes Sandook's records. You can leave it out in the {PHONE}'s Settings, under your name, iCloud, iCloud Backup.</T>}</Card></Page>
}
function BackupCard({ onDone }: { onDone: () => void }) {
  const { settings, backups } = useApp(), [busy, setBusy] = useState(''), [locking, setLocking] = useState(false), [locked, setLocked] = useState<Upload | null>(null), [made, setMade] = useState<{ uri: string; pass?: string } | null>(null)
  const done = async (r: Restored) => { await load(); onDone(); toast(`Restored ${plural(r.records, 'record')}${r.files ? ` and ${plural(r.files, 'file')}` : ''}.${r.missing ? ` ${plural(r.missing, 'file')} could not be found.` : ''}`) }
  const sure = async (p: () => Promise<Restored>, f?: Upload) => { if (!await ask({ title: 'Replace everything?', text: 'The backup takes the place of everything in Sandook now. A full copy of the current state is saved first, so you can go back.', yes: 'Restore' })) return; setBusy('restore'); try { await done(await p()) } catch (e) { if (f && (e as Failure).status === 401) setLocked(f); else toast((e as Error).message, { bad: true }) } setBusy('') }
  const plain = async () => { setBusy('zip'); const uri = await attempt(backup()); if (uri) { setMade({ uri }); await load() } setBusy('') }
  return <Card title="Backup"><T>A backup is one zip with every record and file, “Only me” included. It also has spreadsheets (CSV) and your original files, so it is useful even without Sandook. Copy it off this {PHONE}: if the {PHONE} is lost or the app is removed, the records go with it.</T><T k="sub">{settings.last_export ? `Last made ${fmtDate(settings.last_export)}.` : 'None made yet.'}</T>
    <Btn title="Backup with a passphrase" icon={Lock} kind="primary" onPress={() => setLocking(true)} /><Row wrap><Btn title={busy === 'zip' ? 'Making…' : 'Plain zip'} icon={Download} disabled={!!busy} style={{ flexGrow: 1 }} onPress={() => void plain()} /><Btn title={busy === 'restore' ? 'Restoring…' : 'Restore a backup'} icon={UploadIcon} disabled={!!busy} style={{ flexGrow: 1 }} onPress={async () => { const f = await pickOne(); if (f) await sure(() => importZip(f), f) }} /></Row><T k="sub">Anyone who gets a plain zip can read it. A backup with a passphrase opens only in Sandook or Gharbook.</T>
    {backups.length > 0 && <More title={`Automatic copies on this ${PHONE}`}><T k="sub">One a day for the last 14 days, plus one before every restore and every family file. Daily copies hold records only; files stay in the app.</T><Lines>{backups.map(b => <Item key={b.name} title={b.name.startsWith('auto') ? 'Daily copy' : 'Before a change'} sub={`${stamp(b.at)}, ${fmtSize(b.size)}`} end={<Btn small title="Restore" icon={RotateCcw} disabled={!!busy} onPress={() => void sure(() => restore(b.name))} />} />)}</Lines></More>}
    {locking && <LockedBackup onClose={() => setLocking(false)} onMade={(uri, pass) => { setLocking(false); setMade({ uri, pass }) }} />}{locked && <Unlock file={locked} onClose={() => setLocked(null)} onDone={done} />}{made && <Ready title="Your backup is ready" uri={made.uri} pass={made.pass} about={made.pass ? `Write the passphrase on paper and keep it apart from this ${PHONE}. Without it, nobody can open the backup.` : `Keep it somewhere other than this ${PHONE}.`} onClose={() => setMade(null)} />}</Card>
}
function LockedBackup({ onClose, onMade }: { onClose: () => void; onMade: (uri: string, pass: string) => void }) {
  const [pass, setPass] = useState(''), [fail, setFail] = useState(''), [busy, setBusy] = useState(false)
  const make = async () => { const p = pass.trim(); if (p.length < MIN_PASS) return setFail(`Use at least ${MIN_PASS} characters`); setBusy(true); try { const uri = await backup(p); await load(); onMade(uri, p) } catch (e) { setFail((e as Error).message); setBusy(false) } }
  return <Sheet title="Backup with a passphrase" onClose={onClose} foot={<Foot><Btn title="Cancel" style={{ flex: 1 }} onPress={onClose} /><Btn title={busy ? 'Locking…' : 'Make the backup'} kind="primary" disabled={busy} style={{ flex: 1 }} onPress={() => void make()} /></Foot>}><PassField value={pass} onChange={v => { setPass(v); setFail('') }} make error={fail || undefined} hint={`At least ${MIN_PASS} characters`} /><Note>Write the passphrase on paper and keep it apart from this {PHONE}. Without it, nobody can open the backup.</Note></Sheet>
}
function Unlock({ file, onClose, onDone }: { file: Upload; onClose: () => void; onDone: (r: Restored) => Promise<void> }) {
  const [pass, setPass] = useState(''), [fail, setFail] = useState(''), [busy, setBusy] = useState(false)
  const open = async () => { setBusy(true); try { const r = await importZip(file, pass.trim()); onClose(); await onDone(r) } catch (e) { setFail((e as Error).message); setBusy(false) } }
  return <Sheet title="This backup is locked" onClose={onClose} foot={<Foot><Btn title="Cancel" style={{ flex: 1 }} onPress={onClose} /><Btn title={busy ? 'Restoring…' : 'Restore'} kind="primary" disabled={busy || !pass.trim()} style={{ flex: 1 }} onPress={() => void open()} /></Foot>}><PassField value={pass} onChange={v => { setPass(v); setFail('') }} error={fail || undefined} hint="The one you chose when you made it" /></Sheet>
}
/** The name on the Today page, and the address for the emergency page. Saved a moment after typing stops. */
function HomeForm() {
  const { settings } = useApp(), [h, setH] = useState(settings.home ?? {}), now = JSON.stringify(h), kept = useRef(now), [state, setState] = useState<'' | 'saving' | 'saved'>('')
  const latest = useRef(() => {}); latest.current = () => { if (kept.current === now) return; kept.current = now; setState('saving'); void attempt(saveSettings({ home: { name: h.name?.trim() || undefined, address: h.address?.trim() || undefined } }).then(() => true)).then(ok => setState(ok ? 'saved' : '')) }
  useEffect(() => { if (kept.current === now) return; setState(''); const t = setTimeout(() => latest.current(), 800); return () => clearTimeout(t) }, [now])
  useEffect(() => { const s = AppState.addEventListener('change', a => { if (a !== 'active') latest.current() }); return () => { s.remove(); latest.current() } }, [])
  return <Card title="Your home"><View style={{ gap: 5 }}><T style={{ fontFamily: face[600], fontSize: 14 }}>Name</T><Box accessibilityLabel="Name" autoCapitalize="words" value={h.name ?? ''} onChangeText={name => setH(x => ({ ...x, name }))} /><T k="small">Shown on Today, for example Sharma house</T></View><View style={{ gap: 5 }}><T style={{ fontFamily: face[600], fontSize: 14 }}>Address</T><Box accessibilityLabel="Address" multiline value={h.address ?? ''} onChangeText={address => setH(x => ({ ...x, address }))} /><T k="small">For the emergency page only</T></View><T k="small" accessibilityLiveRegion="polite">{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : 'Saves by itself as you type'}</T></Card>
}
function RemindCard() {
  const { settings } = useApp(), r = settings.remind ?? {}, [st, setSt] = useState<Notify>({ allowed: false, canAsk: true }), [sent, setSent] = useState(false), put = (p: Partial<typeof r>) => attempt(saveSettings({ remind: { ...r, ...p } })), on = !!r.on && st.allowed, own = () => void Linking.openSettings()
  useBack(() => { notifyState().then(setSt, () => {}) })
  const flip = async (v: boolean) => { if (!v) return void put({ on: false }); if (st.allowed) return void put({ on: true }); if (!st.canAsk) return own(); const s = await attempt(askNotify()); if (s) { setSt(s); if (s.allowed) void put({ on: true }) } }
  const late = IOS ? '' : ' It can come up to an hour late, when the phone is saving battery.'
  return <Card title="Reminders"><Tick on={on} title={`Remind me on this ${PHONE}`} about={`One message in the morning with what is due, only on days when something is. It works without the internet.${late}`} onChange={v => void flip(v)} />
    {!st.allowed && !st.canAsk && <Note onPress={own}>Notifications are turned off for Sandook. Tap to open the {PHONE}'s settings.</Note>}
    {on && <><View style={{ gap: 5 }}><T style={{ fontFamily: face[600], fontSize: 14 }}>Time</T><DateInput kind="time" label="Time" value={r.at ?? '08:00'} onChange={v => { if (v) void put({ at: v }) }} /></View><Tick on={!!r.evening} title="Also the evening before" about="At 7 pm, for bills, vehicle papers, medicines and appointments due the next day" onChange={v => void put({ evening: v })} />
      <Row wrap><Btn title="Send a test" icon={Bell} onPress={() => { void attempt(testReminder(getIx(), settings)); setSent(true) }} /></Row>{sent && <T k="small" accessibilityLiveRegion="polite">Coming in about a minute. You can lock the {PHONE}.{IOS ? '' : ' If it does not come, allow Sandook to run in the background in the phone’s battery settings.'}</T>}</>}</Card>
}
function LockCard() {
  const on = useLockOn(), [ready, setReady] = useState(true); useBack(() => { canLock().then(setReady, () => {}) })
  return <Card title="App lock"><Tick on={on} disabled={!ready && !on} title={IOS ? 'Ask for Face ID, Touch ID or passcode' : 'Ask for fingerprint, face or phone PIN'} about={`When Sandook opens, and after it has been away for a minute. Its page is hidden in the list of open apps${Platform.OS === 'android' && Number(Platform.Version) < 33 ? ', and screenshots are off.' : '.'}`} onChange={v => void attempt(setLock(v))} />{!ready && <Note>Set a screen lock in the {PHONE}'s settings first.</Note>}</Card>
}
const WIDGETS = [['What is due', 'Dates and amounts coming up. Tap one to open it, or its tick when it is paid', CalendarCheck], ['Next up', 'Days left until the next thing that is due', Hourglass], ['Money', 'What there is to pay, and what was spent this month', Wallet], ['Call', '112 and the people you saved, one tap away', Phone], ['Quick add', 'Photo of a bill, paid a bill, repair, and more', LayoutGrid]] as const
function WidgetsCard() {
  const { settings } = useApp()
  return <Card title="Home screen widgets"><Lines>{WIDGETS.map(([name, what, I]) => <Item key={name} mark={<Mark icon={I} />} title={name} sub={what} />)}</Lines><T k="sub">{IOS ? 'To add one, press and hold an empty spot on the home screen, tap Edit, then Add Widget, and choose Sandook.' : 'To add one, press and hold an empty spot on the home screen, choose Widgets, then Sandook.'}</T>
    <Tick on={!!settings.widgets?.details} title="Name private things on widgets and reminders" about="Health, medicines and “Only me” records say only “Private” unless this is on" onChange={v => void attempt(saveSettings({ widgets: { details: v } }))} /></Card>
}
export function TrashPage({ find }: { find: () => void }) {
  const { records } = useApp(), dead = records.filter(r => r.deleted), ids = new Map(dead.map(r => [r.id, r])), tops = dead.filter(r => !(r.parent && ids.get(r.parent)?.deleted === r.deleted)).sort((a, b) => b.deleted!.localeCompare(a.deleted!))
  const purge = async (rs: Rec[]) => { const one = rs.length === 1; if (await ask({ title: one ? 'Delete for good?' : 'Empty the trash?', text: one ? `“${rs[0].title}” and its files will be deleted. This cannot be undone.` : `All ${rs.length} items and their files will be deleted. This cannot be undone.`, yes: one ? 'Delete' : 'Delete all', bad: true })) void attempt(save(rs.map(r => ({ op: 'purge' as const, id: r.id }))), 'Deleted') }
  // A part deleted on its own goes along with its parent, so purge only the outermost ones.
  const outer = tops.filter(r => !(r.parent && ids.has(r.parent)))
  return <Page title="Trash" find={find} actions={outer.length > 0 ? <Act label="Empty trash" icon={Trash2} onPress={() => void purge(outer)} /> : undefined}>{tops.length ? <Card><Lines>{tops.map(r => <Item key={r.id} title={r.title} sub={`${MODULES[r.type].label}, deleted ${fmtDay(r.deleted)}`} end={<Row gap={0}><IconBtn icon={RotateCcw} size={18} label={`Restore ${r.title}`} onPress={() => void attempt(save([{ op: 'restore', id: r.id }]), 'Restored')} /><IconBtn icon={Trash2} size={17} label={`Delete ${r.title} for good`} onPress={() => void purge([r])} /></Row>} />)}</Lines></Card> : <Empty>Nothing here. Deleted records wait here until you remove them for good.</Empty>}<Grow style={{ flex: 0 }} /></Page>
}
