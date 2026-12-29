import { Download, ExternalLink, Eye, FileUp, Paperclip, Plus, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent, type ReactNode } from 'react'
import { docsOf } from '../shared/logic.ts'
import type { Rec } from '../shared/schema.ts'
import type { FormTarget } from './form.tsx'
import { openFile, pdfPages } from './phone/files.ts'
import { ask, attempt, go, link, PHONE, toast, upload, useIx } from './store.ts'
import { Dialog, fmtSize, plural } from './ui.tsx'

// One form and one preview can be open at a time, from anywhere in the app.
type Open = { form?: FormTarget; preview?: Rec }
let open: Open = {}; const subs = new Set<() => void>()
const set = (o: Open) => { open = o; subs.forEach(f => f()) }
export const useOpen = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => open)
export const openForm = (form: FormTarget) => set({ form })
export const preview = (r: Rec) => r.file ? set({ preview: r }) : go('r/' + r.id)
export const closeOpen = () => set({})

export async function addFiles(files: Iterable<File>, o: { kind?: string; links?: string[]; document?: string } = {}) {
  let added = 0, dup = 0, last: string | undefined
  for (const f of files) { const r = await attempt(upload(f, f.name, o)); if (r) { last = r.id; r.duplicate ? dup++ : added++ } }
  if (added || dup) toast([added && `${plural(added, 'file')} saved`, dup && `${plural(dup, 'file')} already here${o.links?.length ? ', now linked' : ''}`].filter(Boolean).join('. '), !o.kind && !o.document && added ? { action: { label: 'Sort now', run: () => go(added === 1 ? 'r/' + last : 'list/document') } } : {})
}
export function DropTarget({ onFiles, children, className = '', label, multiple = true, accept }: { onFiles: (f: File[]) => void; children: ReactNode; className?: string; label: string; multiple?: boolean; accept?: string }) {
  const input = useRef<HTMLInputElement>(null), [over, setOver] = useState(false)
  const stop = (e: DragEvent) => { e.preventDefault(); e.stopPropagation() }
  return <><button type="button" className={`drop ${over ? 'over' : ''} ${className}`} aria-label={label} onClick={() => input.current!.click()} onDragOver={e => { stop(e); setOver(true) }} onDragLeave={() => setOver(false)}
    onDrop={e => { stop(e); setOver(false); dispatchEvent(new Event('gharbook-drop')); const fs = [...e.dataTransfer.files]; if (fs.length) onFiles(multiple ? fs : fs.slice(0, 1)) }}>{children}</button>
    <input ref={input} type="file" hidden multiple={multiple} accept={accept} onChange={e => { const fs = [...e.target.files!]; e.target.value = ''; if (fs.length) onFiles(fs) }} /></>
}
/** The papers a record should have: filled ones open, empty ones accept a file. */
export function Slots({ rec, slots }: { rec: Rec; slots: readonly string[] }) {
  const docs = docsOf(useIx(), rec.id), others = docs.filter(d => !slots.includes(d.kind))
  return <div className="slots">
    {slots.map(s => { const have = docs.filter(d => d.kind === s); return have.length ? have.map(d => <DocTile key={d.id} d={d} name={have.length > 1 || s === 'Payslip' ? d.title : s} />).concat(['Payslip', 'Form 16 / Form 130', 'Certification'].includes(s) ? [<Add key={s + '+'} s={s} rec={rec} more />] : []) : <Add key={s} s={s} rec={rec} /> })}
    {others.map(d => <DocTile key={d.id} d={d} name={d.kind || d.title} />)}
    <DropTarget className="slot" label="Attach another file" onFiles={f => void addFiles(f, { links: [rec.id] })}><Paperclip size={15} aria-hidden /><span>Other file</span></DropTarget>
  </div>
}
const Add = ({ s, rec, more }: { s: string; rec: Rec; more?: boolean }) => <DropTarget className="slot" label={`Attach ${s}`} onFiles={f => void addFiles(f, { kind: s, links: [rec.id] })}><Plus size={15} aria-hidden /><span>{more ? `Another ${s.toLowerCase()}` : s}</span></DropTarget>
export const DocTile = ({ d, name }: { d: Rec; name?: string }) => <button type="button" className="slot full" onClick={() => preview(d)} title={d.file?.name ?? 'No file attached'}><Eye size={15} aria-hidden /><span>{name ?? d.title}</span></button>

export function FileView({ d }: { d: Rec }) {
  if (!d.file) return <DropTarget className="big" multiple={false} label="Attach a file to this document" onFiles={f => void addFiles(f, { document: d.id })}><FileUp size={22} aria-hidden /><span>{PHONE ? 'Choose the file' : 'Drop the file here, or click to choose it'}</span></DropTarget>
  const src = `/files/${d.id}?v=${d.file.sha.slice(0, 8)}`
  return <div className="fileview">
    {d.file.mime === 'application/pdf' && PHONE ? <PdfPages d={d} /> : d.file.mime === 'application/pdf' ? <iframe src={src + '#toolbar=0&navpanes=0&view=FitH'} title={d.title} /> : d.file.mime.startsWith('image/') ? <img src={src} alt={d.title} /> : d.file.mime.startsWith('text/') ? <TextFile src={src} /> : <p className="empty">{PHONE ? 'This type of file opens in another app.' : 'This type of file cannot be shown here. Download it to open it.'}</p>}
    <p className="filemeta"><span>{d.file.name} · {fmtSize(d.file.size)}</span>{PHONE && <button type="button" className="linky" onClick={() => openFile(d.id)}><ExternalLink size={14} aria-hidden /> Open in another app</button>}<a href={`${src}&download`}><Download size={14} aria-hidden /> Download</a></p>
  </div>
}
function TextFile({ src }: { src: string }) {
  const [text, setText] = useState<string | null>(null)
  useEffect(() => { let live = true; fetch(src).then(r => r.ok ? r.text() : Promise.reject()).then(t => live && setText(t), () => live && setText('This file could not be read.')); return () => { live = false } }, [src])
  return <pre className="textfile" tabIndex={0}>{text ?? 'Opening…'}</pre>
}
/** The phone's web view cannot show PDFs, so Android draws each page as a picture. */
function PdfPages({ d }: { d: Rec }) {
  const n = useMemo(() => pdfPages(d.id), [d.id, d.file.sha])
  return n ? <div className="pages">{Array.from({ length: n }, (_, i) => <img key={i} src={`/pdf/${d.id}/${i}?v=${d.file.sha.slice(0, 8)}`} alt={`${d.title}, page ${i + 1}`} loading="lazy" />)}</div> : <p className="empty">This PDF cannot be shown here. It may have a password. Open it in another app.</p>
}
export const ReplaceFile = ({ d }: { d: Rec }) => <DropTarget className="btn" multiple={false} label="Replace the file" onFiles={f => void ask({ title: 'Replace this file?', text: 'The file stored now will be deleted. This cannot be undone.', yes: 'Replace', bad: true }).then(yes => { if (yes) void addFiles(f, { document: d.id }) })}><RefreshCw size={15} aria-hidden />Replace file</DropTarget>
export const Preview = ({ d, onClose = closeOpen }: { d: Rec; onClose?: () => void }) => { const now = useIx().byId.get(d.id) ?? d; return <Dialog title={now.title} wide onClose={onClose}><div className="dialog-body"><FileView d={now} /></div><div className="dialog-foot"><a className="btn" href={link(now)} onClick={onClose}>Open details</a></div></Dialog> }
