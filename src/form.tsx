import { Plus, Trash2, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { EXAMS, type ExamTemplate } from '../shared/library.ts'
import { fullTitle, pasteCell, search } from '../shared/logic.ts'
import { DateInput, optionsOf, Select } from './pick.tsx'
import { DOC_GROUPS, MODULES, SKILL_LEVELS, TYPES, type Field, type Rec, type RecordType } from '../shared/schema.ts'
import { ApiError, askDiscard, attempt, save, toast, useIx, type Op } from './store.ts'
import { Bubbles, Dialog, ICONS, plural } from './ui.tsx'

/** Things a document, goal or expense can belong to. */
const LINKABLE = TYPES.filter(t => !['document', 'score', 'keydate', 'result', 'pay', 'role', 'pack', 'expense', 'resume', 'session', 'subject', 'mock', 'topic'].includes(t))
const CREATABLE: RecordType[] = ['skill', 'topic', 'contact', 'exam', 'course', 'project']

/** A typed date that cannot be read, such as 31 November. */
const unreadable = (root: HTMLElement | null) => [...root?.querySelectorAll('input') ?? []].filter(x => x.validity.customError)

export function RefPicker({ f, value, onChange, id, self }: { f: Field; value: string[]; onChange: (v: string[]) => void; id?: string; self?: string }) {
  const ix = useIx(), [q, setQ] = useState(''), [open, setOpen] = useState(false), [hi, setHi] = useState(0), single = f.type === 'ref', listId = useId()
  const types = f.to ? [f.to] : LINKABLE
  const found = useMemo(() => {
    const pool = q.trim() ? search(ix, q, 200) : types.flatMap(t => ix.byType.get(t) ?? []).sort((a, b) => b.updated.localeCompare(a.updated))
    return pool.filter(r => types.includes(r.type) && !value.includes(r.id) && r.id !== self).slice(0, 8)
  }, [ix, q, value])
  const name = q.trim(), canCreate = !!name && !!f.to && CREATABLE.includes(f.to) && !(ix.byType.get(f.to) ?? []).some(r => r.title.toLowerCase() === name.toLowerCase())
  const pick = (r: Rec) => { onChange(single ? [r.id] : [...value, r.id]); setQ(''); setHi(0); if (single) setOpen(false) }
  const create = async () => { const r = await attempt(save([{ op: 'create', type: f.to!, data: { title: name } }])); if (r) { pick(r[0]); toast(`Added ${MODULES[f.to!].label.toLowerCase()}: ${name}`) } }
  const n = found.length + (canCreate ? 1 : 0)
  return <div className="picker" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
    {value.map(v => { const r = ix.byId.get(v); return <span className="chip" key={v}>{r ? fullTitle(ix, r) : 'In trash'}<button type="button" aria-label={`Remove ${r?.title ?? 'link to a record in the trash'}`} onClick={() => onChange(value.filter(x => x !== v))}><X size={12} /></button></span> })}
    {!(single && value.length) && <input id={id} role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" autoComplete="off" value={q} placeholder={value.length ? 'Add another' : canCreate || CREATABLE.includes(f.to!) ? 'Search or type a new one' : 'Search'}
      onFocus={() => setOpen(true)} onChange={e => { setQ(e.target.value); setOpen(true); setHi(0) }}
      onKeyDown={e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi(h => Math.min(n - 1, h + 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)) }
        else if (e.key === 'Enter' && (name || open)) { e.preventDefault(); if (found[hi]) pick(found[hi]); else if (canCreate) void create() }
        else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false) } else if (e.key === 'Backspace' && !q && value.length) onChange(value.slice(0, -1))
      }} />}
    {open && (n > 0 || !!name) && <ul className="pop" id={listId} role="listbox">
      {found.map((r, i) => { const I = ICONS[r.type]; return <li key={r.id} role="option" aria-selected={i === hi} className={i === hi ? 'hi' : ''} onMouseDown={e => { e.preventDefault(); pick(r) }}><I size={14} aria-hidden /> {fullTitle(ix, r)}<small>{MODULES[r.type].label}</small></li> })}
      {canCreate && <li role="option" aria-selected={hi === found.length} className={hi === found.length ? 'hi' : ''} onMouseDown={e => { e.preventDefault(); void create() }}><Plus size={14} aria-hidden /> Add “{name}”</li>}
      {!n && <li className="none">Nothing found</li>}
    </ul>}
  </div>
}

export function Input({ f, value, onChange, id, error, self, bare }: { f: Field; value: any; onChange: (v: any) => void; id: string; error?: string; self?: string; bare?: boolean }) {
  const common = { id, name: f.key, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || f.hint ? `${id}-d` : undefined, 'aria-label': bare ? f.label : undefined } as const
  switch (f.type) {
    case 'ref': return <RefPicker f={f} id={id} value={value ? [value] : []} onChange={v => onChange(v[0] ?? null)} self={self} />
    case 'refs': return <RefPicker f={f} id={id} value={value ?? []} onChange={onChange} self={self} />
    case 'select':
      if (f.options === SKILL_LEVELS) { const n = value ? SKILL_LEVELS.indexOf(value) + 1 : 0; return <span className="level"><Bubbles value={n} label={f.label} onPick={x => onChange(x === n ? null : SKILL_LEVELS[x - 1])} /><small>{value ? value.slice(2) : 'Not set'}</small></span> }
      return <Select id={id} label={f.label} named={!bare} invalid={!!error} describedBy={common['aria-describedby']} value={value ?? ''} options={optionsOf(f)} dots={f.key === 'status'} placeholder="Choose" empty={f.required ? undefined : 'Not set'} onChange={v => onChange(v || null)} />
    case 'bool': return <label className="check"><input {...common} type="checkbox" checked={!!value} onChange={e => onChange(e.target.checked)} />{!bare && f.label}</label>
    case 'long': return <textarea {...common} rows={3} value={value ?? ''} onChange={e => onChange(e.target.value)} />
    case 'lines': return <textarea {...common} rows={4} value={Array.isArray(value) ? value.join('\n') : value ?? ''} onChange={e => onChange(e.target.value.split('\n'))} />
    case 'list':
      if (f.options) { const on: string[] = value ?? []; return <div className="ticks">{Object.entries(DOC_GROUPS).map(([g, o]) => <fieldset key={g}><legend>{g}</legend>{o.map(x => <label key={x} className="check"><input type="checkbox" checked={on.includes(x)} onChange={e => onChange(e.target.checked ? [...on, x] : on.filter(y => y !== x))} />{x}</label>)}</fieldset>)}</div> }
      return <input {...common} autoComplete="off" value={Array.isArray(value) ? value.join(',') : value ?? ''} onChange={e => onChange(e.target.value.split(','))} />
    case 'number': case 'money': return <input {...common} inputMode="decimal" className="num" autoComplete="off" value={value ?? ''} onChange={e => onChange(e.target.value)} />
    case 'date': case 'month': case 'time': case 'datetime': return <DateInput kind={f.type} id={id} name={f.key} label={f.label} named={!bare} invalid={!!error} describedBy={common['aria-describedby']} value={value ?? ''} onChange={onChange} />
    case 'url': return <input {...common} inputMode="url" autoComplete="off" autoCapitalize="none" value={value ?? ''} onChange={e => onChange(e.target.value)} />
    default: return <input {...common} className={f.id ? 'mono' : ''} autoComplete="off" value={value ?? ''} onChange={e => onChange(e.target.value)} />
  }
}
export function FieldRow({ f, value, onChange, error, self }: { f: Field; value: any; onChange: (v: any) => void; error?: string; self?: string }) {
  const id = useId(), wide = ['long', 'lines', 'refs', 'list'].includes(f.type)
  return <div className={`field ${wide ? 'span' : ''} ${error ? 'bad' : ''}`}>
    {f.type !== 'bool' && <label htmlFor={id}>{f.label}</label>}<Input f={f} value={value} onChange={onChange} id={id} error={error} self={self} />
    {(error || f.hint) && <small id={`${id}-d`} className={error ? 'error' : ''}>{error ?? f.hint}</small>}
  </div>
}

export function examOps(id: string, t: ExamTemplate): Op[] {
  return [...t.stages.map((s, i): Op => ({ op: 'create', type: 'stage', parent: id, data: { title: s.title, order: i + 1, status: 'Upcoming', ...(s.counts ? { counts: s.counts } : {}) } })), ...t.dates.map((d): Op => ({ op: 'create', type: 'keydate', parent: id, data: { title: d } }))]
}
export type FormTarget = { type: RecordType; rec?: Rec; parent?: string; initial?: Record<string, any>; template?: ExamTemplate; then?: (r: Rec) => void }

export function RecordForm({ target, onClose }: { target: FormTarget; onClose: () => void }) {
  const { type, rec, parent } = target, mod = MODULES[type]
  const [data, setData] = useState<Record<string, any>>(() => rec ? { ...rec } : { ...target.initial }), [errors, setErrors] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [fail, setFail] = useState('')
  const [tpl, setTpl] = useState<ExamTemplate | null>(target.template ?? null), dirty = useRef(false), touched = useRef(new Set<string>()), form = useRef<HTMLFormElement>(null)
  const put = (k: string, v: any) => { dirty.current = true; touched.current.add(k); setData(d => ({ ...d, [k]: v })); setErrors(e => { const { [k]: _, ...r } = e; return r }) }
  // After a refused save, go to the first field that needs fixing.
  const [tries, setTries] = useState(0)
  useEffect(() => { if (!tries) return; const el = form.current?.querySelector<HTMLElement>('[aria-invalid]'); el?.closest('details')?.setAttribute('open', ''); el?.focus() }, [tries])
  const quick = mod.fields.filter(f => f.quick), rest = mod.fields.filter(f => !f.quick), groups = [...new Set(rest.map(f => f.group ?? ''))].sort((a, b) => +!a - +!b)
  const useTemplate = (t: ExamTemplate) => { setTpl(t); dirty.current = true; for (const k of ['title', 'body', 'kind', 'website']) touched.current.add(k); setData(d => ({ ...d, title: t.name, body: t.body || d.body, kind: t.kind, website: t.website || d.website })) }

  async function submit(e: FormEvent) {
    e.preventDefault(); setFail('')
    const wrong = unreadable(form.current)
    if (wrong.length) { setErrors(Object.fromEntries(wrong.map(x => [x.name, 'This is not a complete, valid date or time']))); setFail('Check the marked fields.'); setTries(n => n + 1); return }
    setBusy(true)
    const input = Object.fromEntries(mod.fields.filter(f => rec ? touched.current.has(f.key) : data[f.key] != null && data[f.key] !== '').map(f => [f.key, data[f.key]]))
    if (!rec && !('title' in input)) input.title = ''
    try {
      let saved: Rec | undefined
      if (rec) { if (Object.keys(input).length) saved = (await save([{ op: 'update', id: rec.id, data: input }]))[0] }
      else { const id = crypto.randomUUID(); saved = (await save([{ op: 'create', type, id, parent, data: input }, ...(tpl && type === 'exam' ? examOps(id, tpl) : [])])).find(r => r.id === id) }
      onClose(); if (saved) target.then?.(saved)
    } catch (x) {
      const er = x as ApiError; setErrors(er.fields ?? {}); setFail(Object.keys(er.fields ?? {}).length ? 'Check the marked fields.' : er.message); setBusy(false)
      setTries(n => n + 1)
    }
  }
  const cancel = async () => { if (!dirty.current || await askDiscard()) onClose() }
  const row = (f: Field) => <FieldRow key={f.key} f={f} value={data[f.key]} onChange={v => put(f.key, v)} error={errors[f.key]} self={rec?.id} />
  return <Dialog title={rec ? `Edit ${mod.label.toLowerCase()}` : `Add ${mod.label.toLowerCase()}`} onClose={onClose} guard={() => !dirty.current || askDiscard()}>
    <form ref={form} onSubmit={submit} noValidate>
      <div className="dialog-body">
        {type === 'exam' && !rec && <div className="templates">{tpl ? <p className="note">Adds {plural(tpl.stages.length, 'stage')} and {plural(tpl.dates.length, 'date')} to watch for {tpl.name}. <button type="button" className="linky" onClick={() => setTpl(null)}>Do not add these</button></p>
          : <><p>Start from a known exam, or type your own below.</p><div className="chips">{EXAMS.filter(t => !data.title || `${t.name} ${t.aka ?? ''}`.toLowerCase().includes(String(data.title).toLowerCase())).map(t => <button type="button" className="chip" key={t.name} onClick={() => useTemplate(t)}>{t.name}</button>)}</div></>}</div>}
        <div className="fields">{quick.map(row)}</div>
        {groups.map(g => { const fs = rest.filter(f => (f.group ?? '') === g); return <details key={g} open={!!rec && fs.some(f => data[f.key] != null)}><summary>{g || 'More details'}</summary><div className="fields">{fs.map(row)}</div></details> })}
      </div>
      <div className="dialog-foot">{fail && <p className="error" role="alert">{fail}</p>}<button type="button" onClick={() => void cancel()}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>
    </form>
  </Dialog>
}

/** Spreadsheet-style entry for many small records at once. Accepts rows pasted from a spreadsheet. */
export function Grid({ type, parent, rows, keys, onClose, changed }: { type: RecordType; parent: string; rows: Rec[]; keys?: string[]; onClose: () => void; changed?: { current: boolean } }) {
  const mod = MODULES[type], cols = mod.fields.filter(f => keys ? keys.includes(f.key) : f.quick), gid = useId()
  type Line = { id?: string; key: string; data: Record<string, any>; dirty: Set<string> }
  const blank = (): Line => ({ key: crypto.randomUUID(), data: {}, dirty: new Set() })
  const [lines, setLines] = useState<Line[]>(() => [...rows.map(r => ({ id: r.id, key: r.id, data: { ...r }, dirty: new Set<string>() })), blank(), ...(rows.length ? [] : [blank(), blank()])])
  const [gone, setGone] = useState<string[]>([]), [busy, setBusy] = useState(false), [fail, setFail] = useState(''), [note, setNote] = useState(''), box = useRef<HTMLDivElement>(null)
  const own = useRef(false), touched = changed ?? own, cancel = async () => { if (!touched.current || await askDiscard()) onClose() }
  const empty = (l: Line) => !l.id && !cols.some(c => l.data[c.key] != null && l.data[c.key] !== '' && l.data[c.key] !== false)
  const grow = (ls: Line[]) => ls.length && empty(ls[ls.length - 1]) ? ls : [...ls, blank()]
  const put = (i: number, k: string, v: any) => { touched.current = true; setLines(ls => grow(ls.map((l, j) => j === i ? { ...l, data: { ...l.data, [k]: v }, dirty: new Set(l.dirty).add(k) } : l))) }
  const paste = (e: React.ClipboardEvent, i: number, c: number) => {
    const t = e.clipboardData.getData('text'); if (!/\t|\n./.test(t.trimEnd())) return
    e.preventDefault(); touched.current = true
    const odd = t.trimEnd().split(/\r?\n/).flatMap((line, r) => line.split('\t').flatMap((cell, k) => { const f = cols[c + k]; return f && pasteCell(f, cell) === undefined ? [`“${cell.trim()}” in ${f.label}, row ${i + r + 1}`] : [] }))
    setNote(odd.length ? `Not understood, so left as it was: ${odd.slice(0, 5).join('; ')}${odd.length > 5 ? ` and ${odd.length - 5} more` : ''}.` : '')
    setLines(ls => { const out = ls.map(l => ({ ...l })); t.trimEnd().split(/\r?\n/).forEach((line, r) => { while (out.length <= i + r) out.push(blank()); const l = out[i + r]; l.data = { ...l.data }; l.dirty = new Set(l.dirty)
      line.split('\t').forEach((cell, k) => { const f = cols[c + k]; if (!f) return; const v = pasteCell(f, cell); if (v === undefined) return; l.data[f.key] = v; l.dirty.add(f.key) }) }); return grow(out) })
  }
  async function submit() {
    const wrong = unreadable(box.current)[0]
    if (wrong) { setFail(`${wrong.getAttribute('aria-label')} is not a complete, valid date or time.`); wrong.focus(); return }
    const ops: Op[] = gone.map(id => ({ op: 'delete', id }))
    let order = rows.length
    for (const l of lines) {
      const data = Object.fromEntries([...l.dirty].map(k => [k, l.data[k]]))
      if (l.id) { if (l.dirty.size) ops.push({ op: 'update', id: l.id, data }) } else if (!empty(l)) ops.push({ op: 'create', type, parent, data: { title: '', ...data, ...(mod.fields.some(f => f.key === 'order') ? { order: ++order } : {}) } })
    }
    if (!ops.length) return onClose()
    setBusy(true); try { await save(ops); onClose() } catch (e) { setFail((e as Error).message); setBusy(false) }
  }
  return <div className="grid" ref={box}>
    <div className="scroll"><table><thead><tr>{cols.map(c => <th key={c.key} title={c.hint}>{c.label}</th>)}<th><span className="sr">Remove</span></th></tr></thead>
      <tbody>{lines.map((l, i) => <tr key={l.key}>{cols.map((c, j) => <td key={c.key} className={`t-${c.type} k-${c.key}`} onPaste={e => paste(e, i, j)}><Input bare f={c} id={`${gid}-${i}-${c.key}`} value={l.data[c.key]} onChange={v => put(i, c.key, v)} /></td>)}
        <td>{(l.id || !empty(l)) && <button type="button" className="icon" aria-label={`Remove ${l.data.title || 'row'}`} onClick={() => { touched.current = true; if (l.id) setGone(g => [...g, l.id!]); setLines(ls => grow(ls.filter(x => x !== l))) }}><Trash2 size={15} /></button>}</td></tr>)}</tbody></table></div>
    {note && <p className="note bad" role="status">{note}</p>}
    <div className="grid-foot"><small>You can paste rows copied from a spreadsheet.</small>{fail && <p className="error" role="alert">{fail}</p>}<button type="button" onClick={() => void cancel()}>Cancel</button><button type="button" className="primary" disabled={busy} onClick={submit}>{busy ? 'Saving…' : 'Save'}</button></div>
  </div>
}
