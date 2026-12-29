import { ExternalLink, Printer } from 'lucide-react'
import { isOver } from '../shared/logic.ts'
import type { Rec } from '../shared/schema.ts'
import { ageOf } from './lists.tsx'
import { openForm } from './files.tsx'
import { link, useApp, useIx, useToday } from './store.ts'
import { Call, Empty, fmtDate, Head } from './ui.tsx'

/** National numbers, each with the official page it was read on. */
const CHECKED = '2026-12-29'
const NATIONAL = [
  { no: '112', what: 'Police, fire, ambulance', source: 'https://112.gov.in/about' },
  { no: '1930', what: 'Money lost to online fraud', source: 'https://www.mha.gov.in/MHA1/Par2017/pdfs/par2022-pdfs/RS06042022/3908.pdf' },
]
/** One page to print and keep on the fridge. */
export function EmergencyPage() {
  const ix = useIx(), { settings } = useApp(), today = useToday(), people = (ix.byType.get('person') ?? []).slice().sort((a, b) => String(a.dob ?? '9').localeCompare(b.dob ?? '9')), contacts = (ix.byType.get('contact') ?? []).filter(c => c.emergency && (c.phone || c.phone2)).sort((a, b) => a.title.localeCompare(b.title))
  const policies = (ix.byType.get('policy') ?? []).filter(p => !isOver(p) && ['Health', 'Accident', 'Vehicle', 'Life'].includes(p.kind)).sort((a, b) => ['Health', 'Accident', 'Vehicle', 'Life'].indexOf(a.kind) - ['Health', 'Accident', 'Vehicle', 'Life'].indexOf(b.kind)), home = settings.home
  const doctor = (p: Rec) => { const d = p.doctor && ix.byId.get(p.doctor); return d ? <>{d.title}{d.phone && <> <Call to={d.phone} name={d.title} /></>}</> : null }
  return <><Head title="Emergency page" sub="Print it and keep it on the fridge">{(people.length > 0 || contacts.length > 0) && <button type="button" className="primary" onClick={() => window.print()}><Printer size={16} aria-hidden />Print</button>}</Head>
    {!people.length && !contacts.length && <Empty action={<div className="row wrap"><button type="button" className="primary" onClick={() => openForm({ type: 'person' })}>Add a person</button><button type="button" onClick={() => openForm({ type: 'contact', initial: { emergency: true } })}>Add a contact</button></div>}>Add the people at home with their blood group, and tick “Show on the emergency page” for the doctor, a neighbour and family nearby.</Empty>}
    <article className="fridge"><header><div><h2>{home?.name || 'Our home'}</h2>{home?.address ? <p className="prewrap">{home.address}</p> : <p className="screen sub"><a href="#/settings">Add your address</a>, so anyone calling for help can read it out.</p>}</div>
        <dl>{NATIONAL.map(n => <div key={n.no}><dt>{n.what}</dt><dd><Call to={n.no} name={n.what} /></dd></div>)}</dl></header>
      {people.length > 0 && <section><h3>People</h3><div className="scroll"><table className="data"><thead><tr><th>Name</th><th>Blood</th><th>Allergies</th><th>Conditions</th><th>Doctor</th><th>Phone</th></tr></thead><tbody>{people.map(p => <tr key={p.id}><td><a href={link(p)}><strong>{p.title}</strong></a>{p.dob && <small> {ageOf(p.dob, today)}</small>}</td><td data-k="Blood"><strong className="blood">{p.blood ?? '?'}</strong></td><td data-k="Allergies">{p.allergies ?? 'None noted'}</td><td data-k="Conditions">{p.conditions}</td><td data-k="Doctor">{doctor(p)}</td><td data-k="Phone">{p.phone && <Call to={p.phone} name={p.title} />}</td></tr>)}</tbody></table></div></section>}
      {contacts.length > 0 && <section><h3>Call</h3><ul className="calls">{contacts.map(c => <li key={c.id}><span><strong>{c.title}</strong><small>{[c.kind, c.company].filter(Boolean).join(', ')}</small></span><span>{[c.phone, c.phone2].filter(Boolean).map((x: string) => <Call key={x} to={x} name={c.title} />)}</span></li>)}</ul></section>}
      {policies.length > 0 && <section><h3>Insurance</h3><div className="scroll"><table className="data"><thead><tr><th>Policy</th><th>Number</th><th>Claim phone</th><th>Covers</th></tr></thead><tbody>{policies.map(p => <tr key={p.id}><td><a href={link(p)}><strong>{p.title}</strong></a><small> {p.insurer}</small></td><td data-k="Number" className="mono">{p.policy_no}</td><td data-k="Claim phone">{p.claim_phone && <Call to={p.claim_phone} name={p.title} />}</td><td data-k="Covers">{(p.for ?? []).map((id: string) => ix.byId.get(id)?.title).filter(Boolean).join(', ')}</td></tr>)}</tbody></table></div></section>}
      <footer>Printed from Gharbook, {fmtDate(today)}</footer></article>
    <p className="sub screen">Numbers read on official pages, checked {fmtDate(CHECKED)}: {NATIONAL.map((n, i) => <span key={n.no}>{i > 0 && ', '}<a href={n.source} target="_blank" rel="noreferrer noopener">{n.no} <ExternalLink size={12} aria-hidden /></a></span>)}. This page shows people and policies marked “Only me” too. It is never part of a share file.</p></>
}
