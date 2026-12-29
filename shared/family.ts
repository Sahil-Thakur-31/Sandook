// What the family would need if the person who handles the money could not: where it is, who it goes to and where the papers are.
import { docsOf, isOver, ofType, type Index } from './logic.ts'
import { NO_NOMINEE, OWED, type Rec } from './schema.ts'

const byName = (a: Rec, b: Rec) => a.title.localeCompare(b.title)
/** Papers that are hard to replace, so it matters where the original is. */
const ORIGINALS = ['Aadhaar', 'PAN', 'Passport', 'Birth certificate', 'Marriage certificate', 'Property paper', 'Loan paper', 'Will', 'Policy document', 'Registration certificate (RC)', 'School or college certificate']
export const wantsNominee = (r: Rec) => r.type === 'account' ? !NO_NOMINEE.includes(r.kind) : r.type === 'policy' && ['Life', 'Accident'].includes(r.kind)
export type Gap = { rec: Rec; what: string }

export function familyFile(ix: Index) {
  const accounts = ofType(ix, 'account').filter(a => !isOver(a)).sort(byName), docs = ofType(ix, 'document').filter(d => d.original_at).sort((a, b) => String(a.original_at).localeCompare(b.original_at) || byName(a, b))
  const policies = ofType(ix, 'policy').filter(p => !isOver(p)).sort(byName), bills = ofType(ix, 'bill').filter(b => !isOver(b) && (b.next_due || b.every !== 'One time')).sort((a, b) => +!!b.auto_pay - +!!a.auto_pay || byName(a, b))
  // One line for each record, with everything it lacks.
  const gaps: Gap[] = [...accounts, ...policies].map(rec => ({ rec, lacks: [wantsNominee(rec) && !rec.nominee && 'nominee', rec.type === 'account' && !rec.company && 'bank or company', rec.type === 'account' && !rec.papers_at && !docsOf(ix, rec.id).length && 'where the papers are'].filter(Boolean) as string[] }))
    .filter(g => g.lacks.length).map(g => ({ rec: g.rec, what: `Not noted: ${g.lacks.join(', ')}` }))
  for (const rec of ofType(ix, 'document').filter(d => ORIGINALS.includes(d.kind) && !d.original_at).sort(byName)) gaps.push({ rec, what: 'Not noted: where the original is' })
  return { have: accounts.filter(a => !OWED.includes(a.kind)), owe: accounts.filter(a => OWED.includes(a.kind)), policies, bills, docs, gaps }
}
