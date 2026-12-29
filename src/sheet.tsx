// The small window the phone's widgets open: one form or one question over the home screen, without opening the whole app.
import { useEffect, useRef, useState } from 'react'
import { finish } from '../shared/logic.ts'
import { MODULES, TYPES, type RecordType } from '../shared/schema.ts'
import { ActDialog, begin } from './act.tsx'
import { AddSheet, Find, ForWhich, isHappened, type Happened } from './App.tsx'
import { closeOpen, openAct, openForm, Preview, snap, useOpen } from './files.tsx'
import { RecordForm } from './form.tsx'
import { closeWindow, openApp, windowReady } from './phone/files.ts'
import { load, toast, useApp, useAsk, useIx } from './store.ts'
import { Asking, Dialog, Toasts } from './ui.tsx'

export const SHEET = new URLSearchParams(location.search).get('sheet')
type View = '' | 'add' | 'find' | Happened

export function SheetApp({ at }: { at: string }) {
  const app = useApp(), ix = useIx(), { form, preview, act } = useOpen(), asking = useAsk(), [what, id, key] = at.split('/')
  const [view, setView] = useState<View>(''), [shooting, setShooting] = useState(false), begun = useRef(false), told = useRef(false), typed = useRef(false)
  useEffect(() => { const d = document.documentElement.dataset; d.sheet = ''; if (window.Android) d.window = ''; void load() }, [])
  // Tapping another widget must not throw away a form that is half filled in.
  useEffect(() => { typed.current = false; const on = () => { typed.current = true }; Object.assign(window, { gharbookBusy: () => !!(form || act) && typed.current }); addEventListener('input', on); return () => removeEventListener('input', on) }, [form, act])
  useEffect(() => { const t = app.settings.theme; if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t }, [app.settings.theme])
  // Any link inside belongs to the app itself.
  useEffect(() => { const out = () => { if (location.hash.length > 1) openApp(location.hash.slice(2)) }; addEventListener('hashchange', out); return () => removeEventListener('hashchange', out) }, [])
  const saved = (text: string, r: string) => { told.current = true; toast(text, { action: { label: 'Open', run: () => openApp('r/' + r) } }) }
  useEffect(() => {
    if (!app.ready || begun.current) return
    begun.current = true; requestAnimationFrame(windowReady)
    const rec = id ? ix.byId.get(id) : undefined, f = rec && key ? finish(rec, key) : null
    if (what === 'add' && isHappened(id)) setView(id)
    else if (what === 'add' && TYPES.includes(id as RecordType) && !MODULES[id as RecordType].parents) openForm({ type: id as RecordType, then: r => saved(`${MODULES[r.type].label} saved`, r.id) })
    else if (what === 'do' && rec && f) { told.current = true; f.ask ? openAct({ rec, f }) : begin(rec, f) }
    else if (what === 'snap') { setShooting(true); void snap().then(saved => { told.current = saved; setShooting(false) }) }
    else if (what === 'find' || what === 'add') setView(what)
    else { toast('That is no longer in Gharbook', { bad: true }); told.current = true }
  }, [app.ready])
  const idle = begun.current && !view && !form && !preview && !act && !asking && !shooting
  // Nothing left to show: wait for the closing movement, and for any message to be read.
  useEffect(() => { if (!idle) return; const t = setTimeout(closeWindow, told.current ? 1900 : 280), tap = () => setTimeout(closeWindow, 60); if (told.current) addEventListener('click', tap); return () => { clearTimeout(t); removeEventListener('click', tap) } }, [idle])
  if (app.failed) return <div className="app"><Dialog title="Your records could not be opened" onClose={closeWindow}><div className="dialog-body"><p>{app.failed}</p></div></Dialog></div>
  const done = () => setView('')
  return <div className="app" data-area="app">
    {view === 'add' && <AddSheet onClose={done} saved={saved} />}{view === 'find' && <Find onClose={done} />}{isHappened(view) && <ForWhich what={view} onClose={done} saved={saved} />}
    {form && <RecordForm key={form.rec?.id ?? form.type} target={form} onClose={closeOpen} />}{act && <ActDialog key={act.rec.id + act.f.key} act={act} onClose={closeOpen} />}{preview && <Preview d={preview} />}
    <Toasts /><Asking />
  </div>
}
