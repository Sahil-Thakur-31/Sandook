import { Printer } from 'lucide-react-native'
import { View } from 'react-native'
import { attempt, open, useApp, useIx, useToday } from './data.ts'
import { openForm } from './form.tsx'
import { ageOf } from './lists.tsx'
import { emergency, emergencyHtml, NATIONAL, print } from './print.ts'
import { face, useTheme } from './theme.ts'
import { Btn, Call, Card, Copyable, dots, Empty, Fact, Facts, fmtDate, Grow, Lines, Link, Page, Press, Row, T, visit } from './ui.tsx'

/** The numbers were read on their official pages on this day. */
const CHECKED = '2026-12-29'
export function EmergencyPage({ find }: { find: () => void }) {
  const ix = useIx(), { settings } = useApp(), today = useToday(), t = useTheme(), { people, contacts, policies } = emergency(ix), home = settings.home
  return <Page title="Emergency page" find={find} sub="Print it and keep it on the fridge" actions={people.length + contacts.length > 0 ? <Btn title="Print" icon={Printer} kind="primary" onPress={() => void attempt(print(emergencyHtml(ix, home, today, d => ageOf(d, today))))} /> : undefined}>
    {!people.length && !contacts.length && <Empty action={<Row wrap><Btn title="Add a person" kind="primary" onPress={() => openForm({ type: 'person' })} /><Btn title="Add a contact" onPress={() => openForm({ type: 'contact', initial: { emergency: true } })} /></Row>}>Add the people at home with their blood group, and tick “Show on the emergency page” for the doctor, a neighbour and family nearby.</Empty>}
    <Card title={home?.name || 'Our home'}>{home?.address ? <T selectable>{home.address}</T> : <T k="sub"><Link to="settings">Add your address</Link>, so anyone calling for help can read it out.</T>}<Lines>{NATIONAL.map(n => <Row key={n.no} style={{ paddingVertical: 10 }}><Grow><T>{n.what}</T></Grow><Call to={n.no} name={n.what} /></Row>)}</Lines></Card>
    {people.map(p => { const d = p.doctor && ix.byId.get(p.doctor); return <Card key={p.id}><Row><Press style={{ flex: 1 }} onPress={() => open(p)}><T k="h2">{p.title}</T>{p.dob && <T k="small">{ageOf(p.dob, today)} years</T>}</Press><T style={{ fontFamily: face[800], fontSize: 27, lineHeight: 32 }} color={p.blood ? t.bad : t.soft} accessibilityLabel={`Blood group ${p.blood ?? 'not known'}`}>{p.blood ?? '?'}</T></Row><Facts><Fact label="Allergies" full>{p.allergies ?? 'None noted'}</Fact><Fact label="Conditions" full>{p.conditions}</Fact><Fact label="Doctor">{d && <View><T k="strong">{d.title}</T>{d.phone && <Call to={d.phone} name={d.title} />}</View>}</Fact><Fact label="Phone">{p.phone && <Call to={p.phone} name={p.title} />}</Fact></Facts></Card> })}
    {contacts.length > 0 && <Card title="Call"><Lines>{contacts.map(c => <Row key={c.id} style={{ paddingVertical: 12 }}><Grow><T k="strong">{c.title}</T><T k="small">{dots(c.kind, c.company)}</T></Grow><View style={{ gap: 10 }}>{[c.phone, c.phone2].filter(Boolean).map((x: string) => <Call key={x} to={x} name={c.title} />)}</View></Row>)}</Lines></Card>}
    {policies.length > 0 && <Card title="Insurance"><Lines>{policies.map(p => <View key={p.id} style={{ paddingVertical: 12, gap: 8 }}><Press onPress={() => open(p)}><T k="strong">{p.title}</T>{p.insurer && <T k="small">{p.insurer}</T>}</Press><Facts><Fact label="Number">{p.policy_no && <Copyable text={p.policy_no} />}</Fact><Fact label="Claim phone">{p.claim_phone && <Call to={p.claim_phone} name={p.title} />}</Fact><Fact label="Covers" full>{(p.for ?? []).map((id: string) => ix.byId.get(id)?.title).filter(Boolean).join(', ')}</Fact></Facts></View>)}</Lines></Card>}
    <T k="sub">Numbers read on official pages, checked {fmtDate(CHECKED)}: {NATIONAL.map((n, i) => <T k="sub" key={n.no}>{i > 0 && ', '}<Link onPress={() => visit(n.source)}>{n.no}</Link></T>)}. This page shows people and policies marked “Only me” too. It is never part of a share file.</T></Page>
}
