// Papers: taking a photo, choosing files, showing them, and handing them to other apps.
import * as DocumentPicker from 'expo-document-picker'
import { Directory, File } from 'expo-file-system'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import * as IntentLauncher from 'expo-intent-launcher'
import * as Sharing from 'expo-sharing'
import { Camera, Download, ExternalLink, Eye, FileUp, Images, Paperclip, Plus, RefreshCw, Send } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Image, Linking, Platform, useWindowDimensions, View } from 'react-native'
import { docsOf, iso } from '../../shared/logic.ts'
import { MODULES, type Rec } from '../../shared/schema.ts'
import { copyOut, fileUri, temp, textOf, type Upload } from './backend'
import { ask, attempt, go, live, open, toast, upload, useIx } from './data.ts'
import { Pdf } from './pdf'
import { Sheet } from './sheet.tsx'
import { useTheme } from './theme.ts'
import { Btn, Card, Chips, dots, fmtDate, fmtSize, Mini, plural, Press, Row, T } from './ui.tsx'

const shown = live<Rec | null>(null)
export const preview = (r: Rec) => r.file ? shown.set(r) : open(r)
export const PreviewHost = () => { const ix = useIx(), d = shown.use(), now = d && (ix.byId.get(d.id) ?? d), shut = () => shown.set(null); return now && <Sheet title={now.title} onClose={shut} foot={<Btn title="Open details" onPress={() => { shut(); open(now) }} />}><FileView d={now} /></Sheet> }

type To = { kind?: string; links?: string[]; document?: string }
export async function addFiles(files: Upload[], o: To = {}) {
  let added = 0, dup = 0, last = ''
  for (const f of files) { const r = await attempt(upload(f, o)); if (r) { last = r.id; if (r.duplicate) dup++; else added++ } }
  if (added || dup) toast([added && `${plural(added, 'file')} saved`, dup && `${plural(dup, 'file')} already here${o.links?.length ? ', now linked' : ''}`].filter(Boolean).join('. '), !o.kind && !o.document && added ? { action: { label: 'Sort now', run: () => go(added === 1 ? 'r/' + last : 'list/document') } } : {})
}
/** Photos from the camera are far larger than a bill needs. They are kept sharp enough to read and print. */
async function lighter(a: ImagePicker.ImagePickerAsset): Promise<string> {
  const big = Math.max(a.width, a.height); if (big <= 2400 && (a.fileSize ?? 0) < 1.2e6) return a.uri
  try { const c = ImageManipulator.manipulate(a.uri); if (big > 2400) c.resize(a.width >= a.height ? { width: 2400 } : { height: 2400 }); return (await (await c.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: .86 })).uri } catch { return a.uri }
}
const named = (i: number, n: number) => `Photo ${fmtDate(iso(new Date())).replace(/\u00a0/g, ' ')}${n > 1 ? ` (${i + 1})` : ''}.jpg`
/** Photographs a paper and saves it, sorted later or attached straight away. */
export async function snap(o: To = {}) {
  const p = await ImagePicker.requestCameraPermissionsAsync()
  if (!p.granted) { if (!p.canAskAgain && await ask({ title: 'Sandook cannot use the camera', text: 'Allow the camera for Sandook in the phone’s settings.', yes: 'Open settings' })) void Linking.openSettings(); return }
  const r = await attempt(ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, exif: false })); if (r && !r.canceled) await addFiles([{ uri: await lighter(r.assets[0]), name: named(0, 1) }], o)
}
export async function fromPhotos(o: To = {}) { const r = await attempt(ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: !o.document, exif: false })); if (r && !r.canceled) await addFiles(await Promise.all(r.assets.map(async (a, i) => ({ uri: await lighter(a), name: a.fileName && !/^[\d-]{20,}/.test(a.fileName) ? a.fileName.replace(/\.(heic|heif)$/i, '.jpg') : named(i, r.assets.length) }))), o) }
export async function pickFiles(o: To = {}) { const r = await attempt(DocumentPicker.getDocumentAsync({ multiple: !o.document, copyToCacheDirectory: true })); if (r && !r.canceled) await addFiles(r.assets.map(a => ({ uri: a.uri, name: a.name })), o) }
export async function pickOne(): Promise<Upload | null> { const r = await attempt(DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true })); return r && !r.canceled ? { uri: r.assets[0].uri, name: r.assets[0].name } : null }

// Where a paper comes from is asked once, from anywhere in the app.
const source = live<{ o: To; title: string } | null>(null)
export const addPaper = (o: To = {}, title = 'Add a paper') => source.set({ o, title })
export function SourceHost() { const s = source.use(), pick = (f: (o: To) => Promise<void>) => { source.set(null); setTimeout(() => void f(s!.o), 60) }; return s && <Sheet title={s.title} onClose={() => source.set(null)}><Btn title="Take a photo" icon={Camera} kind="primary" onPress={() => pick(snap)} /><Btn title="Choose from photos" icon={Images} onPress={() => pick(fromPhotos)} /><Btn title="Choose a file" icon={FileUp} onPress={() => pick(pickFiles)} /></Sheet> }

// Handing files on ---------------------------------------------------------------------------------
/** Opens the phone's list of apps to send a file with. On an iPhone it also offers "Save to Files". */
export const sendFile = async (uri: string, mimeType = 'application/octet-stream') => { if (Platform.OS === 'web') { window.open(uri); return } await Sharing.shareAsync(uri, { mimeType, UTI: mimeType === 'application/octet-stream' ? 'public.data' : undefined }) }
/** Saves into a folder the user chooses. */
export async function keepFile(uri: string, mimeType = 'application/octet-stream') {
  if (Platform.OS !== 'android') return sendFile(uri, mimeType)
  let folder: Directory; try { folder = await Directory.pickDirectoryAsync() } catch { return }
  const from = new File(uri); folder.createFile(from.name, mimeType).writeSync(await from.bytes()); toast(`Saved ${from.name}`)
}
const VIEW = 'android.intent.action.VIEW'
export async function openWith(uri: string, mime: string) {
  if (Platform.OS === 'ios') { const f = new File(uri); if (await f.canPreview()) return f.preview() } else if (Platform.OS === 'android') { try { await IntentLauncher.startActivityAsync(VIEW, { data: new File(uri).contentUri, type: mime.split(';')[0], flags: 1 }); return } catch { throw new Error('No app on this phone opens this type of file') } }
  return sendFile(uri, mime)
}
/** Shows dates in the phone's calendar app, which asks before adding them. */
export const openCalendar = (ics: string) => openWith(temp('sandook.ics', ics), 'text/calendar')

// Showing papers -----------------------------------------------------------------------------------
/** Papers a record can have more than one of. */
const MANY = ['Utility bill', 'Payment receipt', 'Premium receipt', 'Service receipt', 'Prescription', 'Test report', 'Medical bill', 'Claim paper']
const Slot = ({ title, icon: I, full, onPress, label }: { title: string; icon: typeof Plus; full?: boolean; onPress: () => void; label?: string }) => { const t = useTheme(); return <Press accessibilityLabel={label ?? title} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 42, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 13, borderWidth: 1.5, borderStyle: full ? 'solid' : 'dashed', borderColor: full ? t.violetBg : t.edge, backgroundColor: full ? t.violetBg : undefined, maxWidth: '100%' }}><I size={15} color={full ? t.violet : t.soft} /><T k="strong" style={{ fontSize: 14, lineHeight: 19, flexShrink: 1 }} color={full ? t.violet : t.soft}>{title}</T></Press> }
export const DocTile = ({ d, name }: { d: Rec; name?: string }) => <Slot full title={name ?? d.title} icon={Eye} onPress={() => preview(d)} />
/** The papers a record should have: filled ones open, empty ones ask for a photo or a file. */
export function Slots({ rec, slots }: { rec: Rec; slots: readonly string[] }) {
  const docs = docsOf(useIx(), rec.id), add = (s: string, more?: boolean) => <Slot key={s + '+'} title={more ? `Another ${s.toLowerCase()}` : s} label={`Attach ${s}`} icon={Plus} onPress={() => addPaper({ kind: s, links: [rec.id] }, s)} />
  return <Chips>{slots.map(s => { const have = docs.filter(d => d.kind === s); return have.length ? [...have.map(d => <DocTile key={d.id} d={d} name={have.length > 1 ? d.title : s} />), MANY.includes(s) && add(s, true)] : add(s) })}{docs.filter(d => !slots.includes(d.kind)).map(d => <DocTile key={d.id} d={d} name={d.kind || d.title} />)}<Slot title="Other paper" icon={Paperclip} onPress={() => addPaper({ links: [rec.id] })} /></Chips>
}
/** Papers of a payment, repair or claim, with one tap to add one. */
export function KidDocs({ k }: { k: Rec }) { const docs = docsOf(useIx(), k.id), kind = MODULES[k.type].slots![0]; return <Chips style={{ marginTop: 7 }}>{docs.map(d => <DocTile key={d.id} d={d} name={d.kind ?? d.title} />)}<Slot title={docs.length ? 'Add another' : kind} label={`Attach ${kind.toLowerCase()} to ${k.title}`} icon={Plus} onPress={() => addPaper({ kind, links: [k.id] }, kind)} /></Chips> }
export function FileView({ d }: { d: Rec }) {
  const t = useTheme(); if (!d.file) return <Btn title="Add the file" icon={FileUp} onPress={() => addPaper({ document: d.id }, 'Add the file')} />
  const uri = fileUri(d)!, mime: string = d.file.mime, all = 'This type of file opens in another app.'
  return <View style={{ gap: 12 }}>{mime.startsWith('image/') ? <Photo uri={uri} title={d.title} /> : mime === 'application/pdf' ? <Pdf uri={uri} /> : mime.startsWith('text/') ? <TextFile d={d} /> : <T k="sub">{all}</T>}
    <T k="small">{dots(d.file.name, fmtSize(d.file.size))}</T><Row wrap><Mini label="Open in another app" icon={ExternalLink} onPress={() => void attempt((async () => openWith(copyOut(d), mime))())} /><Mini label="Send" icon={Send} onPress={() => void attempt((async () => sendFile(copyOut(d), mime.split(';')[0]))())} />{Platform.OS === 'android' && <Mini label="Save a copy" icon={Download} onPress={() => void attempt((async () => keepFile(copyOut(d), mime.split(';')[0]))())} />}</Row><View style={{ height: 0, backgroundColor: t.line }} /></View>
}
/** Fills the width, and never grows taller than most of the screen. */
function Photo({ uri, title }: { uri: string; title: string }) {
  const [shape, setShape] = useState(.75), { height } = useWindowDimensions(), t = useTheme()
  useEffect(() => { Image.getSize(uri, (w, h) => setShape(w / h || .75), () => {}) }, [uri])
  return <Image source={{ uri }} accessibilityLabel={title} resizeMode="contain" style={{ width: '100%', aspectRatio: shape, maxHeight: height * .68, borderRadius: 13, backgroundColor: t.sunk }} />
}
function TextFile({ d }: { d: Rec }) { const [text, setText] = useState('Opening…'); useEffect(() => { let on = true; textOf(d).then(x => on && setText(x.slice(0, 20000)), () => on && setText('This file could not be read.')); return () => { on = false } }, [d.file.sha]); return <T k="mono" selectable>{text}</T> }
export const ReplaceFile = ({ d }: { d: Rec }) => <Btn small title="Replace" label="Replace the file" icon={RefreshCw} onPress={async () => { if (await ask({ title: 'Replace this file?', text: 'The file stored now will be deleted. This cannot be undone.', yes: 'Replace', bad: true })) addPaper({ document: d.id }, 'Replace with') }} />
export const Papers = ({ r }: { r: Rec }) => <Card title={MODULES[r.type].slots ? 'Papers' : 'Files'}><Slots rec={r} slots={MODULES[r.type].slots ?? []} /></Card>
