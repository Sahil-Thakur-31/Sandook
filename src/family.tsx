import { ExternalLink, Plus, Printer } from 'lucide-react'
import { type ReactNode } from 'react'
import { familyFile } from '../shared/family.ts'
import type { Rec } from '../shared/schema.ts'
import { openForm } from './files.tsx'
import { go, link, useApp, useIx, useToday } from './store.ts'
import { Call, Card, Empty, fmtDate, fmtMoney, Head, Tile } from './ui.tsx'

/** Money families have lost track of. Each address was opened on this date. */
const CHECKED = '2026-12-29'
const LOST = [
  { what: 'Old bank deposits (RBI UDGAM)', site: 'https://udgam.rbi.org.in/unclaimed-deposits/' },
  { what: 'Old insurance money, insurer by insurer', site: 'https://bimabharosa.irdai.gov.in/Home/UnclaimedAmount' },
]
const Table = ({ title, head, children }: { title: string; head: string[]; children: ReactNode }) => <section><h3>{title}</h3><div className="scroll"><table className="data"><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div></section>
/** Where everything is, for the family to use if the person who looks after it cannot. */
export function FamilyPage() {
  const ix = useIx(), { settings } = useApp(), today = useToday(), f = familyFile(ix), name = (id?: string) => id ? ix.byId.get(id)?.title : undefined, any = f.have.length + f.owe.length + f.policies.length + f.bills.length + f.docs.length > 0
  const add = () => openForm({ type: 'account', then: r => go('r/' + r.id) }), first = (r: Rec, small?: ReactNode) => <td><a href={link(r)}><strong>{r.title}</strong></a>{small && <small> {small}</small>}</td>
  const account = (r: Rec, owed: boolean) => <tr key={r.id}>{first(r, r.kind)}<td data-k="Bank or company">{[r.company, r.branch].filter(Boolean).join(', ')}{r.care_phone && <> <Call to={r.care_phone} name={r.company ?? r.title} /></>}</td><td data-k="Number" className="mono">{r.number}</td><td data-k="Whose">{[name(r.holder), r.joint].filter(Boolean).join(' and ')}</td>{owed ? <td data-k="Ends">{fmtDate(r.matures)}</td> : <td data-k="Nominee">{r.nominee ?? 'Not noted'}</td>}<td data-k="Papers">{r.papers_at}</td></tr>
  return <><Head title="Family file" sub="What your family would need if you could not tell them">{any && <button type="button" className="primary" onClick={() => window.print()}><Printer size={16} aria-hidden />Print</button>}<button type="button" onClick={add}><Plus size={16} aria-hidden />Add account</button></Head>
    {f.gaps.length > 0 && <Card title={`To fill in: ${f.gaps.length}`}><ul className="rows">{f.gaps.slice(0, 8).map(g => <li key={g.rec.id}><Tile t={g.rec.type} /><span className="grow"><a href={link(g.rec)}><strong>{g.rec.title}</strong></a><small className="about">{g.what}</small></span><button type="button" className="quiet" aria-label={`Fill in ${g.rec.title}`} onClick={() => openForm({ type: g.rec.type, rec: g.rec })}>Fill in</button></li>)}</ul>{f.gaps.length > 8 && <p className="sub">And {f.gaps.length - 8} more after these.</p>}</Card>}
    {!any ? <Empty action={<button type="button" className="primary" onClick={add}><Plus size={16} aria-hidden />Add account</button>}>Start with one bank account: its bank, its nominee and where the passbook is. Policies, bills and papers you already saved join it here.</Empty>
      : <article className="fridge"><header><div><h2>{settings.home?.name || 'Our home'}: family file</h2><p>Keep this page somewhere safe, and tell one person where it is.</p></div></header>
        {f.have.length > 0 && <Table title="Accounts and savings" head={['Account', 'Bank or company', 'Number', 'Whose', 'Nominee', 'Papers']}>{f.have.map(r => account(r, false))}</Table>}
        {f.owe.length > 0 && <Table title="Loans and cards" head={['Account', 'Bank or company', 'Number', 'Whose', 'Ends', 'Papers']}>{f.owe.map(r => account(r, true))}</Table>}
        {f.policies.length > 0 && <Table title="Insurance" head={['Policy', 'Number', 'Covers', 'Sum insured', 'Nominee', 'Claim phone']}>{f.policies.map(p => <tr key={p.id}>{first(p, p.insurer)}<td data-k="Number" className="mono">{p.policy_no}</td><td data-k="Covers">{(p.for ?? []).map(name).filter(Boolean).join(', ')}</td><td data-k="Sum insured">{p.sum_insured != null && fmtMoney(p.sum_insured)}</td><td data-k="Nominee">{p.nominee}</td><td data-k="Claim phone">{p.claim_phone && <Call to={p.claim_phone} name={p.title} />}</td></tr>)}</Table>}
        {f.bills.length > 0 && <Table title="Bills to keep paying" head={['Bill', 'Amount', 'How often', 'Next due', 'Paid from']}>{f.bills.map(b => <tr key={b.id}>{first(b, b.auto_pay && 'Automatic')}<td data-k="Amount">{b.varies ? 'Changes' : b.amount != null && fmtMoney(b.amount)}</td><td data-k="How often">{b.every}</td><td data-k="Next due">{fmtDate(b.next_due)}</td><td data-k="Paid from">{name(b.paid_from)}</td></tr>)}</Table>}
        {f.docs.length > 0 && <Table title="Where the original papers are" head={['Paper', 'Kept in', 'Belongs to']}>{f.docs.map(d => <tr key={d.id}>{first(d, d.kind !== d.title && d.kind)}<td data-k="Kept in">{d.original_at}</td><td data-k="Belongs to">{(d.links ?? []).map(name).filter(Boolean).join(', ')}</td></tr>)}</Table>}
        <footer>Printed from Gharbook, {fmtDate(today)}. No passwords or PINs are on this page.</footer></article>}
    <Card title="Look for forgotten money"><p className="sub">Accounts and policies of parents or grandparents may still be waiting. Searching is free, and these sites open in your browser.</p><div className="row wrap">{LOST.map(l => <a key={l.site} className="btn" href={l.site} target="_blank" rel="noreferrer noopener">{l.what}<ExternalLink size={14} aria-hidden /></a>)}</div></Card>
    <p className="sub screen">Addresses checked {fmtDate(CHECKED)}. This page shows records marked “Only me” too. The page itself is never shared, but accounts go into a share file unless you mark them “Only me”.</p></>
}
