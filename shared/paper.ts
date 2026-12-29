// Pages that are printed: the emergency page and the family file, as plain tables on paper.
import { familyFile } from './family.ts'
import { isOver, type Index, type Settings } from './logic.ts'
import type { Rec } from './schema.ts'

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const day = (s?: string | null) => s ? new Date(s.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : ''
const money = (n?: number | null) => n == null ? '' : '₹' + n.toLocaleString('en-IN')
/** The first cell of a row is a name, with a smaller note after it. */
type Line = [name: string, note: string | number | null | undefined | false, ...rest: (string | number | null | undefined | false)[]]
const table = (title: string, head: string[], rows: Line[]) => rows.length ? `<section><h2>${esc(title)}</h2><table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(([n, s, ...r]) => `<tr><td><b>${esc(n)}</b>${s ? ` <small>${esc(s)}</small>` : ''}</td>${r.map(c => `<td>${esc(c || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></section>` : ''
const paper = (title: string, top: string, body: string, foot: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:A4;margin:14mm}*{box-sizing:border-box}body{margin:0;font:10.5pt/1.4 system-ui,sans-serif;color:#000}header{display:flex;justify-content:space-between;gap:24px;border-bottom:2px solid #000;padding-bottom:10px}h1{font-size:19pt;margin:0 0 3px}header p{margin:0;white-space:pre-wrap}header dl{margin:0;text-align:right}dl b{font-size:15pt}h2{font-size:12.5pt;margin:16px 0 4px}table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;border-bottom:1px solid #aaa;padding:5px 9px 5px 0;overflow-wrap:anywhere}th{font-size:9pt}small{color:#444}tr{break-inside:avoid}h2{break-after:avoid}footer{margin-top:16px;font-size:9pt;color:#444}</style></head><body><header>${top}</header>${body}<footer>${esc(foot)}</footer></body></html>`

export const NATIONAL = [
  { no: '112', what: 'Police, fire, ambulance', source: 'https://112.gov.in/about' },
  { no: '1930', what: 'Money lost to online fraud', source: 'https://www.mha.gov.in/MHA1/Par2017/pdfs/par2022-pdfs/RS06042022/3908.pdf' },
]
const COVER = ['Health', 'Accident', 'Vehicle', 'Life']
/** Everyone and everything on the emergency page, oldest person first. */
export const emergency = (ix: Index) => ({
  people: (ix.byType.get('person') ?? []).slice().sort((a, b) => String(a.dob ?? '9').localeCompare(b.dob ?? '9')),
  contacts: (ix.byType.get('contact') ?? []).filter(c => c.emergency && (c.phone || c.phone2)).sort((a, b) => a.title.localeCompare(b.title)),
  policies: (ix.byType.get('policy') ?? []).filter(p => !isOver(p) && COVER.includes(p.kind)).sort((a, b) => COVER.indexOf(a.kind) - COVER.indexOf(b.kind)),
})
const names = (ix: Index, ids?: string[]) => (ids ?? []).map(id => ix.byId.get(id)?.title).filter(Boolean).join(', ')
export function emergencyHtml(ix: Index, home: Settings['home'], today: string, age: (dob: string) => number) {
  const e = emergency(ix)
  return paper('Emergency page', `<div><h1>${esc(home?.name || 'Our home')}</h1><p>${esc(home?.address)}</p></div><dl>${NATIONAL.map(n => `<div>${esc(n.what)} <b>${n.no}</b></div>`).join('')}</dl>`,
    table('People', ['Name', 'Blood', 'Allergies', 'Conditions', 'Doctor', 'Phone'], e.people.map((p): Line => { const d = ix.byId.get(p.doctor); return [p.title, p.dob && age(p.dob), p.blood ?? '?', p.allergies ?? 'None noted', p.conditions, d && [d.title, d.phone].filter(Boolean).join(' '), p.phone] }))
    + table('Call', ['Who', 'Phone'], e.contacts.map((c): Line => [c.title, [c.kind, c.company].filter(Boolean).join(', '), [c.phone, c.phone2].filter(Boolean).join(', ')]))
    + table('Insurance', ['Policy', 'Number', 'Claim phone', 'Covers'], e.policies.map((p): Line => [p.title, p.insurer, p.policy_no, p.claim_phone, names(ix, p.for)])), `Printed from Sandook, ${day(today)}`)
}
export function familyHtml(ix: Index, home: Settings['home'], today: string) {
  const f = familyFile(ix), name = (id?: string) => id ? ix.byId.get(id)?.title : '', account = (r: Rec, owed: boolean): Line => [r.title, r.kind, [r.company, r.branch, r.care_phone].filter(Boolean).join(', '), r.number, [name(r.holder), r.joint].filter(Boolean).join(' and '), owed ? day(r.matures) : r.nominee ?? 'Not noted', r.papers_at]
  return paper('Family file', `<div><h1>${esc(home?.name || 'Our home')}: family file</h1><p>Keep this page somewhere safe, and tell one person where it is.</p></div>`,
    table('Accounts and savings', ['Account', 'Bank or company', 'Number', 'Whose', 'Nominee', 'Papers'], f.have.map(r => account(r, false))) + table('Loans and cards', ['Account', 'Bank or company', 'Number', 'Whose', 'Ends', 'Papers'], f.owe.map(r => account(r, true)))
    + table('Insurance', ['Policy', 'Number', 'Covers', 'Sum insured', 'Nominee', 'Claim phone'], f.policies.map((p): Line => [p.title, p.insurer, p.policy_no, names(ix, p.for), money(p.sum_insured), p.nominee, p.claim_phone]))
    + table('Bills to keep paying', ['Bill', 'Amount', 'How often', 'Next due', 'Paid from'], f.bills.map((b): Line => [b.title, b.auto_pay && 'Automatic', b.varies ? 'Changes' : money(b.amount), b.every, day(b.next_due), name(b.paid_from)]))
    + table('Where the original papers are', ['Paper', 'Kept in', 'Belongs to'], f.docs.map((d): Line => [d.title, d.kind !== d.title && d.kind, d.original_at, names(ix, d.links)])), `Printed from Sandook, ${day(today)}. No passwords or PINs are on this page.`)
}
