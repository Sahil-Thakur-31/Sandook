// Runs Gharbook on made-up sample data in data-demo/, on its own port, so it never touches your records.
import { rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strToU8 } from 'fflate'
import { addDays, iso } from '../shared/logic.ts'
import { SKILL_LEVELS as LEVELS, type RecordType } from '../shared/schema.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), dir = join(root, 'data-demo')
process.env.GHARBOOK_DATA = dir; process.env.GHARBOOK_PORT ??= '4710'
if (!process.argv.includes('--empty') && !process.argv.includes('--keep')) seed(await fresh())
else if (process.argv.includes('--empty')) (await fresh()).close()
await import('../server/main.ts')

async function fresh() { rmSync(dir, { recursive: true, force: true }); const { Store } = await import('../server/store.ts'); return new Store(dir) }
function seed(s: Awaited<ReturnType<typeof fresh>>) {
  const T = iso(new Date()), d = (n: number) => addDays(T, n), y = +T.slice(0, 4)
  const add = (type: RecordType, data: object, parent?: string) => s.batch([{ op: 'create', type, data: data as any, parent }]).records[0].id
  const doc = (title: string, kind: string | undefined, links: string[] = [], data: object = {}) => { const id = s.addFile(pdf(title), `${title}.pdf`, { title, kind, links }).id; if (Object.keys(data).length) s.batch([{ op: 'update', id, data: data as any }]); return id }
  s.setSettings({ profile: { name: 'Asha R Kumar', dob: '2003-08-14', headline: 'Software developer', email: 'asha@example.com', phone: '98765 43210', city: 'Pune', region: 'Maharashtra', languages: ['English', 'Hindi', 'Marathi'], links: [{ network: 'GitHub', url: 'https://github.com/example' }] } })
  const sk = Object.fromEntries([['Python', 'Languages', 3, 4], ['SQL', 'Languages', 3, 4], ['React', 'Frontend', 2, 3], ['Docker', 'Tools', 1, 3], ['Data structures', 'Fundamentals', 3, 4]].map(([n, c, l, t]) => [n, add('skill', { title: n, category: c, level: LEVELS[+l - 1], target: LEVELS[+t - 1] })]))
  const gate = add('exam', { title: 'GATE', session: `${y + 1}`, body: 'IIT Madras', kind: 'Entrance', status: 'Admit card out', application_no: 'G271X04518', papers: 'CS', fee: 2000, fee_paid: true, applied_on: d(-90), category: 'General' })
  const g1 = add('stage', { title: 'CS paper', order: 1, status: 'Upcoming', date: d(8), roll_no: 'CS27S51104518', reporting_time: '07:30', gate_close: '09:00', start_time: '09:30', centre: 'iON Digital Zone, Wagholi', city: 'Pune' }, gate)
  add('keydate', { title: 'Response sheet / answer key', date: d(20), tentative: true }, gate); add('keydate', { title: 'Result', date: d(48) }, gate); add('keydate', { title: 'Application closes', date: d(-80), done: true }, gate); add('keydate', { title: 'Objection deadline' }, gate)
  const ssc = add('exam', { title: 'SSC CGL', session: `${y}`, body: 'SSC', kind: 'Recruitment', status: 'Appeared', application_no: '11002233445', fee: 100, fee_paid: true, applied_on: d(-190) })
  const t1 = add('stage', { title: 'Tier I', order: 1, status: 'Cleared', date: d(-110), roll_no: '7203001122', centre: 'Pune', marks: 148.5, max_marks: 200, normalised: 151.23, cutoff: 136.4, counts: 'Qualifying only' }, ssc)
  for (const [n, m] of [['Reasoning', 42], ['General awareness', 28.5], ['Quantitative aptitude', 38], ['English', 40]]) add('score', { title: n, marks: m, max_marks: 50 }, t1)
  add('stage', { title: 'Tier II', order: 2, status: 'Appeared', date: d(-25), roll_no: '7203001122' }, ssc); add('stage', { title: 'Document verification', order: 3, status: 'Upcoming' }, ssc)
  const cat = add('exam', { title: 'CAT', session: `${y}`, body: 'IIMs', kind: 'Entrance', status: 'Qualified', application_no: '6204417', valid_until: `${y + 1}-12-31`, fee: 2600, fee_paid: true })
  add('stage', { title: 'CAT', status: 'Cleared', date: d(-29), roll_no: '6204417', scaled: 98.4, percentile: 97.62 }, cat)
  add('admission', { title: 'SPJIMR Mumbai', course: 'PGDM', status: 'Shortlisted', exam: cat, respond_by: d(12), annual_cost: 1200000 })
  doc('GATE admit card', 'Admit card', [g1], { number: 'CS27S51104518' }); doc('CAT scorecard', 'Scorecard / result', [cat]); doc('Class X certificate', 'Class X certificate', [], { name_printed: 'ASHA R KUMAR', dob_printed: '2003-08-14', issuer: 'CBSE' }); doc('PAN card', 'PAN', [], { number: 'ABCDE1234F', name_printed: 'ASHA KUMAR', original_at: 'Blue folder' }); doc('scan0042', undefined)
  for (const [i, m] of [41, 46.33, 44, 52.67, 57, 61.33].entries()) add('mock', { title: `Full test ${i + 1}`, exam: gate, date: d(-60 + i * 10), marks: m, max_marks: 100, attempted: 52 + i, correct: 34 + i * 2 })
  const top = [['Algorithms', 'Graph traversal', 'Learnt'], ['Algorithms', 'Dynamic programming', 'Learning'], ['Algorithms', 'Greedy methods', 'Not started'], ['Operating systems', 'Process scheduling', 'Learnt'], ['Operating systems', 'Deadlocks', 'Learnt'], ['Databases', 'Normal forms', 'Not started']]
  top.forEach(([subject, title, status], i) => add('topic', { subject, title, status, exam: gate, weight: i % 2 ? 'Medium' : 'High', ...(status === 'Learnt' ? { ease: 2.5, reps: 2, interval: 6, due: d(i === 5 ? 3 : -i + 1) } : {}), ...(i === 4 ? { prompt: 'Name the four conditions. How does the banker\'s algorithm avoid them?', notes: 'Mutual exclusion, hold and wait, no preemption, circular wait.' } : {}) }))
  const bt = add('programme', { title: 'B.Tech', area: 'Computer Science', level: 'Bachelor', institution: 'Example Institute of Technology', board: 'Pune University', start: `${y - 4}-08`, end: `${y}-06`, status: 'Completed', cgpa_scale: 10, roll_no: '20CS1042', skills: [sk['Data structures']] })
  const names = [['Mathematics I', 4], ['Physics', 4], ['Programming in C', 3], ['Engineering drawing', 2], ['Data structures', 4], ['Discrete mathematics', 4], ['Digital logic', 3], ['Economics', 2]] as const
  for (let t = 0; t < 4; t++) { const id = add('term', { title: `Semester ${t + 1}`, order: t + 1, exam_month: `${y - 4 + Math.floor((t + 1) / 2)}-${t % 2 ? '06' : '12'}` }, bt); names.slice((t % 2) * 4, (t % 2) * 4 + 4).forEach(([n, c], i) => { const gp = 7 + ((t + i) % 4); add('subject', { title: n, code: `CS${t + 1}0${i + 1}`, credits: c, internal: 24 + i, external: 40 + t * 3 + i, max_marks: 100, grade_point: gp, grade: ['B+', 'A', 'A+', 'O'][gp - 7], status: 'Passed' }, id) }) }
  add('programme', { title: 'Class XII', level: 'Class XII', institution: 'Example Public School', board: 'CBSE', end: `${y - 4}-05`, status: 'Completed', percentage: 91.4 })
  const book = add('course', { title: 'Designing Data-Intensive Applications', kind: 'Book', provider: 'Martin Kleppmann', status: 'Active', done: 7, total: 12, unit: 'chapters' }); add('course', { title: 'Python for data analysis', kind: 'Course', provider: 'NPTEL', status: 'Completed', finished: d(-200), skills: [sk.Python] })
  add('certification', { title: 'AWS Certified Cloud Practitioner', issuer: 'Amazon Web Services', status: 'Earned', issued: d(-1040), expires: d(55), credential_id: 'AWS-7Q2K-11F', renewal: 'Retake the exam or use the maintenance route.' })
  for (let i = 0; i < 30; i++) add('session', { title: i % 3 ? 'GATE revision' : 'Reading', date: d(-i * 2.6 | 0), minutes: 40 + ((i * 37) % 80), ...(i % 3 ? { exam: gate } : { course: book }) })
  const goal = add('goal', { title: 'GATE score above 700', status: 'Active', due: d(48), why: 'Opens M.Tech at the older IITs.' }); add('result', { title: 'Full mock tests', start: 0, current: 6, target: 15, unit: 'tests' }, goal)
  const job = add('job', { title: 'Software Engineering Intern', company: 'Northwind Labs', kind: 'Internship', start: `${y}-01-05`, end: `${y}-06-30`, location: 'Pune', summary: 'Backend work on the billing service.', highlights: ['Cut invoice generation from 40 minutes to 6 by batching database writes', 'Wrote 60 tests for the tax rules'], skills: [sk.Python, sk.SQL], reason: 'Internship ended' })
  add('pay', { title: 'Stipend', from: `${y}-01-05`, in_hand: 25000 }, job)
  const ap = add('application', { title: 'Backend Engineer', company: 'Contoso', status: 'Interviewing', applied_on: d(-18), location: 'Bengaluru', next_action: 'Prepare system design', next_date: d(2), source: 'Referral', skills: [sk.Python] })
  add('interview', { title: 'Technical round 1', kind: 'Technical', when: `${d(3)}T15:00`, result: 'Scheduled' }, ap); add('interview', { title: 'Online test', kind: 'Coding', when: `${d(-7)}T10:00`, result: 'Passed', questions: 'Two graph problems, one SQL query' }, ap)
  add('application', { title: 'Data Analyst', company: 'Fabrikam', status: 'Applied', applied_on: d(-30) }); add('application', { title: 'Platform Engineer', company: 'Adventure Works', status: 'Wishlist', deadline: d(6) }); add('application', { title: 'Graduate Trainee', company: 'Tailspin', status: 'Rejected', applied_on: d(-70) })
  const of = add('application', { title: 'Junior Developer', company: 'Wingtip', status: 'Offer', applied_on: d(-45) }); add('offer', { title: 'Junior Developer', status: 'Received', ctc: 850000, fixed: 720000, variable: 80000, bonus: 50000, respond_by: d(5), notice_days: 60, bond_months: 12, bond_amount: 100000 }, of)
  add('project', { title: 'Mess menu planner', kind: 'Academic', status: 'Completed', role: 'Backend and database', start: `${y - 1}-08`, end: `${y - 1}-11`, summary: 'Plans hostel menus and cut food waste.', highlights: ['Used by 340 students for one semester'], skills: [sk.Python, sk.React], repo: 'https://github.com/example/mess' })
  add('achievement', { title: 'Smart India Hackathon', kind: 'Hackathon', position: 'Finalist', organiser: 'Ministry of Education', date: `${y - 1}-12-19`, skills: [sk.React] }); add('journal', { title: 'Fixed duplicate invoices', date: `${y}-05-12`, impact: 'Stopped about 30 support tickets a week', job })
  add('pack', { title: 'SSC document verification', needed_by: d(40), exam: ssc, items: ['Call letter', 'Class X certificate', 'Degree certificate', 'PAN', 'Photo', 'Admit card'] })
  add('expense', { title: 'GATE test series', amount: 1499, date: d(-120), kind: 'Course', links: [gate] }); add('expense', { title: 'Travel to Tier II centre', amount: 640, date: d(-25), kind: 'Travel', links: [ssc] })
  add('resume', { title: 'Backend roles', headline: 'Backend developer', summary: 'Computer science graduate with internship experience in Python and SQL services.' })
  s.close()
}
function pdf(text: string) { const c = `BT /F1 22 Tf 60 740 Td (${text.replace(/[()\\]/g, '')}) Tj 0 -34 Td /F1 12 Tf (Sample file made for the Gharbook demo) Tj ET`, o = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${c.length}>>stream\n${c}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']; let out = '%PDF-1.4\n'; const at = o.map((x, i) => { const p = out.length; out += `${i + 1} 0 obj${x}endobj\n`; return p }), x = out.length; out += `xref\n0 6\n0000000000 65535 f \n${at.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`; return strToU8(out) }
