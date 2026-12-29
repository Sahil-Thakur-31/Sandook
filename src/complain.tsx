// A warranty repair or a claim was refused: a letter from the records, the papers to have ready, and who to go to next.
import { Check, Copy, ExternalLink, Scale, X } from 'lucide-react'
import { useState } from 'react'
import { COMPLAIN_CHECKED, HELP, letter, ombudsman, papersFor } from '../shared/complain.ts'
import type { Rec } from '../shared/schema.ts'
import { attempt, save, toast, useIx, useToday } from './store.ts'
import { Call, Dialog, fmtDate } from './ui.tsx'

const Out = ({ to, children }: { to: string; children: string }) => <a className="btn" href={to} target="_blank" rel="noreferrer noopener">{children}<ExternalLink size={14} aria-hidden /></a>
export function Refused({ r }: { r: Rec }) {
  const [open, setOpen] = useState(false)
  return <><button type="button" className="quiet" onClick={() => setOpen(true)}><Scale size={15} aria-hidden />{r.type === 'claim' ? 'If you disagree' : 'If they refuse'}</button>{open && <Steps id={r.id} onClose={() => setOpen(false)} />}</>
}
function Steps({ id, onClose }: { id: string; onClose: () => void }) {
  const ix = useIx(), today = useToday(), r = ix.byId.get(id)!, claim = r.type === 'claim', [text, setText] = useState(() => letter(ix, r, today)), o = claim ? ombudsman(r, today) : null
  const copy = () => navigator.clipboard.writeText(text).then(() => toast('Letter copied. Paste it into an email or message'), () => toast('Could not copy', { bad: true }))
  return <Dialog title={claim ? 'If the insurer refuses' : 'If a warranty repair is refused'} onClose={onClose} wide><div className="dialog-body steps">
    <section><h3>1. Complain in writing</h3><p className="sub">Fill in the parts in [brackets], then send it to {claim ? 'the insurer’s grievance officer' : 'customer care'} by email. Keep the complaint number.</p><textarea rows={11} aria-label="Letter" value={text} onChange={e => setText(e.target.value)} /><div className="row wrap"><button type="button" className="primary" onClick={() => void copy()}><Copy size={15} aria-hidden />Copy letter</button>{claim && !r.complained_on && <button type="button" onClick={() => void attempt(save([{ op: 'update', id: r.id, data: { complained_on: today } }]), 'Noted. You are told when the month is over')}>I sent it today</button>}</div></section>
    <section><h3>2. Have these ready</h3><ul className="have">{papersFor(ix, r).map(p => <li key={p.what} data-have={p.have}>{p.have ? <Check size={16} aria-hidden /> : <X size={16} aria-hidden />}<span>{p.what}{p.have ? '' : ', not saved yet'}</span></li>)}</ul></section>
    {claim ? <section><h3>3. Insurance Ombudsman</h3><p>Free. You can go there if the insurer refuses your complaint or does not answer within a month, and for one year after that.{o && <> <strong>{o.over ? `The year ended on ${fmtDate(o.until)}.` : o.open ? `You can go now, until ${fmtDate(o.until)}.` : `You can go from ${fmtDate(o.from)}, or sooner if they refuse.`}</strong></>}</p><div className="row wrap"><Out to={HELP.ombudsman.site}>Complain online</Out></div><p className="sub">The regulator’s helpline can also take the complaint: <Call to={HELP.insurance.no} name="Bima Bharosa" /> or <Call to={HELP.insurance.other} name="Bima Bharosa" />, or <a href={HELP.insurance.site} target="_blank" rel="noreferrer noopener">Bima Bharosa online</a>.</p></section>
      : <section><h3>3. National Consumer Helpline</h3><p>Free, from {HELP.consumer.hours}. Tell them what happened and keep the number they give you.</p><div className="row wrap"><Call to={HELP.consumer.no} button /><Out to={HELP.consumer.site}>Complain online</Out></div></section>}
    <p className="sub">Read on official pages, {fmtDate(COMPLAIN_CHECKED)}: {(claim ? [HELP.ombudsman, HELP.insurance] : [HELP.consumer]).map((h, i) => <span key={h.source}>{i > 0 && ', '}<a href={h.source} target="_blank" rel="noreferrer noopener">{new URL(h.source).hostname.replace('www.', '')}</a></span>)}. This is general information, not legal advice.</p>
  </div></Dialog>
}
