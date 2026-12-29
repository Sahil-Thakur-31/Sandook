import { ExternalLink, Plus, Printer } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { familyFile } from '../../shared/family.ts'
import type { Rec } from '../../shared/schema.ts'
import { attempt, open, useApp, useIx, useToday } from './data.ts'
import { openForm } from './form.tsx'
import { familyHtml, print } from './print.ts'
import { Btn, Call, Card, Copyable, Empty, Fact, Facts, fmtDate, fmtMoney, Item, Lines, Page, Press, T, Tile, visit } from './ui.tsx'

/** Money families have lost track of. Each address was opened on this date. */
const CHECKED = '2026-12-29'
const LOST = [{ what: 'Old bank deposits (RBI UDGAM)', site: 'https://udgam.rbi.org.in/unclaimed-deposits/' }, { what: 'Old insurance money, insurer by insurer', site: 'https://bimabharosa.irdai.gov.in/Home/UnclaimedAmount' }]
const Part = ({ title, rs, note, children }: { title: string; rs: Rec[]; note: (r: Rec) => string | false | undefined; children: (r: Rec) => ReactNode }) => rs.length > 0 && <Card title={title}><Lines>{rs.map(r => <View key={r.id} style={{ paddingVertical: 12, gap: 8 }}><Press onPress={() => open(r)}><T k="strong">{r.title}</T>{note(r) && <T k="small">{note(r)}</T>}</Press><Facts>{children(r)}</Facts></View>)}</Lines></Card>
/** Where everything is, for the family to use if the person who looks after it cannot. */
export function FamilyPage({ find }: { find: () => void }) {
  const ix = useIx(), { settings } = useApp(), today = useToday(), f = familyFile(ix), name = (id?: string) => id ? ix.byId.get(id)?.title : undefined, names = (ids?: string[]) => (ids ?? []).map(name).filter(Boolean).join(', '), any = f.have.length + f.owe.length + f.policies.length + f.bills.length + f.docs.length > 0, add = () => openForm({ type: 'account', then: open })
  const number = (n?: string) => <Fact label="Number">{n && <Copyable text={n} />}</Fact>, account = (owed: boolean) => (r: Rec) => <><Fact label="Bank or company">{[r.company, r.branch].filter(Boolean).join(', ')}</Fact>{number(r.number)}<Fact label="Whose">{[name(r.holder), r.joint].filter(Boolean).join(' and ')}</Fact>{owed ? <Fact label="Ends">{fmtDate(r.matures)}</Fact> : <Fact label="Nominee">{r.nominee ?? 'Not noted'}</Fact>}<Fact label="Papers">{r.papers_at}</Fact><Fact label="Customer care">{r.care_phone && <Call to={r.care_phone} name={r.company ?? r.title} />}</Fact></>
  return <Page title="Family file" find={find} sub="What your family would need if you could not tell them" actions={any ? <><Btn title="Print" icon={Printer} kind="primary" onPress={() => void attempt(print(familyHtml(ix, settings.home, today)))} /><Btn title="Add account" icon={Plus} onPress={add} /></> : undefined}>
    {f.gaps.length > 0 && <Card title={`To fill in: ${f.gaps.length}`}><Lines>{f.gaps.slice(0, 8).map(g => <Item key={g.rec.id} mark={<Tile t={g.rec.type} />} title={g.rec.title} sub={g.what} onPress={() => open(g.rec)} aside={<Btn small title="Fill in" label={`Fill in ${g.rec.title}`} onPress={() => openForm({ type: g.rec.type, rec: g.rec })} />} />)}</Lines>{f.gaps.length > 8 && <T k="sub">And {f.gaps.length - 8} more after these.</T>}</Card>}
    {!any && <Empty action={<Btn title="Add account" icon={Plus} kind="primary" onPress={add} />}>Start with one bank account: its bank, its nominee and where the passbook is. Policies, bills and papers you already saved join it here.</Empty>}
    <Part title="Accounts and savings" rs={f.have} note={r => r.kind}>{account(false)}</Part><Part title="Loans and cards" rs={f.owe} note={r => r.kind}>{account(true)}</Part>
    <Part title="Insurance" rs={f.policies} note={p => p.insurer}>{p => <>{number(p.policy_no)}<Fact label="Sum insured">{p.sum_insured != null && fmtMoney(p.sum_insured)}</Fact><Fact label="Covers">{names(p.for)}</Fact><Fact label="Nominee">{p.nominee}</Fact><Fact label="Claim phone">{p.claim_phone && <Call to={p.claim_phone} name={p.title} />}</Fact></>}</Part>
    <Part title="Bills to keep paying" rs={f.bills} note={b => b.auto_pay && 'Automatic'}>{b => <><Fact label="Amount">{b.varies ? 'Changes' : b.amount != null && fmtMoney(b.amount)}</Fact><Fact label="How often">{b.every}</Fact><Fact label="Next due">{fmtDate(b.next_due)}</Fact><Fact label="Paid from">{name(b.paid_from)}</Fact></>}</Part>
    <Part title="Where the original papers are" rs={f.docs} note={d => d.kind !== d.title && d.kind}>{d => <><Fact label="Kept in">{d.original_at}</Fact><Fact label="Belongs to">{names(d.links)}</Fact></>}</Part>
    <Card title="Look for forgotten money"><T k="sub">Accounts and policies of parents or grandparents may still be waiting. Searching is free, and these sites open in your browser.</T>{LOST.map(l => <Btn key={l.site} title={l.what} icon={ExternalLink} onPress={() => visit(l.site)} />)}</Card>
    <T k="sub">Addresses checked {fmtDate(CHECKED)}. This page shows records marked “Only me” too. The page itself is never shared, but accounts go into a share file unless you mark them “Only me”.</T></Page>
}
