// Everything that touches the phone's storage. The same Store class as the computer version does the work.
import { Paths, Directory, File } from 'expo-file-system'
import { install } from 'react-native-quick-crypto'
import { Store } from '../../server/store.ts'
import { iso } from '../../shared/logic.ts'
import type { Pick } from '../../shared/merge.ts'
import type { Op, Rec } from '../../shared/schema.ts'
import { join, pathOf, readFileSync, uriOf } from './node.ts'

// Gives the shared code the same Web Crypto it has on a computer.
install()
export const HOME = pathOf(Paths.document.uri)
let store: Store | null = null
/** Opened on first use, so a failure can be shown instead of stopping the app. The Android app before this one kept its records in the same place. */
const open = () => store ??= new Store(join(HOME, 'data'))
/** Lets the screen show that something is happening before the phone is kept busy. */
const breathe = () => new Promise<void>(r => setTimeout(r, 40))

export const daily = () => { try { open().dailyBackup(iso(new Date())); open().sweep() } catch (e) { console.warn('Daily backup failed', e) } }
export const state = async () => open().state()
export const batch = async (ops: Op[]) => open().batch(ops)
export const setSettings = async (s: Record<string, unknown>) => { open().setSettings(s); return { settings: open().state().settings } }
export const history = async (id: string) => open().history(id)
export type Upload = { uri: string; name: string }
export const upload = async (f: Upload, o: { document?: string; kind?: string; links?: string[]; title?: string }) => { await breathe(); return open().addFile(await new File(f.uri).bytes(), f.name, o) }
export const restore = async (name: string) => { await breathe(); return open().restoreBackup(name) }
export const importZip = async (f: Upload, pass?: string) => open().importZip(await new File(f.uri).bytes(), pass)
export const openShare = async (f: Upload, pass?: string) => open().openShare(await new File(f.uri).bytes(), pass)
export const joinShare = async (token: string, choices: Record<string, Pick>) => { await breathe(); return open().joinShare(token, choices) }

/** Files made to be handed on. They are cleared the next time the app opens. */
const OUT = () => new Directory(Paths.cache, 'out')
export const clearOut = () => { try { const d = OUT(); if (d.exists) d.delete() } catch { /* tried again next time */ } }
export function temp(name: string, bytes: Uint8Array | string): string { const d = OUT(); d.create({ intermediates: true, idempotent: true }); const f = new File(d, name); f.create({ overwrite: true }); f.writeSync(bytes); return f.uri }
export async function backup(pass?: string) {
  await breathe(); const today = iso(new Date()), b = await open().exportWhole(pass)
  const uri = temp(pass ? `sandook-backup-${today}.sandook` : `sandook-${today}.zip`, b); open().setSettings({ last_export: today }); return uri
}
export const share = async (pick: string[] | null, pass: string, from: string) => { await breathe(); return temp(`sandook-${iso(new Date())}.sandook`, (await open().share(pick, pass, from)).bytes) }

/** Where a document's file is, for showing it. */
export const fileUri = (r: Rec): string | null => r.file ? uriOf(join(HOME, 'data', 'files', r.file.path)) : null
export const textOf = async (r: Rec) => new TextDecoder().decode(readFileSync(join(HOME, 'data', 'files', r.file.path)))
/** A copy under the file's own name, because the stored one has a longer name. */
export const copyOut = (r: Rec) => { const f = open().file(r.id); if (!f) throw new Error('That file is missing'); return temp(f.name, readFileSync(f.full)) }

/** Small choices that belong to this phone and never to a backup. */
export function getLocal<T>(name: string): T | null { try { const f = new File(Paths.document, `${name}.local.json`); return f.exists ? JSON.parse(f.textSync()) as T : null } catch { return null } }
export function setLocal(name: string, v: unknown) { const f = new File(Paths.document, `${name}.local.json`); f.create({ overwrite: true }); f.writeSync(JSON.stringify(v)) }
/** The app lock of the Android app before this one, so an update never leaves the records unlocked. */
export function oldLock(): boolean { try { const f = new File(uriOf(join(HOME, '..', 'shared_prefs', 'lock.xml').replace(/\/[^/]+\/\.\.\//, '/'))); return f.exists && /name="on" value="true"/.test(f.textSync()) } catch { return false } }
