import { BriefcaseBusiness, CalendarDays, Download, LayoutGrid, ListChecks, MonitorSmartphone, Moon, Plus, RotateCcw, Sun, Ticket, Timer, Trash2, Upload, CalendarCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { MODULES, type Rec } from '../shared/schema.ts'
import type { Profile } from '../shared/logic.ts'
import { pinWidget } from './phone/files.ts'
import { DateInput } from './pick.tsx'
import { ask, attempt, importZip, load, PHONE, restoreBackup, save, saveSettings, toast, useApp } from './store.ts'
import { Card, Empty, fmtDate, fmtDay, fmtSize, fmtTime, Head, plural, Seg } from './ui.tsx'

const stamp = (s: string) => { const d = new Date(s); return `${fmtDay(s)}, ${fmtTime(d.toTimeString().slice(0, 5))}` }
export function SettingsPage() {
  const { settings, backups, dir } = useApp(), file = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), [restored, setRestored] = useState(0)
  const run = async (p: () => Promise<{ records: number; files: number; missing: number }>) => { setBusy(true); const r = await attempt(p()); if (r) { await load(); setRestored(n => n + 1); toast(`Restored ${plural(r.records, 'record')}${r.files ? ` and ${plural(r.files, 'file')}` : ''}.${r.missing ? ` ${plural(r.missing, 'file')} could not be found.` : ''}`) } setBusy(false) }
  const sure = async (p: Parameters<typeof run>[0]) => { if (await ask({ title: 'Replace everything?', text: 'The backup takes the place of everything in Gharbook now. A full copy of the current state is saved first, so you can go back.', yes: 'Restore' })) await run(p) }
  return <><Head title="Settings" /><ProfileForm key={restored} start={settings.profile ?? {}} />
    <Card title="Appearance"><Seg label="Theme" value={settings.theme ?? 'system'} options={[['system', <><MonitorSmartphone size={15} aria-hidden />System</>], ['light', <><Sun size={15} aria-hidden />Light</>], ['dark', <><Moon size={15} aria-hidden />Dark</>]]} onPick={t => void attempt(saveSettings({ theme: t }))} /></Card>
    {PHONE && <WidgetsCard />}
    <Card title="Backup"><p>A backup is one zip with every record and file. It also has spreadsheets (CSV) and your original files, so it is useful even without Gharbook. {PHONE ? 'Copy it off this phone: if the phone is lost or the app is removed, the records go with it.' : 'Keep a copy on another drive.'}</p><p className="sub">{settings.last_export ? `Last downloaded ${fmtDate(settings.last_export)}.` : 'Not downloaded yet.'} The zip is not encrypted.</p>
      <div className="row wrap"><a className="btn primary" href="/api/export.zip" download onClick={() => setTimeout(() => void load(), 4000)}><Download size={15} aria-hidden />Download full backup</a><button type="button" disabled={busy} onClick={() => file.current!.click()}><Upload size={15} aria-hidden />{busy ? 'Restoring…' : 'Restore from a zip'}</button><input ref={file} type="file" accept=".zip" hidden onChange={e => { const f = e.target.files![0]; e.target.value = ''; if (f) void sure(() => importZip(f)) }} /></div>
      {backups.length > 0 && <details><summary>Automatic copies on this {PHONE ? 'phone' : 'computer'}</summary><p className="sub">One a day for the last 14 days, plus one before every restore. Daily copies hold records only; files stay in the data folder.</p><ul className="rows">{backups.map(b => <li key={b.name}><span className="grow">{b.name.startsWith('auto') ? 'Daily copy' : 'Before a restore'}, {stamp(b.at)} <small className="sub">{fmtSize(b.size)}</small></span><button type="button" disabled={busy} onClick={() => void sure(() => restoreBackup(b.name))}><RotateCcw size={14} aria-hidden />Restore</button></li>)}</ul></details>}</Card>
    <Card title="Where your data is">{PHONE ? <p>Only on this phone, inside the app. Gharbook has no internet access. Records on your computer are separate: to move them, download a full backup on one and restore it on the other. Restoring replaces what is there, it does not combine the two.</p> : <><p className="mono breakall">{dir}</p><p className="sub">The database and your files are stored here without encryption. Anyone who can sign in to this Windows account can open them. Turn on BitLocker or device encryption if you store ID documents.</p></>}</Card></>
}
const WIDGETS = [
  ['next', Ticket, 'exams', 'Next exam', 'Days left, reporting time, centre and your admit card'],
  ['today', CalendarCheck, 'home', 'Today', 'What is due and overdue. Tick it off, or tap it to change its status'],
  ['month', CalendarDays, 'home', 'Calendar', 'The month with the number of events on each day. Tap a day to see or add'],
  ['add', LayoutGrid, 'home', 'Quick add', 'Every form, one tap away'],
  ['study', Timer, 'learning', 'Study timer', 'Start, stop and save a session, with your last 7 days'],
  ['revise', ListChecks, 'exams', 'Revision', 'The next topic to revise, graded in one tap'],
  ['jobs', BriefcaseBusiness, 'career', 'Job search', 'Applications in play and what comes next'],
] as const
/** Home screen widgets, on the phone only. Android itself asks where to put one. */
function WidgetsCard() {
  const { settings } = useApp(), add = (name: string) => { let ok = false; try { ok = pinWidget(name) } catch { /* told below */ } if (!ok) toast('Your home screen adds widgets by hand: press and hold an empty spot, choose Widgets, then Gharbook') }
  return <Card title="Home screen widgets"><ul className="rows">{WIDGETS.map(([k, I, area, name, what]) => <li key={k}><span className="tile" data-area={area} aria-hidden><I /></span><span className="grow"><strong>{name}</strong><small className="about">{what}</small></span><button type="button" aria-label={`Add the ${name} widget`} onClick={() => add(k)}><Plus size={15} aria-hidden />Add</button></li>)}</ul>
    <label className="check"><input type="checkbox" checked={!!settings.widgets?.numbers} onChange={e => void attempt(saveSettings({ widgets: { numbers: e.target.checked } }))} /><span>Show my roll number on the exam widget<small className="about">Anyone who sees your home screen can read it</small></span></label>
    <p className="sub">You can also press and hold an empty spot on the home screen and choose Widgets. If a widget stops updating, allow Gharbook to run in the background in the phone's battery settings.</p></Card>
}
function ProfileForm({ start }: { start: Profile }) {
  const [p, setP] = useState<Profile>(start), [langs, setLangs] = useState((start.languages ?? []).join(', ')), [links, setLinks] = useState((start.links ?? []).map(l => l.url).join('\n'))
  const [mailLeft, setMailLeft] = useState(true), oddMail = mailLeft && !!p.email?.trim() && !/^\S+@\S+\.\S+$/.test(p.email.trim())
  const F = ({ k, label, type = 'text', hint }: { k: 'name' | 'dob' | 'headline' | 'email' | 'phone' | 'city' | 'region' | 'url'; label: string; type?: string; hint?: string }) => <div className="field"><label htmlFor={'p-' + k}>{label}</label>{type === 'date' ? <DateInput kind="date" id={'p-' + k} label={label} named value={p[k] ?? ''} onChange={v => setP(x => ({ ...x, [k]: v }))} /> : <input id={'p-' + k} type={type} inputMode={k === 'phone' ? 'tel' : k === 'url' ? 'url' : undefined} autoComplete="off" autoCapitalize={k === 'email' || k === 'url' ? 'none' : undefined} aria-invalid={(k === 'email' && oddMail) || undefined} onBlur={k === 'email' ? () => setMailLeft(true) : undefined} onFocus={k === 'email' ? () => setMailLeft(false) : undefined} value={p[k] ?? ''} onChange={e => setP(x => ({ ...x, [k]: e.target.value }))} />}{hint && <small>{hint}</small>}{k === 'email' && oddMail && <small className="error">This does not look like an email address</small>}</div>
  const now = JSON.stringify([p, langs, links]), kept = useRef(now), [state, setState] = useState<'' | 'saving' | 'saved'>('')
  const store = async () => {
    kept.current = now; const web = (s: string) => /^https?:\/\//i.test(s) ? s : 'https://' + s, net = (u: string) => { try { const h = new URL(u).hostname.replace(/^www\./, '').split('.')[0]; return h === 'linkedin' ? 'LinkedIn' : h === 'github' ? 'GitHub' : h[0].toUpperCase() + h.slice(1) } catch { return 'Website' } }
    const list = links.split('\n').map(s => s.trim()).filter(Boolean).map(web)
    setState('saving'); const ok = await attempt(saveSettings({ profile: { ...p, url: p.url?.trim() ? web(p.url.trim()) : undefined, name: p.name?.trim(), languages: langs.split(',').map(s => s.trim()).filter(Boolean), links: list.map(url => ({ network: net(url), url })) } }).then(() => true)); setState(ok ? 'saved' : ''); return ok
  }
  // Saved a moment after typing stops, and at once when the page or the app is left, so nothing typed here is lost.
  const latest = useRef(store); latest.current = store
  const flush = useRef(() => {}); flush.current = () => { if (kept.current !== now) void latest.current() }
  useEffect(() => { if (kept.current === now) return; setState(''); const t = setTimeout(() => flush.current(), 900); return () => clearTimeout(t) }, [now])
  useEffect(() => { const hide = () => { if (document.hidden) flush.current() }; document.addEventListener('visibilitychange', hide); return () => { document.removeEventListener('visibilitychange', hide); flush.current() } }, [])
  const submit = (e: React.FormEvent) => { e.preventDefault(); void latest.current().then(ok => ok && toast('Profile saved')) }
  return <Card title="Profile"><form onSubmit={submit} noValidate><div className="fields">
    {F({ k: 'name', label: 'Full name', hint: 'As on your Class X certificate. Documents are compared with this.' })}{F({ k: 'dob', label: 'Date of birth', type: 'date' })}{F({ k: 'headline', label: 'Headline', hint: 'For example Software developer' })}{F({ k: 'email', label: 'Email', type: 'email' })}{F({ k: 'phone', label: 'Phone' })}{F({ k: 'city', label: 'City' })}{F({ k: 'region', label: 'State' })}{F({ k: 'url', label: 'Website' })}
    <div className="field"><label htmlFor="p-l">Languages</label><input id="p-l" autoComplete="off" value={langs} onChange={e => setLangs(e.target.value)} /><small>Separate with commas</small></div><div className="field span"><label htmlFor="p-u">Profile links</label><textarea id="p-u" rows={2} value={links} onChange={e => setLinks(e.target.value)} /><small>LinkedIn, GitHub and so on, one per line</small></div></div><div className="row wrap"><button className="primary">Save profile</button><small className="sub" role="status">{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : 'Saves by itself as you type'}</small></div></form></Card>
}
export function TrashPage() {
  const { records } = useApp(), dead = records.filter(r => r.deleted), ids = new Map(dead.map(r => [r.id, r])), tops = dead.filter(r => !(r.parent && ids.get(r.parent)?.deleted === r.deleted)).sort((a, b) => b.deleted!.localeCompare(a.deleted!))
  const purge = async (rs: Rec[]) => { const one = rs.length === 1; if (await ask({ title: one ? 'Delete for good?' : 'Empty the trash?', text: one ? `“${rs[0].title}” and its files will be deleted. This cannot be undone.` : `All ${rs.length} items and their files will be deleted. This cannot be undone.`, yes: one ? 'Delete' : 'Delete all', bad: true })) void attempt(save(rs.map(r => ({ op: 'purge' as const, id: r.id }))), 'Deleted') }
  // A part deleted on its own goes along with its parent, so purge only the outermost ones.
  const outer = tops.filter(r => !(r.parent && ids.has(r.parent)))
  return <><Head title="Trash">{outer.length > 0 && <button type="button" onClick={() => purge(outer)}><Trash2 size={15} aria-hidden />Empty trash</button>}</Head>{tops.length ? <Card><ul className="rows">{tops.map(r => <li key={r.id}><span className="grow"><strong>{r.title}</strong><small className="about">{MODULES[r.type].label}, deleted {fmtDay(r.deleted)}</small></span><button type="button" onClick={() => void attempt(save([{ op: 'restore', id: r.id }]), 'Restored')}><RotateCcw size={14} aria-hidden />Restore</button><button type="button" className="icon" aria-label={`Delete ${r.title} for good`} onClick={() => purge([r])}><Trash2 size={15} /></button></li>)}</ul></Card> : <Empty>Nothing here. Deleted records wait here until you remove them for good.</Empty>}</>
}
