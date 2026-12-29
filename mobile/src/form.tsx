import { useEffect, useRef, useState, type ComponentRef } from 'react'
import { type ScrollView, View } from 'react-native'
import { DOC_GROUPS, MODULES, type Field, type Rec, type RecordType } from '../../shared/schema.ts'
import { randomId } from './id'
import { askDiscard, live, save, type Failure } from './data.ts'
import { DateInput, optionsOf, RefPicker, Select } from './pick.tsx'
import { Foot, Sheet } from './sheet.tsx'
import { Box, Btn, More, T, Tick } from './ui.tsx'
import { face } from './theme.ts'

export function Input({ f, value, onChange, error, self }: { f: Field; value: any; onChange: (v: any) => void; error?: string; self?: string }) {
  const bad = !!error, common = { bad, accessibilityLabel: error ? `${f.label}. ${error}` : f.label }
  switch (f.type) {
    case 'ref': return <RefPicker f={f} value={value ? [value] : []} onChange={v => onChange(v[0] ?? null)} self={self} bad={bad} />
    case 'refs': return <RefPicker f={f} value={value ?? []} onChange={onChange} self={self} bad={bad} />
    case 'select': return <Select label={f.label} value={value ?? ''} options={optionsOf(f)} dots={f.key === 'status'} empty={f.required ? undefined : 'Not set'} bad={bad} onChange={v => onChange(v || null)} />
    case 'bool': return <Tick on={!!value} title={f.label} about={error ?? f.hint} onChange={onChange} />
    case 'long': return <Box {...common} multiline value={value ?? ''} onChangeText={onChange} />
    case 'lines': return <Box {...common} multiline value={Array.isArray(value) ? value.join('\n') : value ?? ''} onChangeText={v => onChange(v.split('\n'))} />
    case 'list':
      if (f.options) { const on: string[] = value ?? []; return <View>{Object.entries(DOC_GROUPS).map(([g, o]) => <View key={g}><T k="small">{g}</T>{o.map(x => <Tick key={x} title={x} on={on.includes(x)} onChange={v => onChange(v ? [...on, x] : on.filter(y => y !== x))} />)}</View>)}</View> }
      return <Box {...common} value={Array.isArray(value) ? value.join(',') : value ?? ''} onChangeText={v => onChange(v.split(','))} />
    case 'number': case 'money': return <Box {...common} inputMode="decimal" value={value == null ? '' : String(value)} onChangeText={onChange} />
    case 'date': case 'month': case 'time': case 'datetime': return <DateInput kind={f.type} label={f.label} value={value ?? ''} onChange={onChange} bad={bad} />
    case 'url': return <Box {...common} inputMode="url" autoCapitalize="none" autoCorrect={false} value={value ?? ''} onChangeText={onChange} />
    default: return <Box {...common} mono={f.id} inputMode={f.tel ? 'tel' : 'text'} autoCapitalize={f.id ? 'characters' : 'sentences'} autoCorrect={!f.id && !f.tel} value={value ?? ''} onChangeText={onChange} />
  }
}
export function FieldRow({ f, value, onChange, error, self, onPlace }: { f: Field; value: any; onChange: (v: any) => void; error?: string; self?: string; onPlace?: (y: number) => void }) {
  return <View style={{ gap: 5 }} onLayout={e => onPlace?.(e.nativeEvent.layout.y)}>{f.type !== 'bool' && <T style={{ fontFamily: face[600], fontSize: 14, lineHeight: 19 }}>{f.label}</T>}<Input f={f} value={value} onChange={onChange} error={error} self={self} />{f.type !== 'bool' && (error || f.hint) && <T k={error ? 'error' : 'small'}>{error ?? f.hint}</T>}</View>
}

// One form, one question and one preview can be open at a time, from anywhere in the app -------------
export type FormTarget = { type: RecordType; rec?: Rec; parent?: string; initial?: Record<string, any>; then?: (r: Rec) => void }
const form = live<FormTarget | null>(null)
export const openForm = (t: FormTarget) => form.set(t)
export const FormHost = () => { const t = form.use(); return t && <RecordForm key={t.rec?.id ?? t.type} target={t} onClose={() => form.set(null)} /> }

function RecordForm({ target, onClose }: { target: FormTarget; onClose: () => void }) {
  const { type, rec, parent } = target, mod = MODULES[type], scroll = useRef<ComponentRef<typeof ScrollView>>(null), dirty = useRef(false), touched = useRef(new Set<string>())
  const [data, setData] = useState<Record<string, any>>(() => rec ? { ...rec } : { ...(mod.private ? { only_me: true } : {}), ...target.initial }), [errors, setErrors] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [fail, setFail] = useState(''), [tries, setTries] = useState(0)
  const put = (k: string, v: any) => { dirty.current = true; touched.current.add(k); setData(d => ({ ...d, [k]: v })); setErrors(({ [k]: _, ...r }) => r) }
  const quick = mod.fields.filter(f => f.quick), rest = mod.fields.filter(f => !f.quick && !f.hidden), groups = [...new Set(rest.map(f => f.group ?? ''))].sort((a, b) => +!a - +!b), places = useRef<Record<string, number>>({})
  // After a refused save, go to the first field that needs fixing.
  useEffect(() => { if (!tries) return; const y = quick.filter(f => errors[f.key]).map(f => places.current[f.key]).filter(n => n != null).sort((a, b) => a - b)[0]; if (y != null) scroll.current?.scrollTo({ y: Math.max(0, y - 10), animated: true }) }, [tries])
  async function submit() {
    setFail(''); setBusy(true)
    const input = Object.fromEntries(mod.fields.filter(f => rec ? touched.current.has(f.key) : !f.hidden && data[f.key] != null && data[f.key] !== '').map(f => [f.key, data[f.key]]))
    if (!rec && !('title' in input)) input.title = ''
    try {
      let saved: Rec | undefined
      if (rec) { if (Object.keys(input).length) saved = (await save([{ op: 'update', id: rec.id, data: input }])).find(r => r.id === rec.id) }
      else { const id = randomId(); saved = (await save([{ op: 'create', type, id, parent, data: input }])).find(r => r.id === id) }
      onClose(); if (saved) target.then?.(saved)
    } catch (x) { const er = x as Failure, wrong = er.fields ?? {}; setErrors(wrong); setFail(Object.keys(wrong).length ? 'Check the marked fields.' : er.message); setBusy(false); setTries(n => n + 1) }
  }
  const guard = () => !dirty.current || askDiscard(), row = (f: Field, top?: boolean) => <FieldRow key={f.key} f={f} value={data[f.key]} onChange={v => put(f.key, v)} error={errors[f.key]} self={rec?.id} onPlace={top ? y => { places.current[f.key] = y } : undefined} />
  return <Sheet title={rec ? `Edit ${mod.label.toLowerCase()}` : `Add ${mod.label.toLowerCase()}`} onClose={onClose} guard={guard} scroll={scroll} foot={<Foot fail={fail}><Btn title="Cancel" style={{ flex: 1 }} onPress={async () => { if (await guard()) onClose() }} /><Btn title={busy ? 'Saving…' : 'Save'} kind="primary" disabled={busy} style={{ flex: 1 }} onPress={() => void submit()} /></Foot>}>
    <View style={{ gap: 16 }}>{quick.map(f => row(f, true))}</View>
    {groups.map(g => { const fs = rest.filter(f => (f.group ?? '') === g); return <More key={g} title={g || 'More details'} start={(!!rec && fs.some(f => data[f.key] != null)) || fs.some(f => errors[f.key])}><View style={{ gap: 16, paddingBottom: 8 }}>{fs.map(f => row(f))}</View></More> })}</Sheet>
}
