import { Bell, CalendarCheck, Download, LayoutGrid, Lock, MonitorSmartphone, Moon, Plus, RotateCcw, Sun, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { iso } from '../shared/logic.ts'
import { MIN_PASS } from '../shared/crypt.ts'
import { MODULES, type Rec } from '../shared/schema.ts'
import { askNotify, lockState, notifySettings, notifyState, pinWidget, setLock, testReminder, type LockState, type Notify } from './phone/files.ts'
import { DateInput } from './pick.tsx'
import { PassField, saveBlob } from './share.tsx'
import { ApiError, ask, attempt, importZip, load, lockedBackup, PHONE, restoreBackup, save, saveSettings, toast, useApp } from './store.ts'
import { Card, Dialog, Empty, fmtDate, fmtDay, fmtSize, fmtTime, Head, plural, Seg } from './ui.tsx'

const stamp = (s: string) => { const d = new Date(s); return `${fmtDay(s)}, ${fmtTime(d.toTimeString().slice(0, 5))}` }
type Restored = { records: number; files: number; missing: number }
export function SettingsPage() {
  const { settings, backups, dir } = useApp(), file = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), [restored, setRestored] = useState(0), [locked, setLocked] = useState<File | null>(null), [locking, setLocking] = useState(false)
  const done = async (r: Restored) => { await load(); setRestored(n => n + 1); toast(`Restored ${plural(r.records, 'record')}${r.files ? ` and ${plural(r.files, 'file')}` : ''}.${r.missing ? ` ${plural(r.missing, 'file')} could not be found.` : ''}`) }
  const sure = async (p: () => Promise<Restored>, f?: File) => {
    if (!await ask({ title: 'Replace everything?', text: 'The backup takes the place of everything in Gharbook now. A full copy of the current state is saved first, so you can go back.', yes: 'Restore' })) return
    setBusy(true); try { await done(await p()) } catch (e) { if (f && e instanceof ApiError && e.status === 401) setLocked(f); else toast((e as Error).message, { bad: true }) } setBusy(false)
  }
  return <><Head title="Settings" /><HomeForm key={restored} />
    {PHONE && <RemindCard />}
    <Card title="Appearance"><Seg label="Theme" value={settings.theme ?? 'system'} options={[['system', <><MonitorSmartphone size={15} aria-hidden />System</>], ['light', <><Sun size={15} aria-hidden />Light</>], ['dark', <><Moon size={15} aria-hidden />Dark</>]]} onPick={t => void attempt(saveSettings({ theme: t }))} /></Card>
    {PHONE && <LockCard />}{PHONE && <WidgetsCard />}
    <Card title="Backup"><p>A backup is one zip with every record and file, “Only me” included. It also has spreadsheets (CSV) and your original files, so it is useful even without Gharbook. {PHONE ? 'Copy it off this phone: if the phone is lost or the app is removed, the records go with it.' : 'Keep a copy on another drive.'}</p><p className="sub">{settings.last_export ? `Last made ${fmtDate(settings.last_export)}.` : 'None made yet.'}</p>
      <div className="row wrap"><button type="button" className="primary" onClick={() => setLocking(true)}><Lock size={15} aria-hidden />Backup with a passphrase</button><a className="btn" href="/api/export.zip" download onClick={() => setTimeout(() => void load(), 4000)}><Download size={15} aria-hidden />Plain zip</a><button type="button" disabled={busy} onClick={() => file.current!.click()}><Upload size={15} aria-hidden />{busy ? 'Restoring…' : 'Restore a backup'}</button><input ref={file} type="file" hidden onChange={e => { const f = e.target.files![0]; e.target.value = ''; if (f) void sure(() => importZip(f), f) }} /></div><p className="sub">Anyone who gets a plain zip can read it. A backup with a passphrase opens only in Gharbook.</p>
      {backups.length > 0 && <details><summary>Automatic copies on this {PHONE ? 'phone' : 'computer'}</summary><p className="sub">One a day for the last 14 days, plus one before every restore and every family file. Daily copies hold records only; files stay in the data folder.</p><ul className="rows">{backups.map(b => <li key={b.name}><span className="grow">{b.name.startsWith('auto') ? 'Daily copy' : 'Before a change'}, {stamp(b.at)} <small className="sub">{fmtSize(b.size)}</small></span><button type="button" disabled={busy} onClick={() => void sure(() => restoreBackup(b.name))}><RotateCcw size={14} aria-hidden />Restore</button></li>)}</ul></details>}</Card>
    <Card title="Where your data is">{PHONE ? <p>Only on this phone, inside the app. Gharbook has no internet access. Your computer and other phones have their own records: use <a href="#/share">Share with family</a> to bring them together, or a backup to move everything at once.</p> : <><p className="mono breakall">{dir}</p><p className="sub">The database and your files are stored here without encryption. Anyone who can sign in to this Windows account can open them. Turn on BitLocker or device encryption if you store ID documents.</p></>}</Card>
    {locking && <LockedBackup onClose={() => setLocking(false)} />}{locked && <Unlock file={locked} onClose={() => setLocked(null)} onDone={done} />}</>
}
function LockedBackup({ onClose }: { onClose: () => void }) {
  const [pass, setPass] = useState(''), [fail, setFail] = useState(''), [busy, setBusy] = useState(false)
  const make = async () => { if (pass.trim().length < MIN_PASS) return setFail(`Use at least ${MIN_PASS} characters`); setBusy(true); try { saveBlob(await lockedBackup(pass.trim()), `gharbook-backup-${iso(new Date())}.gharbook`); await load(); onClose(); toast('Backup made. Write the passphrase down') } catch (e) { setFail((e as Error).message); setBusy(false) } }
  return <Dialog title="Backup with a passphrase" onClose={onClose}><div className="dialog-body"><div className="fields"><PassField value={pass} onChange={v => { setPass(v); setFail('') }} make error={fail || undefined} hint={`At least ${MIN_PASS} characters`} /></div><p className="note">Write the passphrase on paper and keep it apart from this {PHONE ? 'phone' : 'computer'}. Without it, nobody can open the backup.</p></div><div className="dialog-foot"><button type="button" onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={busy} onClick={() => void make()}>{busy ? 'Locking…' : 'Make the backup'}</button></div></Dialog>
}
function Unlock({ file, onClose, onDone }: { file: File; onClose: () => void; onDone: (r: Restored) => Promise<void> }) {
  const [pass, setPass] = useState(''), [fail, setFail] = useState(''), [busy, setBusy] = useState(false)
  const open = async () => { setBusy(true); try { const r = await importZip(file, pass.trim()); onClose(); await onDone(r) } catch (e) { setFail((e as Error).message); setBusy(false) } }
  return <Dialog title="This backup is locked" onClose={onClose}><form onSubmit={e => { e.preventDefault(); void open() }}><div className="dialog-body"><div className="fields"><PassField value={pass} onChange={v => { setPass(v); setFail('') }} error={fail || undefined} hint="The one you chose when you made it" /></div></div><div className="dialog-foot"><button type="button" onClick={onClose}>Cancel</button><button className="primary" disabled={busy || !pass.trim()}>{busy ? 'Restoring…' : 'Restore'}</button></div></form></Dialog>
}
/** The name on the Today page, and the address for the emergency page. Saved a moment after typing stops. */
function HomeForm() {
  const { settings } = useApp(), [h, setH] = useState(settings.home ?? {}), now = JSON.stringify(h), kept = useRef(now), [state, setState] = useState<'' | 'saving' | 'saved'>('')
  const latest = useRef(() => {}); latest.current = () => { if (kept.current === now) return; kept.current = now; setState('saving'); void attempt(saveSettings({ home: { name: h.name?.trim() || undefined, address: h.address?.trim() || undefined } }).then(() => true)).then(ok => setState(ok ? 'saved' : '')) }
  useEffect(() => { if (kept.current === now) return; setState(''); const t = setTimeout(() => latest.current(), 800); return () => clearTimeout(t) }, [now])
  useEffect(() => { const hide = () => { if (document.hidden) latest.current() }; document.addEventListener('visibilitychange', hide); return () => { document.removeEventListener('visibilitychange', hide); latest.current() } }, [])
  return <Card title="Your home"><div className="fields"><div className="field"><label htmlFor="h-n">Name</label><input id="h-n" autoComplete="off" value={h.name ?? ''} onChange={e => setH(x => ({ ...x, name: e.target.value }))} /><small>Shown on Today, for example Sharma house</small></div>
    <div className="field span"><label htmlFor="h-a">Address</label><textarea id="h-a" rows={2} value={h.address ?? ''} onChange={e => setH(x => ({ ...x, address: e.target.value }))} /><small>For the emergency page only</small></div></div><small className="sub" role="status">{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : 'Saves by itself as you type'}</small></Card>
}
function RemindCard() {
  const { settings } = useApp(), r = settings.remind ?? {}, [st, setSt] = useState<Notify>(() => notifyState()), [sent, setSent] = useState(false), put = (p: Partial<typeof r>) => attempt(saveSettings({ remind: { ...r, ...p } }))
  const latest = useRef(put); latest.current = put
  useEffect(() => { const again = () => setSt(notifyState()), said = (e: Event) => { again(); if ((e as CustomEvent<boolean>).detail) void latest.current({ on: true }) }; addEventListener('gharbook-notify', said); document.addEventListener('visibilitychange', again); return () => { removeEventListener('gharbook-notify', said); document.removeEventListener('visibilitychange', again) } }, [])
  const on = !!r.on && st.allowed
  return <Card title="Reminders"><label className="check"><input type="checkbox" checked={on} onChange={e => { if (!e.target.checked) void put({ on: false }); else if (st.allowed) void put({ on: true }); else if (st.canAsk) askNotify(); else notifySettings() }} /><span>Remind me on this phone<small className="about">One message in the morning with what is due, only on days when something is. It works without the internet and can come a few minutes late.</small></span></label>
    {!st.allowed && !st.canAsk && <p className="note">Notifications are turned off for Gharbook on this phone. <button type="button" className="linky" onClick={notifySettings}>Open the phone's settings</button></p>}
    {on && <><div className="fields"><div className="field"><label htmlFor="r-at">Time</label><DateInput kind="time" id="r-at" label="Time" named value={r.at ?? '08:00'} onChange={v => v && void put({ at: v })} /></div></div>
      <label className="check"><input type="checkbox" checked={!!r.evening} onChange={e => void put({ evening: e.target.checked })} /><span>Also the evening before<small className="about">At 7 pm, for bills, vehicle papers, medicines and appointments due the next day</small></span></label>
      <div className="row wrap"><button type="button" onClick={() => { void attempt(Promise.resolve().then(testReminder)); setSent(true) }}><Bell size={15} aria-hidden />Send a test</button>{sent && <small className="sub" role="status">Coming in a minute or two. You can lock the phone. If it does not come, allow Gharbook to run in the background in the phone's battery settings.</small>}</div>
      <p className="sub">Android may bring it a few minutes late to save battery. If nothing arrives, allow Gharbook to run in the background, or start by itself, in the phone's battery settings.</p></>}</Card>
}
function LockCard() {
  const [s, setS] = useState<LockState>(() => lockState())
  useEffect(() => { const again = () => setS(lockState()); document.addEventListener('visibilitychange', again); addEventListener('gharbook-lock', again); return () => { document.removeEventListener('visibilitychange', again); removeEventListener('gharbook-lock', again) } }, [])
  return <Card title="App lock"><label className="check"><input type="checkbox" checked={s.on} disabled={!s.ready && !s.on} onChange={e => setLock(e.target.checked)} /><span>Ask for fingerprint, face or phone PIN<small className="about">When Gharbook opens, and after it has been away for a minute. The recent apps screen shows a blank page.</small></span></label>{!s.ready && <p className="note">Set a screen lock in the phone's settings first.</p>}</Card>
}
const WIDGETS = [
  ['due', CalendarCheck, 'app', 'What is due', 'Late and coming up. Tick it off without opening the app'],
  ['add', LayoutGrid, 'app', 'Quick add', 'Photo of a bill, paid a bill, repair, and more'],
] as const
/** Home screen widgets, on the phone only. Android itself asks where to put one. */
function WidgetsCard() {
  const { settings } = useApp(), add = (name: string) => { let ok = false; try { ok = pinWidget(name) } catch { /* told below */ } if (!ok) toast('Your home screen adds widgets by hand: press and hold an empty spot, choose Widgets, then Gharbook') }
  return <Card title="Home screen widgets"><ul className="rows">{WIDGETS.map(([k, I, area, name, what]) => <li key={k}><span className="tile" data-area={area} aria-hidden><I /></span><span className="grow"><strong>{name}</strong><small className="about">{what}</small></span><button type="button" aria-label={`Add the ${name} widget`} onClick={() => add(k)}><Plus size={15} aria-hidden />Add</button></li>)}</ul>
    <label className="check"><input type="checkbox" checked={!!settings.widgets?.details} onChange={e => void attempt(saveSettings({ widgets: { details: e.target.checked } }))} /><span>Name private things on widgets and reminders<small className="about">Health, medicines and “Only me” records say only “Private” unless this is on</small></span></label>
    <p className="sub">You can also press and hold an empty spot on the home screen and choose Widgets. If a widget stops updating, allow Gharbook to run in the background in the phone's battery settings.</p></Card>
}
export function TrashPage() {
  const { records } = useApp(), dead = records.filter(r => r.deleted), ids = new Map(dead.map(r => [r.id, r])), tops = dead.filter(r => !(r.parent && ids.get(r.parent)?.deleted === r.deleted)).sort((a, b) => b.deleted!.localeCompare(a.deleted!))
  const purge = async (rs: Rec[]) => { const one = rs.length === 1; if (await ask({ title: one ? 'Delete for good?' : 'Empty the trash?', text: one ? `“${rs[0].title}” and its files will be deleted. This cannot be undone.` : `All ${rs.length} items and their files will be deleted. This cannot be undone.`, yes: one ? 'Delete' : 'Delete all', bad: true })) void attempt(save(rs.map(r => ({ op: 'purge' as const, id: r.id }))), 'Deleted') }
  // A part deleted on its own goes along with its parent, so purge only the outermost ones.
  const outer = tops.filter(r => !(r.parent && ids.has(r.parent)))
  return <><Head title="Trash">{outer.length > 0 && <button type="button" onClick={() => purge(outer)}><Trash2 size={15} aria-hidden />Empty trash</button>}</Head>{tops.length ? <Card><ul className="rows">{tops.map(r => <li key={r.id}><span className="grow"><strong>{r.title}</strong><small className="about">{MODULES[r.type].label}, deleted {fmtDay(r.deleted)}</small></span><button type="button" onClick={() => void attempt(save([{ op: 'restore', id: r.id }]), 'Restored')}><RotateCcw size={14} aria-hidden />Restore</button><button type="button" className="icon" aria-label={`Delete ${r.title} for good`} onClick={() => purge([r])}><Trash2 size={15} /></button></li>)}</ul></Card> : <Empty>Nothing here. Deleted records wait here until you remove them for good.</Empty>}</>
}
