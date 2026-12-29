// A warranty repair or a claim was refused: a letter from the records, the papers to have ready, and who to go to next.
import { Check, Copy, ExternalLink, Scale, X } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { COMPLAIN_CHECKED, HELP, letter, ombudsman, papersFor } from '../../shared/complain.ts'
import type { Rec } from '../../shared/schema.ts'
import { attempt, save, useIx, useToday } from './data.ts'
import { Sheet } from './sheet.tsx'
import { face, useTheme } from './theme.ts'
import { Box, Btn, Call, copy, fmtDate, Grow, Link, Row, T, visit } from './ui.tsx'

const host = (u: string) => u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]
export function Refused({ r }: { r: Rec }) { const [open, setOpen] = useState(false); return <><Btn small kind="quiet" title={r.type === 'claim' ? 'If you disagree' : 'If they refuse'} icon={Scale} style={{ alignSelf: 'flex-start', marginLeft: -6 }} onPress={() => setOpen(true)} />{open && <Steps id={r.id} onClose={() => setOpen(false)} />}</> }
function Steps({ id, onClose }: { id: string; onClose: () => void }) {
  const ix = useIx(), today = useToday(), t = useTheme(), r = ix.byId.get(id)!, claim = r?.type === 'claim', [text, setText] = useState(() => letter(ix, r, today)), o = claim ? ombudsman(r, today) : null
  return <Sheet title={claim ? 'If the insurer refuses' : 'If a warranty repair is refused'} onClose={onClose}>
    <View style={{ gap: 9 }}><T k="h2">1. Complain in writing</T><T k="sub">Fill in the parts in [brackets], then send it to {claim ? 'the insurer’s grievance officer' : 'customer care'} by email. Keep the complaint number.</T><Box multiline accessibilityLabel="Letter" value={text} onChangeText={setText} scrollEnabled={false} /><Row wrap><Btn title="Copy letter" icon={Copy} kind="primary" onPress={() => void copy(text, 'Letter copied. Paste it into an email or message')} />{claim && !r.complained_on && <Btn title="I sent it today" onPress={() => void attempt(save([{ op: 'update', id: r.id, data: { complained_on: today } }]), 'Noted. You are told when the month is over')} />}</Row></View>
    <View style={{ gap: 9 }}><T k="h2">2. Have these ready</T>{papersFor(ix, r).map(p => <Row key={p.what}>{p.have ? <Check size={17} color={t.good} /> : <X size={17} color={t.soft} />}<Grow><T>{p.what}{p.have ? '' : ', not saved yet'}</T></Grow></Row>)}</View>
    {claim ? <View style={{ gap: 9 }}><T k="h2">3. Insurance Ombudsman</T><T>Free. You can go there if the insurer refuses your complaint or does not answer within a month, and for one year after that.{o && <T style={{ fontFamily: face[700] }}> {o.over ? `The year ended on ${fmtDate(o.until)}.` : o.open ? `You can go now, until ${fmtDate(o.until)}.` : `You can go from ${fmtDate(o.from)}, or sooner if they refuse.`}</T>}</T><Row><Btn title="Complain online" icon={ExternalLink} onPress={() => visit(HELP.ombudsman.site)} /></Row><T k="sub">The regulator’s helpline can also take the complaint:</T><Row wrap gap={16}><Call to={HELP.insurance.no} name="Bima Bharosa" /><Call to={HELP.insurance.other} name="Bima Bharosa" /><Link onPress={() => visit(HELP.insurance.site)}>Bima Bharosa online</Link></Row></View>
      : <View style={{ gap: 9 }}><T k="h2">3. National Consumer Helpline</T><T>Free, from {HELP.consumer.hours}. Tell them what happened and keep the number they give you.</T><Row wrap><Call to={HELP.consumer.no} button /><Btn title="Complain online" icon={ExternalLink} onPress={() => visit(HELP.consumer.site)} /></Row></View>}
    <T k="sub">Read on official pages, {fmtDate(COMPLAIN_CHECKED)}: {(claim ? [HELP.ombudsman, HELP.insurance] : [HELP.consumer]).map((h, i) => <T k="sub" key={h.source}>{i > 0 && ', '}<Link onPress={() => visit(h.source)}>{host(h.source)}</Link></T>)}. This is general information, not legal advice.</T></Sheet>
}
