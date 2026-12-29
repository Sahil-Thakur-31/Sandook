import { Check, FolderOpen, RefreshCw, Send, Users } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { isPrivate } from '../shared/logic.ts'
import { makePassphrase, MIN_PASS } from '../shared/crypt.ts'
import type { Pick } from '../shared/merge.ts'
import { fieldOf, GROUPS, MODULES, TYPES, type Rec } from '../shared/schema.ts'
import type { Preview } from '../server/store.ts'
import { sendFile } from './phone/files.ts'
import { ApiError, attempt, joinShare, load, makeShare, openShare, PHONE, toast, useIx, useToday } from './store.ts'
import { Card, Dialog, Empty, fmtDate, fmtDay, Head, plural, Seg, Tile } from './ui.tsx'

/** Saves a file made on this page. */
export const saveBlob = (b: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000) }
/** A passphrase to type or to have made. It is shown while typing, because whoever opens the file needs the very same one. */
export function PassField({ value, onChange, label = 'Passphrase', make, error, hint }: { value: string; onChange: (v: string) => void; label?: string; make?: boolean; error?: string; hint?: ReactNode }) {
  return <div className={`field span ${error ? 'bad' : ''}`}><label htmlFor="pass">{label}</label><div className="row"><input id="pass" className="mono grow" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={error ? true : undefined} value={value} onChange={e => onChange(e.target.value)} />{make && <button type="button" onClick={() => onChange(makePassphrase())}><RefreshCw size={15} aria-hidden />Make one</button>}</div>{(error || hint) && <small className={error ? 'error' : ''}>{error ?? hint}</small>}</div>
}
const NAME = 'gharbook-my-name', myName = () => { try { return localStorage.getItem(NAME) ?? '' } catch { return '' } }

export function SharePage() {
  const [step, setStep] = useState<'' | 'send'>(''), [file, setFile] = useState<File | null>(null), input = useRef<HTMLInputElement>(null)
  return <><Head title="Share with family" sub="Each person keeps their own copy. A file brings the two up to date" />
    <div className="starts">
      <button type="button" data-area="app" onClick={() => setStep('send')}><span className="tile" aria-hidden><Send /></span><span><strong>Make a file to send</strong><small>Locked with a passphrase, so it is safe to send on any app</small></span></button>
      <button type="button" data-area="app" onClick={() => input.current!.click()}><span className="tile" aria-hidden><FolderOpen /></span><span><strong>Open a file you were sent</strong><small>See what would change before anything is added</small></span></button>
      <input ref={input} type="file" hidden onChange={e => { const f = e.target.files![0]; e.target.value = ''; if (f) setFile(f) }} />
    </div>
    <Card title="How it works"><ol className="steps"><li>You make a file and send it, for example on WhatsApp. Tell them the passphrase some other way, such as in person.</li><li>They open it in Gharbook on their phone or computer. New records are added, and newer changes replace older ones.</li><li>If you both changed the same thing, they are asked which one is right.</li><li>They send a file back to you, and you both have everything.</li></ol>
      <p className="sub">Records marked “Only me”, and their papers, are never put in a file. Health records and medicines start that way.</p></Card>
    {step === 'send' && <SendDialog onClose={() => setStep('')} />}{file && <OpenDialog key={file.name + file.lastModified} file={file} onClose={() => setFile(null)} />}</>
}

function SendDialog({ onClose }: { onClose: () => void }) {
  const ix = useIx(), today = useToday(), all = useMemo(() => ix.all.filter(r => !r.parent && !isPrivate(id => ix.byId.get(id), r)), [ix]), hidden = ix.all.filter(r => !r.parent).length - all.length
  const [what, setWhat] = useState<'all' | 'some'>('all'), [on, setOn] = useState<Set<string>>(new Set()), [pass, setPass] = useState(''), [from, setFrom] = useState(myName), [busy, setBusy] = useState(false), [fail, setFail] = useState(''), [made, setMade] = useState<File | null>(null)
  const flip = (ids: string[], to: boolean) => setOn(s => { const n = new Set(s); for (const id of ids) to ? n.add(id) : n.delete(id); return n })
  const make = async () => {
    if (pass.trim().length < MIN_PASS) return setFail(`Use at least ${MIN_PASS} characters.`)
    setBusy(true); setFail('')
    try { const b = await makeShare(what === 'all' ? null : [...on], pass.trim(), from.trim()); try { localStorage.setItem(NAME, from.trim()) } catch { /* only means it is typed again */ } setMade(new File([b], `gharbook-${today}.gharbook`)) } catch (e) { setFail((e as Error).message) }
    setBusy(false)
  }
  if (made) return <Dialog title="Your file is ready" onClose={onClose}><div className="dialog-body"><p>They will need this passphrase to open it. Do not send it in the same chat as the file.</p><p className="bigpass mono">{pass.trim()}</p><p className="sub">Gharbook does not keep the passphrase. If it is lost, make a new file.</p></div>
    <div className="dialog-foot"><button type="button" onClick={onClose}>Done</button>{PHONE && <button type="button" onClick={() => saveBlob(made, made.name)}>Save to Downloads</button>}<button type="button" className="primary" onClick={() => PHONE ? void attempt(sendFile(made.name, made)) : saveBlob(made, made.name)}><Send size={15} aria-hidden />{PHONE ? 'Send' : 'Save the file'}</button></div></Dialog>
  return <Dialog title="Make a file to send" onClose={onClose}><div className="dialog-body">
      {all.length ? <><Seg label="What to share" value={what} options={[['all', `Everything (${all.length})`], ['some', 'Choose']]} onPick={setWhat} />
        {hidden > 0 && <p className="sub">{plural(hidden, 'record')} marked “Only me” {hidden === 1 ? 'stays' : 'stay'} out.</p>}
        {what === 'some' && <div className="sharepick">{TYPES.filter(t => GROUPS.includes(MODULES[t].group as 'Home')).map(t => { const rs = all.filter(r => r.type === t).sort((a, b) => a.title.localeCompare(b.title)), n = rs.filter(r => on.has(r.id)).length; return rs.length > 0 && <details key={t}><summary><label className="check" onClick={e => e.stopPropagation()}><input type="checkbox" checked={n === rs.length} ref={x => { if (x) x.indeterminate = n > 0 && n < rs.length }} onChange={() => flip(rs.map(r => r.id), n < rs.length)} aria-label={`All ${MODULES[t].plural.toLowerCase()}`} /></label><Tile t={t} /><strong className="grow">{MODULES[t].plural}</strong><small>{n} of {rs.length}</small></summary><ul>{rs.map(r => <li key={r.id}><label className="check"><input type="checkbox" checked={on.has(r.id)} onChange={e => flip([r.id], e.target.checked)} /><span>{r.title}</span></label></li>)}</ul></details> })}</div>}
        <div className="fields"><PassField value={pass} onChange={v => { setPass(v); setFail('') }} make hint={`At least ${MIN_PASS} characters. Without it nobody can open the file, not even you.`} /><div className="field"><label htmlFor="from">Your name</label><input id="from" autoComplete="off" value={from} onChange={e => setFrom(e.target.value)} /><small>So they know who sent it</small></div></div></>
        : <Empty>There is nothing to share yet. Records marked “Only me” are left out.</Empty>}</div>
    <div className="dialog-foot">{fail && <p className="error" role="alert">{fail}</p>}<button type="button" onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={busy || !all.length || (what === 'some' && !on.size)} onClick={() => void make()}>{busy ? 'Locking…' : 'Make the file'}</button></div></Dialog>
}

function OpenDialog({ file, onClose }: { file: File; onClose: () => void }) {
  const ix = useIx(), [pass, setPass] = useState(''), [see, setSee] = useState<Preview | null>(null), [picks, setPicks] = useState<Record<string, Pick>>({}), [busy, setBusy] = useState(false), [fail, setFail] = useState('')
  const open = async () => { setBusy(true); setFail(''); try { const p = await openShare(file, pass.trim()); setSee(p); setPicks(Object.fromEntries(p.conflicts.map(c => [c.key, c.pick]))) } catch (e) { setFail(e instanceof ApiError && e.status === 401 && !pass.trim() ? 'Enter the passphrase you were told.' : (e as Error).message) } setBusy(false) }
  const join = async () => { setBusy(true); setFail(''); try { const r = await joinShare(see!.token, picks); await load(); onClose(); toast(`Done: ${[r.added && `${r.added} added`, r.changed && `${r.changed} updated`, r.trashed && `${r.trashed} moved to trash`].filter(Boolean).join(', ') || 'nothing had changed'}`) } catch (e) { setFail((e as Error).message); setBusy(false) } }
  if (!see) return <Dialog title="Open a family file" onClose={onClose}><form onSubmit={e => { e.preventDefault(); void open() }}><div className="dialog-body"><p className="breakall">{file.name}</p><div className="fields"><PassField value={pass} onChange={v => { setPass(v); setFail('') }} error={fail || undefined} hint="The one the sender told you" /></div></div><div className="dialog-foot"><button type="button" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Opening…' : 'Open'}</button></div></form></Dialog>
  const none = !see.added.length && !see.changed.length && !see.trashed.length && !see.conflicts.length && !see.files
  const list = (title: string, rs: { type: Rec['type']; title: string; fields?: string[] }[]) => rs.length > 0 && <details open={rs.length < 7}><summary>{title}: {rs.length}</summary><ul className="rows">{rs.map((r, i) => <li key={i}><Tile t={r.type} /><span className="grow"><strong>{r.title}</strong><small className="about">{r.fields?.length ? r.fields.join(', ') : MODULES[r.type].label}</small></span></li>)}</ul></details>
  const say = (v: unknown, c: Preview['conflicts'][number]): string => { const f = c.field ? fieldOf(c.type, c.field) : undefined; return c.field === null ? String(v) : v == null || v === '' ? 'Empty' : f?.type === 'date' ? fmtDate(String(v)) : f?.type === 'ref' ? ix.byId.get(String(v))?.title ?? 'A new record' : f?.type === 'refs' ? plural((v as string[]).length, 'record') : f?.type === 'bool' ? v ? 'Yes' : 'No' : Array.isArray(v) ? v.join(', ') : f?.type === 'money' ? '₹' + (v as number).toLocaleString('en-IN') : typeof v === 'object' ? (v as { name?: string }).name ?? 'A file' : String(v) }
  return <Dialog title={see.from ? `From ${see.from}` : 'What would change'} onClose={onClose}><div className="dialog-body">
      <p className="sub">Made on {fmtDay(see.made)}. Nothing is changed until you press Add to mine.</p>
      {none && <p className="row"><Check size={18} aria-hidden />You already have everything in this file.</p>}
      {see.conflicts.length > 0 && <section className="stack"><h3>You both changed {plural(see.conflicts.length, 'thing')}. Which is right?</h3>{see.conflicts.map(c => <fieldset key={c.key} className="conflict"><legend>{c.title}<small> {c.label}</small></legend>{(['mine', 'theirs'] as const).map(k => <label key={k} className={`check ${picks[c.key] === k ? 'on' : ''}`}><input type="radio" name={c.key} checked={picks[c.key] === k} onChange={() => setPicks(p => ({ ...p, [c.key]: k }))} /><span><strong>{say(c[k], c)}</strong><small className="about">{k === 'mine' ? 'Yours' : see.from ? `From ${see.from}` : 'Theirs'}, {fmtDay(k === 'mine' ? c.mineAt : c.theirsAt)}{c.pick === k ? ' (newer)' : ''}</small></span></label>)}</fieldset>)}</section>}
      {list('Added', see.added)}{list('Updated', see.changed)}{list('Moved to trash', see.trashed)}{see.files > 0 && <p className="sub">With {plural(see.files, 'file')}.</p>}
      {see.skipped > 0 && <p className="note">{plural(see.skipped, 'record')} in the file could not be used, because {see.skipped === 1 ? 'it belongs' : 'they belong'} to something that is not here.</p>}
    </div>
    <div className="dialog-foot">{fail && <p className="error" role="alert">{fail}</p>}<button type="button" onClick={onClose}>{none ? 'Close' : 'Cancel'}</button>{!none && <button type="button" className="primary" disabled={busy} onClick={() => void join()}><Users size={15} aria-hidden />{busy ? 'Adding…' : 'Add to mine'}</button>}</div></Dialog>
}
