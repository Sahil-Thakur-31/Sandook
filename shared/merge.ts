// Joining two copies of the same records.
//
// Each field carries the stamps of every change it has been through ("clock"). A stamp is a time plus a random mark, and is never reused.
// If the other copy knows my latest stamp, it changed the field after seeing my version, so theirs is newer, whatever the clocks on the
// two phones say. If neither knows the other's latest stamp, both changed it, and the person is asked. Time only picks the suggestion.
import { clean, MODULES, TYPES, type Rec, type RecordType } from './schema.ts'

export type Clock = Record<string, string[]>
/** A record in a share file. `data` is null for one in the trash: only the fact that it was deleted is passed on. */
export type Shared = { id: string; type: RecordType; parent: string | null; data: Record<string, any> | null; created: string; updated: string; deleted: string | null; clock: Clock }
/** What is left of a record removed for good: no content, only that it is gone and which changes were known by then. */
export type Gone = { id: string; at: string; seen: string[] }
export type Share = { app: 'gharbook-share'; version: 1; made: string; from: string; records: Shared[]; gone: Gone[]; /** Ids of records the sender has but chose not to include. */ others: string[] }
export type Pick = 'mine' | 'theirs'
export type Conflict = { key: string; id: string; type: RecordType; title: string; label: string; field: string | null; mine: unknown; theirs: unknown; mineAt: string; theirsAt: string; pick: Pick }
export type Plan = {
  creates: Shared[]
  updates: { id: string; data: Record<string, any>; clock: Clock; deleted: string | null; changes: { field: string; from: unknown; to: unknown; at: string }[] }[]
  /** Records brought back although they had been removed for good here. */
  back: string[]
  gone: Gone[]
  conflicts: Conflict[]
  added: { type: RecordType; title: string }[]
  changed: { type: RecordType; title: string; fields: string[] }[]
  trashed: { type: RecordType; title: string }[]
  /** Records that could not be used: damaged, or belonging to something that is not here. */
  skipped: number
}

export const TRASH = '~trash'
const LIMIT = 60
export const stampAt = (s: string | undefined) => s?.split('~')[0] ?? ''
export const add = (list: string[] | undefined, stamp: string) => [...(list ?? []), stamp].slice(-LIMIT)
const last = (c: Clock, k: string) => c[k]?.at(-1)
const union = (a: string[] = [], b: string[] = [], end?: string) => { const e = end ?? [...a.slice(-1), ...b.slice(-1)].sort().at(-1)!; return [...new Set([...a, ...b])].filter(s => s !== e).concat(e).slice(-LIMIT) }
type Side = 'same' | 'mine' | 'theirs' | 'both'
function newer(mine: string[] | undefined, theirs: string[] | undefined): Side {
  const m = mine?.at(-1), t = theirs?.at(-1)
  if (m === t || !t) return m === t ? 'same' : 'mine'
  if (!m || theirs!.includes(m)) return 'theirs'
  return mine!.includes(t) ? 'mine' : 'both'
}
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const sameFile = (a: any, b: any) => (a?.sha ?? null) === (b?.sha ?? null)
/** Fields that stay on the device they were set on. */
const LOCAL = ['only_me']
export const strip = (data: Record<string, any>) => Object.fromEntries(Object.entries(data).filter(([k]) => !LOCAL.includes(k)))

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, TIME = /^\d{4}-\d\d-\d\dT[\d:.]+Z$/, STAMP = /^\d{4}-\d\d-\d\dT[\d:.]+Z~\w{1,24}$/
const obj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)
const stamps = (v: unknown) => Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && STAMP.test(s)).slice(-LIMIT) : []
/** Reads a share file as strangers' data: anything that does not fit the record types is left out and counted. */
export function readShare(v: unknown): { share: Share; odd: number } | null {
  if (!obj(v) || v.app !== 'gharbook-share' || v.version !== 1 || !Array.isArray(v.records)) return null
  const records: Shared[] = []; let odd = 0
  for (const r of v.records) {
    if (!obj(r) || !UUID.test(r.id) || !TYPES.includes(r.type) || !(r.parent === null || UUID.test(r.parent)) || !TIME.test(r.created) || !TIME.test(r.updated) || !(r.deleted === null || TIME.test(r.deleted)) || !!r.parent !== !!MODULES[r.type as RecordType].parents || !(r.data === null || obj(r.data))) { odd++; continue }
    const clock: Clock = {}; for (const [k, s] of Object.entries(obj(r.clock) ? r.clock : {})) { const ok = stamps(s); if (ok.length && k !== '__proto__') clock[k] = ok }
    let data: Record<string, any> | null = null
    if (r.data) {
      const { file, ...rest } = strip(r.data), known = Object.fromEntries(Object.entries(rest).filter(([k]) => MODULES[r.type as RecordType].fields.some(f => f.key === k))), c = clean(r.type, known)
      if (c.errors.title) { odd++; continue }
      data = Object.fromEntries(Object.entries(c.data).filter(([, x]) => x !== null)); odd += Object.keys(c.errors).length
      if (r.type === 'document' && obj(file) && typeof file.name === 'string' && /^[0-9a-f]{64}$/.test(file.sha)) data.file = { name: file.name.slice(0, 200), sha: file.sha }
      // A field without a stamp still has to have come from somewhere.
      for (const k of Object.keys(data)) clock[k] ??= [`${r.created}~x`]
    }
    records.push({ id: r.id, type: r.type, parent: r.parent, data, created: r.created, updated: r.updated, deleted: r.deleted, clock })
  }
  const gone = (Array.isArray(v.gone) ? v.gone : []).filter((g): g is Gone => obj(g) && UUID.test(g.id) && TIME.test(g.at)).map(g => ({ id: g.id, at: g.at, seen: Array.isArray(g.seen) ? g.seen.filter((s: unknown) => typeof s === 'string') : [] }))
  return { share: { app: 'gharbook-share', version: 1, made: String(v.made ?? ''), from: String(v.from ?? '').slice(0, 60), records, gone, others: Array.isArray(v.others) ? v.others.filter((x): x is string => typeof x === 'string') : [] }, odd }
}

export type Mine = { records: Map<string, Rec & { clock: Clock }>; gone: Map<string, Gone> }
/** Works out everything a share file would change. Nothing is written here, so the same call gives the preview and the final result. */
export function merge(mine: Mine, share: Share, choices: Record<string, Pick>, now: string, stamp: () => string): Plan {
  const plan: Plan = { creates: [], updates: [], back: [], gone: [], conflicts: [], added: [], changed: [], trashed: [], skipped: 0 }
  const theirs = new Map(share.records.map(r => [r.id, r])), theirGone = new Map(share.gone.map(g => [g.id, g])), others = new Set(share.others)
  const kidsMine = new Map<string, string[]>(), kidsTheirs = new Map<string, string[]>()
  const push = (m: Map<string, string[]>, k: string, id: string) => { const a = m.get(k); a ? a.push(id) : m.set(k, [id]) }
  for (const r of mine.records.values()) if (r.parent) push(kidsMine, r.parent, r.id)
  for (const r of theirs.values()) if (r.parent) push(kidsTheirs, r.parent, r.id)
  const fieldsOf = (c: Clock) => Object.keys(c).filter(k => k !== TRASH && !LOCAL.includes(k))
  const ask = (c: Omit<Conflict, 'pick' | 'key'>): Pick => {
    const key = `${c.id}|${c.field ?? ''}`, pick = choices[key] ?? (c.theirsAt > c.mineAt ? 'theirs' : 'mine')
    plan.conflicts.push({ key, ...c, pick }); return pick
  }
  /** The newest change on this side that the other side has not seen, looking inside the record too. Empty when there is none. */
  const unseenMine = (id: string): string => { const r = mine.records.get(id)!, t = theirs.get(id), own = fieldsOf(r.clock).map(k => last(r.clock, k)!).filter((s, i) => !t?.clock[fieldsOf(r.clock)[i]]?.includes(s)); return [...own.map(stampAt), ...(kidsMine.get(id) ?? []).filter(k => !mine.records.get(k)!.deleted).map(unseenMine)].sort().at(-1) ?? '' }
  const unseenTheirs = (id: string): string => { const t = theirs.get(id)!, r = mine.records.get(id), own = fieldsOf(t.clock).filter(k => !r?.clock[k]?.includes(last(t.clock, k)!)).map(k => stampAt(last(t.clock, k))); return [...own, ...(kidsTheirs.get(id) ?? []).filter(k => !theirs.get(k)!.deleted && !mine.gone.has(k)).map(unseenTheirs)].sort().at(-1) ?? '' }

  // Which new records will be there afterwards decides which links can be kept, so that is settled first, parents before children.
  const depth = (r: Shared, n = 0): number => r.parent && theirs.has(r.parent) && n < 9 ? depth(theirs.get(r.parent)!, n + 1) : n
  const order = [...theirs.values()].sort((a, b) => depth(a) - depth(b)), arriving = new Set<string>()
  const here = (id: string) => arriving.has(id) || mine.records.has(id)
  for (const t of order) {
    if (mine.records.has(t.id) || t.deleted || !t.data) continue
    const up = t.parent && (mine.records.get(t.parent)?.type ?? (arriving.has(t.parent) ? theirs.get(t.parent)!.type : undefined))
    if (t.parent && !(up && MODULES[t.type].parents!.includes(up))) { if (!mine.gone.has(t.parent)) plan.skipped++; continue }
    const g = mine.gone.get(t.id)
    if (g) {
      const fresh = fieldsOf(t.clock).map(k => last(t.clock, k)!).filter(s => !g.seen.includes(s)).map(stampAt).sort().at(-1); if (!fresh) continue
      if (ask({ id: t.id, type: t.type, title: t.data.title, label: 'Deleted here, changed there', field: null, mine: 'Leave it deleted', theirs: 'Bring it back', mineAt: g.at, theirsAt: fresh }) === 'mine') { plan.gone.push({ id: t.id, at: g.at, seen: [...new Set([...g.seen, ...fieldsOf(t.clock).flatMap(k => t.clock[k])])] }); continue }
      plan.back.push(t.id)
    }
    arriving.add(t.id)
  }
  const target = (f: { to?: RecordType } | undefined, id: string, self: string) => id !== self && here(id) && (!f?.to || (mine.records.get(id)?.type ?? theirs.get(id)!.type) === f.to)
  const links = (type: RecordType, k: string) => { const f = MODULES[type].fields.find(f => f.key === k); return f?.type === 'ref' || f?.type === 'refs' ? f : null }

  for (const t of order) if (arriving.has(t.id)) {
    const data = { ...t.data! }
    for (const k of Object.keys(data)) { const f = links(t.type, k); if (f?.type === 'ref' && !target(f, data[k], t.id)) delete data[k]; if (f?.type === 'refs') { data[k] = data[k].filter((id: string) => target(f, id, t.id)); if (!data[k].length) delete data[k] } }
    plan.creates.push({ ...t, data }); plan.added.push({ type: t.type, title: data.title })
  }

  const deletedNow = new Map<string, string | null>(), kept = new Map<string, string>() // record id -> the deletion that was turned down
  for (const t of order) {
    const m = mine.records.get(t.id); if (!m || m.type !== t.type) continue
    const { clock: old, ...rec } = m, clock: Clock = { ...old }, data: Record<string, any> = {}, changes: Plan['updates'][0]['changes'] = []
    const set = (k: string, v: unknown, at: string) => { if (k === 'file' ? !sameFile(rec[k], v) : !same(rec[k], v)) { data[k] = v ?? null; changes.push({ field: k, from: k === 'file' ? rec.file?.name : rec[k], to: k === 'file' ? (v as any)?.name : v, at }) } }
    if (t.data) for (const k of fieldsOf(t.clock)) {
      const side = newer(old[k], t.clock[k]), f = links(t.type, k), is = k === 'file' ? sameFile : same
      let v = t.data[k]
      if (f?.type === 'refs') {
        const ours: string[] = rec[k] ?? [], there = (v ?? []) as string[], usable = there.filter(id => target(f, id, t.id))
        // Links the other side could not have known about are never dropped by its version.
        const hidden = ours.filter(id => !there.includes(id) && !theirs.has(id) && !theirGone.has(id) && !others.has(id))
        if (side === 'theirs') { const next = [...new Set([...usable, ...hidden])]; clock[k] = union(old[k], t.clock[k], last(t.clock, k)); set(k, next.length ? next : null, stampAt(last(t.clock, k))) }
        else if (side === 'same') { const more = usable.filter(id => !ours.includes(id)); if (more.length) set(k, [...ours, ...more], stampAt(last(t.clock, k))) }
        else if (side === 'both') { const next = [...new Set([...ours, ...usable])].sort(); clock[k] = same([...ours].sort(), [...there].sort()) ? union(old[k], t.clock[k]) : union(old[k], t.clock[k], stamp()); if (next.length !== ours.length) set(k, next, stampAt(last(t.clock, k))) }
        continue
      }
      if (f?.type === 'ref' && v && !target(f, v, t.id)) { if (side !== 'theirs') continue; v = null }
      if (side === 'same') { if (f?.type === 'ref' && v && !rec[k]) set(k, v, stampAt(last(t.clock, k))); continue }
      if (side === 'mine') continue
      if (side === 'theirs') { clock[k] = union(old[k], t.clock[k], last(t.clock, k)); set(k, v, stampAt(last(t.clock, k))); continue }
      if (is(rec[k], v)) { clock[k] = union(old[k], t.clock[k]); continue }
      const label = k === 'file' ? 'File' : MODULES[t.type].fields.find(x => x.key === k)?.label ?? k
      const pick = ask({ id: t.id, type: t.type, title: rec.title, label, field: k, mine: k === 'file' ? rec.file?.name ?? null : rec[k] ?? null, theirs: k === 'file' ? v?.name ?? null : v ?? null, mineAt: stampAt(last(old, k)), theirsAt: stampAt(last(t.clock, k)) })
      clock[k] = union(old[k], t.clock[k], stamp()); if (pick === 'theirs') set(k, v, stampAt(last(t.clock, k)))
    }
    // The trash. A deletion the other side made without seeing newer work here is asked about, and the same the other way round.
    let deleted = m.deleted
    const side = newer(old[TRASH], t.clock[TRASH]), settle = (to: string | null, fresh: boolean) => { deleted = to; clock[TRASH] = union(old[TRASH], t.clock[TRASH], fresh ? stamp() : undefined) }
    const withParent = t.parent && kept.get(t.parent)
    if (!!m.deleted === !!t.deleted) { if (side !== 'mine' && side !== 'same') settle(m.deleted, false) }
    else if (withParent && (t.deleted === withParent || m.deleted === withParent)) settle(null, true)
    else if (t.deleted) {
      if (side === 'theirs' || side === 'both') {
        const fresh = unseenMine(t.id) || (side === 'both' ? stampAt(last(old, TRASH)) : '')
        if (!fresh) settle(t.deleted, false)
        else if (ask({ id: t.id, type: t.type, title: rec.title, label: 'Changed here, deleted there', field: null, mine: 'Keep it', theirs: 'Move it to the trash', mineAt: fresh, theirsAt: stampAt(last(t.clock, TRASH)) }) === 'theirs') settle(t.deleted, true)
        else { settle(null, true); kept.set(t.id, t.deleted) }
      }
    } else if (side === 'theirs') settle(null, false)
    else {
      const fresh = unseenTheirs(t.id)
      if (fresh && ask({ id: t.id, type: t.type, title: rec.title, label: 'Deleted here, changed there', field: null, mine: 'Leave it in the trash', theirs: 'Bring it back', mineAt: stampAt(last(old, TRASH)), theirsAt: fresh }) === 'theirs') { settle(null, true); kept.set(t.id, m.deleted!) }
      else if (fresh) settle(m.deleted, true)
    }
    deletedNow.set(t.id, deleted)
    if (changes.length || deleted !== m.deleted || !same(clock, old)) plan.updates.push({ id: t.id, data, clock, deleted, changes })
    const names = changes.map(c => c.field === 'file' ? 'File' : MODULES[t.type].fields.find(f => f.key === c.field)?.label ?? c.field)
    if (deleted && !m.deleted) plan.trashed.push({ type: m.type, title: rec.title }); else if (changes.length || (!deleted && m.deleted)) plan.changed.push({ type: m.type, title: data.title ?? rec.title, fields: !deleted && m.deleted ? ['Brought back', ...names] : names })
  }

  const trash = (m: Rec & { clock: Clock }, at: string) => {
    const u = plan.updates.find(u => u.id === m.id)
    if (u) { u.deleted = at; u.clock = { ...u.clock, [TRASH]: add(u.clock[TRASH], stamp()) } } else plan.updates.push({ id: m.id, data: {}, clock: { ...m.clock, [TRASH]: add(m.clock[TRASH], stamp()) }, deleted: at, changes: [] })
    deletedNow.set(m.id, at); plan.trashed.push({ type: m.type, title: m.title })
  }
  // Removed for good over there: here it goes to the trash, so it can still be brought back.
  for (const g of share.gone) {
    const m = mine.records.get(g.id)
    if (!m) { if (!mine.gone.has(g.id) && !arriving.has(g.id)) plan.gone.push(g); continue }
    if (m.deleted || theirs.has(g.id)) continue
    const fresh = fieldsOf(m.clock).concat(TRASH).map(k => last(m.clock, k)).filter((s): s is string => !!s && !g.seen.includes(s)).map(stampAt).sort().at(-1)
    if (fresh && ask({ id: g.id, type: m.type, title: m.title, label: 'Changed here, deleted there', field: null, mine: 'Keep it', theirs: 'Move it to the trash', mineAt: fresh, theirsAt: g.at }) === 'mine') continue
    trash(m, now)
  }
  // Nothing may stay behind inside something that went to the trash.
  const state = (id: string) => deletedNow.has(id) ? deletedNow.get(id)! : mine.records.get(id)?.deleted ?? null
  for (let again = true; again;) {
    again = false
    for (const m of mine.records.values()) if (m.parent && !state(m.id) && state(m.parent)) { trash(m, state(m.parent)!); again = true }
  }
  for (const c of [...plan.creates]) { const at = c.parent && (state(c.parent) || plan.creates.find(x => x.id === c.parent)?.deleted); if (at) { c.deleted = at; c.clock = { ...c.clock, [TRASH]: add(c.clock[TRASH], stamp()) } } }
  return plan
}
