import { Banknote, BookOpenCheck, Briefcase, CalendarHeart, Flame, Lightbulb, Target, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cgpa, funnel, kidsOf, programmePercent, sgpa } from '../shared/logic.ts'
import { buckets, examStats, fill, fromOf, goalStats, jobStats, mockStats, skillStats, spendStats, studiesStats, studyStats, syllabusStats, type Period } from '../shared/insights.ts'
import { Bars, Columns, Line, Progress } from './charts.tsx'
import { link, useApp, useIx, useToday } from './store.ts'
import { Card, Empty, fmtDate, fmtMinutes, fmtMoney, Head, plural, Seg, Status } from './ui.tsx'

type Fact = [label: string, value: ReactNode, sub?: ReactNode] | false | null | undefined | 0 | ''
const Facts = ({ of }: { of: Fact[] }) => <dl className="figures">{of.map(f => !f ? null : <div key={f[0]}><dt>{f[0]}</dt><dd>{f[1]}{f[2] && <small>{f[2]}</small>}</dd></div>)}</dl>
const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="inview"><h2>{title}</h2><div className="charts">{children}</div></section>
const pct = (a: number, b: number) => `${Math.round(a / b * 100)}%`, points = (n: number) => `${n > 0 ? '+' : ''}${n}`
/** Short amounts for the guide lines: ₹500, ₹2k, ₹1.5L. */
const tiny = (n: number) => n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)}Cr` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)}L` : n >= 1e3 ? `₹${+(n / 1e3).toFixed(1)}k` : `₹${n}`
const SPANS: [Period, string][] = [['30', '30 days'], ['90', '3 months'], ['365', '1 year'], ['all', 'All']]
const SAID: Record<Period, string> = { '30': 'in the last 30\u00a0days', '90': 'in the last 3\u00a0months', '365': 'in the last year', all: 'so far' }, EACH: Record<Period, string> = { '30': 'by day', '90': 'by week', '365': 'by month', all: 'over time' }

export function InsightsPage() {
  const ix = useIx(), { history, records } = useApp(), today = useToday(), [span, setSpan] = useState<Period>('90'), from = fromOf(span, today)
  const study = studyStats(ix, from, today), spend = spendStats(ix, from, today), mocks = mockStats(ix, from), plan = syllabusStats(ix, today), exams = examStats(ix, from), jobs = jobStats(ix, history, from), apps = funnel(ix, history).map(f => ({ label: f.stage, value: f.count })), skills = skillStats(ix), goals = goalStats(ix), learn = studiesStats(ix)
  const said = SAID[span], gaps = skills.filter(s => s.target > s.level), topDay = [...study.weekdays].sort((a, b) => b.value - a.value)[0]
  const change = study.before != null && study.before > 0 ? Math.round((study.total - study.before) / study.before * 100) : null

  // The few things worth knowing without reading a chart.
  const notes: [LucideIcon, ReactNode][] = []
  if (study.total && change !== null && Math.abs(change) >= 10) notes.push([change > 0 ? TrendingUp : TrendingDown, <>You studied {Math.abs(change)}% {change > 0 ? 'more' : 'less'} than in the {span === '365' ? 'year' : `${SPANS.find(s => s[0] === span)![1]}`} before.</>])
  if (study.run > 1) notes.push([Flame, <>You have studied {study.run} days in a row. Your longest run is {plural(study.best, 'day')}.</>])
  if (study.count > 4 && topDay.value) notes.push([CalendarHeart, <>{({ Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' } as Record<string, string>)[topDay.label]} is your strongest day, with {fmtMinutes(topDay.value)} on average.</>])
  for (const m of mocks.slice(0, 2)) if (m.change) notes.push([m.change > 0 ? TrendingUp : TrendingDown, <>{m.id ? `${m.title} mock scores` : 'Your mock scores'} went {m.change > 0 ? 'up' : 'down'} by {Math.abs(m.change)} points over {plural(m.ms.length, 'test')}, to {m.last}%.</>])
  if (mocks[0]?.weak[0]) notes.push([Target, <>{mocks[0].weak[0].label} is marked weak most often in your {mocks[0].id ? `${mocks[0].title} mocks` : 'mock tests'}.</>])
  const behind = plan.groups.flatMap(g => g.subjects.map(s => ({ ...s, of: g.id && g.title }))).filter(s => s.total > 1 && s.learnt < s.total).sort((a, b) => a.learnt / a.total - b.learnt / b.total)[0]
  if (behind) notes.push([BookOpenCheck, <>{behind.label} is the furthest behind{behind.of ? ` for ${behind.of}` : ''}: {behind.learnt} of {behind.total} topics learnt.</>])
  if (jobs.sent > 2) notes.push([Briefcase, <>{jobs.replied} of {plural(jobs.sent, 'application')} got a reply{jobs.wait !== null ? <>, after {plural(jobs.wait, 'day')} on average</> : ''}.</>])
  if (spend.kinds.length > 1) notes.push([Banknote, <>{spend.kinds[0].label} is your largest cost, {pct(spend.kinds[0].value, spend.total)} of what you spent {said}.</>])
  if (gaps[0]) notes.push([Lightbulb, <>{gaps[0].title} is {plural(gaps[0].target - gaps[0].level, 'level')} below your target.</>])

  const grades = learn.map(l => ({ ...l, pts: kidsOf(ix, l.p.id, 'term').map(t => ({ label: t.title as string, value: sgpa(ix, t)?.value })).filter((x): x is { label: string; value: number } => x.value != null), now: cgpa(ix, l.p), printed: programmePercent(ix, l.p) })).filter(l => l.pts.length || l.subjects.length || l.now || l.printed)
  const time = (p: Period, first: string) => buckets(p, today, first)
  if (!records.some(r => !r.deleted)) return <><Head title="Insights" /><Empty>Insights appear once you add exams, mock tests, results, study sessions, job applications or expenses.</Empty></>
  return <><Head title="Insights" sub="Worked out from your own records" /><Seg label="Period" value={span} options={SPANS} onPick={setSpan} />
    {notes.length > 0 && <Card title="What stands out"><ul className="notes">{notes.slice(0, 7).map(([I, t], i) => <li key={i}><I aria-hidden /><span>{t}</span></li>)}</ul></Card>}

    {study.first < today && <Part title="Study">
      <Card>{study.total ? <Columns title={`Study time ${EACH[span]}`} sub={`${fmtMinutes(study.total)} ${said}. Tap a bar to see its time.`} head={['When', 'Time']} unit="minutes" points={fill(time(span, study.first), study.items)} format={fmtMinutes} /> : <p className="sub">No study sessions {said}.</p>}</Card>
      <Card title="In numbers"><Facts of={[['Total', fmtMinutes(study.total), change !== null && <span className={change >= 0 ? 'up' : 'down'}>{points(change)}% on before</span>], ['Days studied', `${study.active} of ${study.days}`, study.days > 0 && pct(study.active, study.days)], ['Current run', plural(study.run, 'day'), `Longest ${plural(study.best, 'day')}`], ['Average session', fmtMinutes(study.average), `Longest ${fmtMinutes(study.long)}`], ['Average a day', fmtMinutes(Math.round(study.total / study.days))], study.focus !== null && ['Focus', study.focus, 'Average rating']]} /></Card>
      {study.by.length > 0 && <Card><Bars title="Where the time went" sub={said.replace(/^./, m => m.toUpperCase())} head={['Exam or course', 'Time']} unit="minutes" share points={study.by.slice(0, 8)} format={fmtMinutes} /></Card>}
      {study.count > 4 && <Card><Columns title="Your week" sub="Average time on each day of the week" head={['Day', 'Average']} unit="minutes" points={study.weekdays} format={fmtMinutes} /></Card>}
    </Part>}

    {(mocks.length > 0 || exams.rows.length > 0) && <Part title="Exams and mock tests">
      {mocks.map(m => <Card key={m.id}><Line title={`Mock scores: ${m.title}`} sub={`Percent of total marks, ${plural(m.ms.length, 'test')}`} max={100} head={['Date', 'Score']} points={m.ms.map((x, i) => ({ label: fmtDate(x.date).replace(/\s\d{4}$/, ''), long: fmtDate(x.date), value: m.pc[i], note: x.title }))} format={n => `${n}%`} />
        <Facts of={[['Best', `${m.best}%`], ['Average', `${m.average}%`], m.change !== null && ['Change', <span className={m.change >= 0 ? 'up' : 'down'}>{points(m.change)}</span>, 'First to latest'], m.accuracy.length > 0 && ['Accuracy', `${m.accuracy.at(-1)!.value}%`, 'Correct of attempted, latest']]} /></Card>)}
      {mocks.filter(m => m.weak.length > 0).map(m => <Card key={'w' + m.id}><Bars title={`Weak topics: ${m.title}`} sub="How often you marked them after a mock test" head={['Topic', 'Times']} unit="count" points={m.weak} /></Card>)}
      {exams.rows.length > 0 && <Card title="Exam results"><Facts of={[['Taken', exams.taken], ['Cleared', exams.cleared, exams.cleared + exams.failed > 0 && `${pct(exams.cleared, exams.cleared + exams.failed)} of results`], ['Not cleared', exams.failed], ['Awaiting result', exams.waiting], exams.missed && ['Absent', exams.missed]]} />
        <ul className="rows">{exams.rows.slice(0, 12).map((r, i) => <li key={i}><span className="grow"><a href={link('r/' + r.id)}><strong>{r.title}</strong></a> <small className="sub">{fmtDate(r.date)}{r.score ? `, ${r.score}` : ''}</small></span><Status s={r.status} /></li>)}</ul></Card>}
    </Part>}

    {plan.groups.length > 0 && <Part title="Syllabus and revision">
      <Card title="How far you are"><Progress rows={plan.groups.map(g => ({ key: g.id, label: g.id ? <a href={link('r/' + g.id)}>{g.title}</a> : g.title, total: g.total, learnt: g.learnt, learning: g.learning }))} /><p className="sub">Solid is learnt, lighter is being learnt.</p></Card>
      {plan.groups.filter(g => g.subjects.length > 1).slice(0, 3).map(g => <Card key={g.id} title={`${g.title} by subject`}><Progress rows={g.subjects.map(s => ({ key: s.label, ...s }))} /></Card>)}
      {plan.due.some(d => d.value) && <Card><Columns title="Revision in the next 7 days" sub="Topics due on each day" head={['Day', 'Topics']} unit="count" points={plan.due} format={n => plural(n, 'topic')} short={String} /></Card>}
    </Part>}

    {grades.length > 0 && <Part title="Education">{grades.map(({ p, pts, now, printed, subjects, points: gp, backlogs: owed }) => <Card key={p.id} title={pts.length > 1 ? undefined : p.title}>
      {pts.length > 1 && <Line title={`SGPA: ${p.title}`} max={p.cgpa_scale ?? 10} head={['Term', 'SGPA']} points={pts} />}
      <Facts of={[now && ['CGPA', now.value, p.cgpa_scale && `Out of ${p.cgpa_scale}`], printed && ['Percentage', `${printed.value}%`], pts.length > 1 && ['Best term', Math.max(...pts.map(x => x.value)), pts.reduce((a, b) => b.value > a.value ? b : a).label], subjects.length > 0 && ['Backlogs', owed]]} />
      {subjects.length > 3 && <Bars title="Strongest and weakest subjects" sub={gp ? 'Grade points' : 'Percent of marks'} head={['Subject', gp ? 'Grade point' : 'Marks']} points={subjects.length > 8 ? [...subjects.slice(0, 4), ...subjects.slice(-4)] : subjects} format={n => gp ? String(n) : `${n}%`} />}</Card>)}</Part>}

    {apps.some(a => a.value) && <Part title="Job search">
      <Card><Bars title="How far applications got" sub="All time. How many reached at least this stage" head={['Stage', 'Applications']} unit="count" points={apps.map((a, i) => ({ ...a, note: i && apps[i - 1].value ? `${pct(a.value, apps[i - 1].value)} of the stage before` : undefined }))} /></Card>
      <Card title="In numbers"><Facts of={[['Sent', jobs.sent, said], ['In play now', jobs.open], jobs.sent > 0 && ['Got a reply', pct(jobs.replied, jobs.sent), `${jobs.replied} of ${jobs.sent}`], jobs.wait !== null && ['Time to a reply', plural(jobs.wait, 'day'), 'On average'], jobs.interviews > 0 && ['Interview rounds', jobs.interviews, jobs.judged > 0 && `${jobs.passed} of ${jobs.judged} passed`]]} /></Card>
      {jobs.sent > 1 && <Card><Columns title={`Applications sent ${EACH[span]}`} head={['When', 'Applications']} unit="count" points={fill(time(span, jobs.items.map(x => x.date).sort()[0]), jobs.items)} format={n => plural(n, 'application')} short={String} /></Card>}
      {jobs.sources.length > 1 && <Card><Bars title="Where you applied" sub="And how many replied" head={['Source', 'Applications']} unit="count" points={jobs.sources.map(s => ({ label: s.label, value: s.value, note: s.replied ? `${plural(s.replied, 'reply', 'replies')}` : 'No reply yet' }))} /></Card>}
      {jobs.offers.length > 0 && <Card><Bars title="Offers compared" sub="Yearly pay" head={['Offer', 'Pay']} points={jobs.offers} format={fmtMoney} short={tiny} /></Card>}
    </Part>}

    {spend.first <= today && spend.year + spend.total > 0 && <Part title="Spending">
      <Card title="In numbers"><Facts of={[['Spent', fmtMoney(spend.total), said], [`This financial year`, fmtMoney(spend.year), spend.fy], spend.count > 0 && ['Payments', spend.count, `Largest ${fmtMoney(spend.largest)}`], spend.back > 0 && ['To get back', fmtMoney(spend.back), 'Claimable or claimed']]} /></Card>
      {spend.kinds.length > 0 && <Card><Bars title="What it went on" sub={said.replace(/^./, m => m.toUpperCase())} head={['Type', 'Amount']} share points={spend.kinds} format={fmtMoney} short={tiny} /></Card>}
      {spend.count > 1 && <Card><Columns title={`Spending ${EACH[span]}`} sub="Tap a bar to see its amount" head={['When', 'Amount']} points={fill(time(span, spend.first), spend.items)} format={fmtMoney} short={tiny} /></Card>}
      {spend.of.length > 1 && <Card><Bars title="What it was for" head={['Record', 'Amount']} share points={spend.of.slice(0, 8)} format={fmtMoney} short={tiny} /></Card>}
    </Part>}

    {(skills.length > 0 || goals.some(g => g.value)) && <Part title="Skills and goals">
      {skills.length > 0 && <Card><Bars title="Skill levels" sub="From 1, learning it, to 5, recognised authority" head={['Skill', 'Level']} unit="count" points={skills.slice(0, 12).map(s => ({ label: s.title, value: s.level, note: s.target > s.level ? `Target ${s.target}` : undefined }))} /></Card>}
      {goals.some(g => g.value) && <Card title="Goals"><Facts of={goals.map(g => [g.label, g.value] as [string, number])} /></Card>}
    </Part>}
    {!study.total && !mocks.length && !exams.rows.length && !spend.total && !jobs.sent && span !== 'all' && <Card><p>Little was recorded {said}. <button type="button" className="linky" onClick={() => setSpan('all')}>Show everything</button></p></Card>}</>
}
