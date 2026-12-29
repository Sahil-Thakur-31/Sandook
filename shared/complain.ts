// What to do when a warranty or an insurance claim is refused: who to go to, by when, and a letter filled in from the records.
import { docsOf, kidsOf, rootOf, rupees, shortDate, warrantyOf, type Index } from './logic.ts'
import { addMonths } from './repeat.ts'
import type { Rec } from './schema.ts'

/** Each number and rule with the official page it was read on. */
export const COMPLAIN_CHECKED = '2026-12-29'
export const HELP = {
  consumer: { no: '1915', hours: '8 am to 8 pm', site: 'https://consumerhelpline.gov.in/user/index.php', source: 'https://consumerhelpline.gov.in/' },
  insurance: { no: '155255', other: '1800 4254 732', site: 'https://bimabharosa.irdai.gov.in/', source: 'https://bimabharosa.irdai.gov.in/Home/CallCenter' },
  ombudsman: { site: 'https://cioins.co.in/Complaint/Online', source: 'https://www.cioins.co.in/' },
} as const

/** When the ombudsman can be asked. The insurer has a month to answer; after its refusal, or after that month, there is one year. */
export function ombudsman(claim: Rec, today: string): { from: string; until: string; open: boolean; over: boolean } | null {
  if (!claim.complained_on) return null
  const month = addMonths(claim.complained_on, 1), answered: string | null = claim.answered_on && claim.answered_on >= claim.complained_on ? claim.answered_on : null
  const from = answered && answered < month ? answered : month, until = addMonths(from, 12)
  return { from, until, open: today >= from && today <= until, over: today > until }
}

export type Paper = { what: string; have: boolean }
export function papersFor(ix: Index, r: Rec): Paper[] {
  const near = [r, rootOf(ix, r), ...kidsOf(ix, r.id)], has = (k: string) => near.some(x => docsOf(ix, x.id).some(d => d.kind === k)), list = r.type === 'claim' ? ['Policy document', 'Claim paper', 'Medical bill', 'Discharge summary'] : ['Bill / invoice', 'Warranty card', 'Service receipt']
  const health = rootOf(ix, r).kind === 'Health'
  return list.filter(k => r.type !== 'claim' || health || !['Medical bill', 'Discharge summary'].includes(k)).map(what => ({ what, have: has(what) }))
}

const lines = (rows: [string, unknown][]) => rows.filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}: ${v}`).join('\n')
/** A plain letter. Only what is in the records is stated; the rest is left in square brackets to fill in. */
export function letter(ix: Index, r: Rec, today: string): string {
  if (r.type === 'claim') {
    const p = rootOf(ix, r), short = r.status === 'Paid in part'
    return `To the Grievance Officer${p.insurer ? `, ${p.insurer}` : ''}\n\nSubject: Complaint about claim ${r.claim_no ?? '[claim number]'}\n\n${lines([['Policy', p.title], ['Policy number', p.policy_no], ['Claim number', r.claim_no], ['Claim', r.title], ['Filed on', r.filed_on && shortDate(r.filed_on)], ['Amount asked', r.asked != null ? rupees(r.asked) : null], ['Amount received', r.received != null ? rupees(r.received) : null], ['Reason given', r.reason]])}\n\n${short ? 'Only part of this claim was paid.' : r.status === 'Refused' ? 'This claim was refused.' : 'This claim has not been settled.'} I do not agree, because [your reason].\n\nPlease review it and reply in writing. If any amount is refused, please name the policy term it is refused under.\n\nPlease give me a complaint number for this letter.\n\n[Your name]\n[Your phone number]\n${shortDate(today)}`
  }
  const w = warrantyOf(r, today)
  return `To Customer Care${r.brand ? `, ${r.brand}` : ''}\n\nSubject: Warranty repair for ${r.title}\n\n${lines([['Product', [r.brand, r.title].filter(Boolean).join(' ')], ['Model', r.model], ['Serial number', r.serial], ['Bought on', r.bought_on && shortDate(r.bought_on)], ['Bought from', r.shop], ['Warranty until', w && shortDate(w.until)]])}\n\nThe problem: [what is wrong, and since when]\nWhat I was told: [who you spoke to, when, and what they said]\n\n${w && w.left >= 0 ? 'The product is under warranty. ' : ''}Please repair or replace it, and reply in writing with a date. If you refuse, please name the warranty term you rely on.\n\nPlease give me a complaint number for this letter.\n\n[Your name]\n[Your phone number]\n${shortDate(today)}`
}
