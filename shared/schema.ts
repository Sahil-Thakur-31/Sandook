// Every module is defined here once. Forms, lists, validation, search and the calendar read this file.

export type FieldType =
  | 'text' | 'long' | 'number' | 'money' | 'date' | 'month' | 'time' | 'datetime'
  | 'select' | 'list' | 'lines' | 'bool' | 'url' | 'ref' | 'refs'

export type Field = {
  key: string
  label: string
  type: FieldType
  options?: readonly string[]
  /** Target record type for ref / refs. Omitted on refs = any record. */
  to?: RecordType
  required?: boolean
  hint?: string
  /** Identifier such as a policy number: shown in a fixed-width face, with a copy button. */
  id?: boolean
  /** A phone number: shown with a button that calls it. */
  tel?: boolean
  /** Shown before "More details" is opened. */
  quick?: boolean
  /** Puts this date on the calendar under this label. */
  cal?: string
  /** Heading the field sits under in the full form. */
  group?: string
  /** Kept by the app itself, so no form shows it. */
  hidden?: boolean
  min?: number
  max?: number
}

export type Rec = { id: string; type: RecordType; parent: string | null; created: string; updated: string; deleted: string | null } & Record<string, any>

/** One change to the records. A batch of them is applied together or not at all. */
export type Op =
  | { op: 'create'; type: RecordType; id?: string; parent?: string | null; data: Record<string, unknown> }
  | { op: 'update'; id: string; data: Record<string, unknown> }
  | { op: 'delete' | 'restore' | 'purge'; id: string }

export const GROUPS = ['Home', 'Money', 'People', 'Vault'] as const
export type Module = {
  label: string
  plural: string
  group: typeof GROUPS[number] | 'Child'
  /** Set on records that only exist inside another record. */
  parents?: readonly RecordType[]
  titleKey: string
  subtitle?: readonly string[]
  statusKey?: string
  dateKey?: string
  /** Document types that normally belong to this record: shown as slots to fill. */
  slots?: readonly string[]
  /** New records start marked "Only me". */
  private?: boolean
  empty?: string
  fields: Field[]
}

export type RecordType =
  | 'thing' | 'vehicle' | 'service'
  | 'bill' | 'payment' | 'policy' | 'claim' | 'account'
  | 'person' | 'health' | 'medicine' | 'contact' | 'helper' | 'absence' | 'wage'
  | 'document'

type Opts = Partial<Omit<Field, 'key' | 'label' | 'type'>>
const f = (type: FieldType) => (key: string, label: string, o: Opts = {}): Field => ({ key, label, type, ...o })
const text = f('text'), long = f('long'), num = f('number'), money = f('money'), date = f('date'), bool = f('bool'), url = f('url'), list = f('list')
const select = (key: string, label: string, options: readonly string[], o: Opts = {}): Field => ({ key, label, type: 'select', options, ...o })
const ref = (key: string, label: string, to: RecordType, o: Opts = {}): Field => ({ key, label, type: 'ref', to, ...o })
const refs = (key: string, label: string, to?: RecordType, o: Opts = {}): Field => ({ key, label, type: 'refs', to, ...o })
const notes = long('notes', 'Notes')
/** Never leaves this device: left out of every share file. */
const onlyMe = bool('only_me', 'Only me', { hint: 'Never put in a share file, with everything inside it' })

export const DOC_GROUPS: Record<string, readonly string[]> = {
  Home: ['Bill / invoice', 'Warranty card', 'Extended warranty', 'User manual', 'Service receipt', 'Photo'],
  Vehicle: ['Registration certificate (RC)', 'PUC certificate', 'Vehicle insurance', 'Road tax receipt', 'Fitness certificate'],
  Money: ['Utility bill', 'Payment receipt', 'Rent agreement', 'Property paper', 'Property tax receipt', 'Loan paper', 'Bank paper', 'Deposit receipt', 'Will', 'Income tax return', 'Fee receipt'],
  Insurance: ['Policy document', 'Insurance card', 'Premium receipt', 'Claim paper'],
  Health: ['Prescription', 'Test report', 'Discharge summary', 'Medical bill', 'Vaccination certificate'],
  Identity: ['Aadhaar', 'PAN', 'Passport', 'Driving licence', 'Voter ID', 'Birth certificate', 'Marriage certificate', 'Ration card', 'School or college certificate'],
  Other: ['Other'],
}
export const DOC_TYPES = Object.values(DOC_GROUPS).flat()

/** How often something comes round. shared/repeat.ts knows what each one means. */
export const REPEATS = ['Every week', 'Every 2 weeks', 'Every month', 'Every 2 months', 'Every 3 months', 'Every 6 months', 'Every year', 'Every 2 years', 'Every 3 years', 'Every 5 years', 'One time'] as const
export const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const
export const CONTACT_KINDS = ['Plumber', 'Electrician', 'Carpenter', 'Painter', 'Appliance repair', 'Mechanic', 'Service centre', 'Doctor', 'Hospital', 'Chemist', 'Ambulance', 'Insurance agent', 'Shop', 'Landlord', 'Society office', 'School', 'Household help', 'Neighbour', 'Relative', 'Other'] as const
export const ACCOUNT_KINDS = ['Savings account', 'Current account', 'Fixed deposit', 'Recurring deposit', 'Post office savings', 'PPF', 'EPF', 'NPS', 'Mutual funds', 'Shares / demat', 'Bonds', 'Locker', 'Loan', 'Credit card', 'Other'] as const
/** Money that is owed rather than owned. */
export const OWED: readonly string[] = ['Loan', 'Credit card']
/** Kinds that are not asked for a nominee. */
export const NO_NOMINEE: readonly string[] = [...OWED, 'Other']
export const CLAIM_STATUS = ['Getting papers', 'Filed', 'More papers asked', 'Approved', 'Paid', 'Paid in part', 'Refused', 'Withdrawn'] as const
export const CLAIM_CLOSED: readonly string[] = ['Paid', 'Paid in part', 'Refused', 'Withdrawn']
/** Records in one of these states raise no alerts, and lists show them last. */
export const OVER: readonly string[] = ['Sold', 'Given away', 'Thrown away', 'Stopped', 'Lapsed', 'Ended', 'Closed', ...CLAIM_CLOSED]

export const MODULES: Record<RecordType, Module> = {
  // Home --------------------------------------------------------------------------------------
  thing: {
    label: 'Thing', plural: 'Things', group: 'Home', titleKey: 'title', subtitle: ['brand', 'model', 'room'], statusKey: 'status', dateKey: 'bought_on',
    slots: ['Bill / invoice', 'Warranty card', 'User manual'],
    empty: 'Add what you would call someone to repair: fridge, phone, purifier, geyser. A photo of the bill is enough to start.',
    fields: [
      text('title', 'What is it', { required: true, quick: true, hint: 'For example Fridge' }),
      text('brand', 'Brand', { quick: true }), date('bought_on', 'Bought on', { quick: true }), money('price', 'Price', { quick: true }),
      date('warranty', 'Warranty until', { cal: 'Warranty ends', quick: true }), text('room', 'Room', { quick: true }),
      select('kind', 'Type', ['Kitchen', 'Cooling and heating', 'Cleaning and water', 'TV and sound', 'Phone or computer', 'Furniture', 'Tools', 'Other']),
      text('model', 'Model', { id: true }), text('serial', 'Serial number', { id: true, hint: 'IMEI for a phone' }), text('shop', 'Bought from'), ref('seller', 'Seller', 'contact'),
      select('status', 'Status', ['In use', 'Put away', 'Sold', 'Given away', 'Thrown away']),
      date('ext_warranty', 'Extended warranty until', { cal: 'Extended warranty ends', group: 'Warranty' }), text('care_phone', 'Customer care', { tel: true, group: 'Warranty' }), long('covers', 'What the warranty covers', { group: 'Warranty' }),
      select('service_every', 'Service it', REPEATS, { group: 'Servicing', hint: 'Counted from the day it was last done' }), date('service_due', 'Next service due', { cal: 'Service due', group: 'Servicing' }), ref('service_by', 'Usually serviced by', 'contact', { group: 'Servicing' }),
      notes, onlyMe,
    ],
  },
  vehicle: {
    label: 'Vehicle', plural: 'Vehicles', group: 'Home', titleKey: 'title', subtitle: ['reg_no', 'fuel'], statusKey: 'status', dateKey: 'bought_on',
    slots: ['Registration certificate (RC)', 'Vehicle insurance', 'PUC certificate'],
    empty: 'Add a car, scooter or cycle to keep its papers, expiry dates and service history together.',
    fields: [
      text('title', 'Name', { required: true, quick: true, hint: 'For example Swift, or Dad\'s scooter' }), text('reg_no', 'Registration number', { id: true, quick: true }),
      date('insurance_until', 'Insurance until', { cal: 'Vehicle insurance ends', quick: true, hint: 'Leave empty if you add the policy itself under Money' }), date('puc_until', 'PUC until', { cal: 'PUC ends', quick: true }),
      num('odometer', 'Odometer (km)', { min: 0, quick: true }), date('odometer_on', 'Reading taken on', { quick: true }),
      text('make', 'Make and model'), select('fuel', 'Fuel', ['Petrol', 'Diesel', 'CNG', 'Electric', 'Hybrid', 'LPG', 'None']), date('bought_on', 'Bought on'), money('price', 'Price'), text('shop', 'Bought from'),
      select('status', 'Status', ['In use', 'Sold']), text('chassis_no', 'Chassis number', { id: true }), text('engine_no', 'Engine number', { id: true }),
      date('rc_until', 'Registration valid until', { cal: 'Registration ends', group: 'Papers' }), date('tax_until', 'Road tax paid until', { cal: 'Road tax ends', group: 'Papers' }), date('fitness_until', 'Fitness valid until', { cal: 'Fitness ends', group: 'Papers' }), date('warranty', 'Warranty until', { cal: 'Warranty ends', group: 'Papers' }),
      select('service_every', 'Service it', REPEATS, { group: 'Servicing', hint: 'Counted from the day it was last done' }), date('service_due', 'Next service due', { cal: 'Service due', group: 'Servicing' }),
      num('service_km', 'Or after this many km', { min: 1, group: 'Servicing' }), num('service_due_km', 'Next service at (km)', { min: 0, group: 'Servicing' }), ref('service_by', 'Usually serviced by', 'contact', { group: 'Servicing' }),
      notes, onlyMe,
    ],
  },
  service: {
    label: 'Service or repair', plural: 'Services and repairs', group: 'Child', parents: ['thing', 'vehicle'], titleKey: 'title', subtitle: ['date', 'by'], dateKey: 'date', slots: ['Service receipt'],
    fields: [
      text('title', 'What was done', { required: true, quick: true }), date('date', 'Date', { cal: 'Serviced', quick: true }), money('cost', 'Cost', { quick: true }), ref('by', 'Done by', 'contact', { quick: true }),
      num('odometer', 'Odometer (km)', { min: 0, quick: true }), select('kind', 'Type', ['Service', 'Repair', 'Part changed', 'Installation', 'Inspection']), bool('free', 'Free under warranty'), date('good_until', 'Repair guaranteed until', { cal: 'Repair guarantee ends' }), notes,
      date('covers', 'Was due on', { hidden: true }), num('covers_km', 'Was due at', { hidden: true }),
    ],
  },
  // Money -------------------------------------------------------------------------------------
  bill: {
    label: 'Bill', plural: 'Bills', group: 'Money', titleKey: 'title', subtitle: ['kind', 'every'], statusKey: 'status', dateKey: 'next_due',
    slots: ['Utility bill', 'Rent agreement'],
    empty: 'Add anything that has to be paid again: electricity, rent, school fees, internet, a subscription.',
    fields: [
      text('title', 'Bill', { required: true, quick: true, hint: 'For example Electricity' }), date('next_due', 'Next due', { cal: 'Bill due', quick: true }), select('every', 'Repeats', REPEATS, { quick: true }),
      money('amount', 'Usual amount', { quick: true }), bool('varies', 'Amount changes each time', { quick: true, hint: 'You are asked for it when you mark it paid' }), bool('auto_pay', 'Paid automatically', { quick: true }),
      select('kind', 'Type', ['Electricity', 'Water', 'Gas', 'Internet', 'Mobile', 'TV', 'Rent', 'Society maintenance', 'School or tuition', 'Loan EMI', 'Credit card', 'Subscription', 'Property tax', 'Household help', 'Other']),
      text('consumer_no', 'Consumer or account number', { id: true }), text('company', 'Company'), text('care_phone', 'Customer care', { tel: true }), url('website', 'Where to pay'), ref('paid_from', 'Paid from', 'account', { hint: 'The account or card the money leaves' }), refs('for', 'For', undefined, { hint: 'The home, vehicle or person it is for' }),
      num('remind_days', 'Remind me this many days before', { min: 0, max: 90, hint: '5 if left empty' }), date('first_due', 'First due date', { hint: 'Keeps the day of the month: a bill due on the 31st goes back to the 31st after a short month' }), select('status', 'Status', ['Active', 'Stopped']),
      notes, onlyMe,
    ],
  },
  payment: {
    label: 'Payment', plural: 'Payments', group: 'Child', parents: ['bill', 'policy'], titleKey: 'title', subtitle: ['date'], dateKey: 'date', slots: ['Payment receipt'],
    fields: [
      text('title', 'For', { required: true, quick: true, hint: 'For example December 2026' }), money('amount', 'Amount', { quick: true }), date('date', 'Paid on', { cal: 'Paid', quick: true }), text('reference', 'Reference', { id: true, quick: true }),
      select('how', 'Paid by', ['UPI', 'Card', 'Net banking', 'Cash', 'Cheque', 'Auto-pay', 'Other']), notes,
      date('covers', 'Was due on', { hidden: true }),
    ],
  },
  policy: {
    label: 'Policy', plural: 'Policies', group: 'Money', titleKey: 'title', subtitle: ['insurer', 'kind'], statusKey: 'status', dateKey: 'next_due',
    slots: ['Policy document', 'Insurance card', 'Premium receipt'],
    empty: 'Add health, life, vehicle and home insurance, so the policy number and claim phone are there when they are needed.',
    fields: [
      text('title', 'Policy', { required: true, quick: true, hint: 'For example Family health cover' }), select('kind', 'Type', ['Health', 'Life', 'Vehicle', 'Home', 'Accident', 'Travel', 'Other'], { quick: true }), text('insurer', 'Insurer', { quick: true }), text('policy_no', 'Policy number', { id: true, quick: true }),
      date('next_due', 'Renewal or next premium due', { cal: 'Premium or renewal due', quick: true }), select('every', 'Repeats', REPEATS, { quick: true }), text('claim_phone', 'Claim phone', { tel: true, quick: true }), refs('for', 'Who or what is covered', undefined, { quick: true }),
      money('amount', 'Premium'), bool('varies', 'Premium changes each time'), bool('auto_pay', 'Paid automatically'), money('sum_insured', 'Sum insured'), date('start', 'Started on'), date('cover_until', 'Cover ends on', { cal: 'Cover ends', hint: 'The last day of the whole policy, such as a life policy\'s maturity' }),
      ref('agent', 'Agent', 'contact'), text('nominee', 'Nominee'), ref('paid_from', 'Paid from', 'account', { hint: 'The account or card the money leaves' }), text('tpa', 'Claims handled by (TPA)'), url('website', 'Website'),
      num('remind_days', 'Remind me this many days before', { min: 0, max: 120, hint: '30 if left empty' }), date('first_due', 'First due date', { hint: 'Keeps the day of the month' }), select('status', 'Status', ['Active', 'Lapsed', 'Ended']),
      long('covers', 'What it covers and leaves out'), notes, onlyMe,
    ],
  },
  claim: {
    label: 'Claim', plural: 'Claims', group: 'Child', parents: ['policy'], titleKey: 'title', subtitle: ['claim_no', 'filed_on'], statusKey: 'status', dateKey: 'filed_on', slots: ['Claim paper', 'Medical bill', 'Discharge summary'],
    fields: [
      text('title', 'What happened', { required: true, quick: true }), select('status', 'Status', CLAIM_STATUS, { quick: true }), text('claim_no', 'Claim number', { id: true, quick: true }), date('filed_on', 'Filed on', { quick: true }),
      money('asked', 'Amount asked', { quick: true }), money('received', 'Amount received', { quick: true }), date('received_on', 'Received on'), date('follow_up', 'Follow up on', { cal: 'Claim follow-up', quick: true }),
      ref('person', 'Person', 'person'), ref('contact', 'Contact', 'contact'), long('reason', 'If refused or cut, why'),
      date('complained_on', 'Complained to the insurer on', { group: 'If you disagree', hint: 'The insurer has a month to answer. Gharbook then says when the ombudsman can be asked' }), text('complaint_no', 'Complaint number', { id: true, group: 'If you disagree' }), date('answered_on', 'Insurer refused the complaint on', { group: 'If you disagree', hint: 'Leave empty if there was no answer' }), notes, onlyMe,
    ],
  },
  account: {
    label: 'Account', plural: 'Accounts', group: 'Money', titleKey: 'title', subtitle: ['kind', 'company'], statusKey: 'status', dateKey: 'matures', slots: ['Bank paper', 'Deposit receipt', 'Loan paper'],
    empty: 'Add bank accounts, deposits, PF, investments and loans, with the nominee and where the papers are. Your family could then find them. Never write a PIN or password here.',
    fields: [
      text('title', 'Account', { required: true, quick: true, hint: 'For example Salary account' }), select('kind', 'Type', ACCOUNT_KINDS, { quick: true }), text('company', 'Bank or company', { quick: true }), ref('holder', 'Whose is it', 'person', { quick: true }),
      text('number', 'Account number', { id: true, quick: true, hint: 'The last 4 digits are enough to find it' }), text('nominee', 'Nominee', { quick: true, hint: 'As registered with the bank or company' }), text('papers_at', 'Where the papers are', { quick: true, hint: 'For example Blue file, bedroom cupboard' }), date('matures', 'Matures or ends on', { cal: 'Matures', quick: true }),
      money('amount', 'Amount', { hint: 'Roughly. Leave empty if you prefer' }), text('joint', 'Joint holder'), text('branch', 'Branch'), text('care_phone', 'Customer care', { tel: true }), ref('contact', 'Who can help', 'contact'), url('website', 'Website'), select('status', 'Status', ['Active', 'Closed']),
      long('notes', 'Notes', { hint: 'Never write a PIN, password or CVV here' }), onlyMe,
    ],
  },
  // People ------------------------------------------------------------------------------------
  person: {
    label: 'Person', plural: 'Family', group: 'People', titleKey: 'title', subtitle: ['relation', 'blood'], slots: ['Aadhaar', 'PAN', 'Passport'],
    empty: 'Add the people at home. Blood group, allergies and emergency contacts go on the emergency page.',
    fields: [
      text('title', 'Name', { required: true, quick: true }), select('relation', 'Relation', ['Me', 'Husband', 'Wife', 'Partner', 'Father', 'Mother', 'Son', 'Daughter', 'Brother', 'Sister', 'Grandfather', 'Grandmother', 'Grandchild', 'Other'], { quick: true }),
      date('dob', 'Date of birth', { quick: true }), select('blood', 'Blood group', BLOOD, { quick: true }), text('allergies', 'Allergies', { quick: true, hint: 'Medicines first' }), text('phone', 'Phone', { tel: true, quick: true }),
      text('conditions', 'Ongoing conditions'), ref('doctor', 'Regular doctor', 'contact'), text('health_id', 'Health ID (ABHA)', { id: true }), notes, onlyMe,
    ],
  },
  health: {
    label: 'Health record', plural: 'Health records', group: 'People', titleKey: 'title', subtitle: ['person', 'date', 'doctor'], statusKey: 'kind', dateKey: 'date', private: true, slots: ['Prescription', 'Test report', 'Medical bill'],
    empty: 'Keep visits, test reports and vaccinations, with the papers attached. They start as Only me.',
    fields: [
      text('title', 'What for', { required: true, quick: true, hint: 'For example Fever, or Blood test' }), ref('person', 'Person', 'person', { quick: true }), date('date', 'Date', { cal: 'Health', quick: true }), select('kind', 'Type', ['Visit', 'Test', 'Vaccination', 'Dental', 'Eye', 'Operation or stay', 'Other'], { quick: true }),
      ref('doctor', 'Doctor or hospital', 'contact', { quick: true }), date('follow_up', 'Follow up on', { cal: 'Health follow-up', quick: true }), bool('follow_done', 'Follow-up done', { hidden: true }), money('cost', 'Cost'), long('said', 'What the doctor said'), list('readings', 'Readings', { hint: 'For example BP 130/85' }), notes, onlyMe,
    ],
  },
  medicine: {
    label: 'Medicine', plural: 'Medicines', group: 'People', titleKey: 'title', subtitle: ['person', 'dose'], statusKey: 'status', dateKey: 'runs_out', private: true,
    empty: 'Add regular medicines to be told a few days before they run out.',
    fields: [
      text('title', 'Medicine', { required: true, quick: true }), ref('person', 'Person', 'person', { quick: true }), text('dose', 'Dose', { quick: true, hint: 'As written on the prescription' }), date('runs_out', 'Runs out on', { cal: 'Medicine runs out', quick: true }), num('lasts', 'One refill lasts (days)', { min: 1, max: 730, quick: true }),
      select('status', 'Status', ['Taking', 'Stopped'], { quick: true }), text('for', 'What it is for'), date('started', 'Started on'), ref('doctor', 'Prescribed by', 'contact'), ref('chemist', 'Chemist', 'contact'), money('cost', 'Cost of one refill'), notes, onlyMe,
    ],
  },
  contact: {
    label: 'Contact', plural: 'Contacts', group: 'People', titleKey: 'title', subtitle: ['kind', 'company'], statusKey: 'kind',
    empty: 'Save who fixed it last: plumber, electrician, doctor, agent. Their past jobs collect on their page.',
    fields: [
      text('title', 'Name', { required: true, quick: true }), select('kind', 'What they do', CONTACT_KINDS, { quick: true }), text('phone', 'Phone', { tel: true, quick: true }), text('phone2', 'Second phone', { tel: true }), bool('emergency', 'Show on the emergency page', { quick: true }),
      text('company', 'Company or hospital'), text('area', 'Address or area'), text('hours', 'Timings'), text('email', 'Email'), select('again', 'Would you call again?', ['Yes', 'Only if needed', 'No']), notes, onlyMe,
    ],
  },
  helper: {
    label: 'Household helper', plural: 'Household help', group: 'People', titleKey: 'title', subtitle: ['work', 'timing'], statusKey: 'status',
    empty: 'Add a cook, cleaner, driver or nanny. Note days off and advances as they happen, and see what the month comes to.',
    fields: [
      text('title', 'Name', { required: true, quick: true }), select('work', 'Work', ['Cleaning', 'Cooking', 'Cleaning and cooking', 'Child care', 'Elder care', 'Driving', 'Gardening', 'Laundry', 'Security', 'Other'], { quick: true }), text('phone', 'Phone', { tel: true, quick: true }), money('pay', 'Pay for a month', { quick: true, min: 0 }),
      num('days_ok', 'Paid days off in a month', { min: 0, max: 31, quick: true, hint: 'Agreed days that cost nothing' }), money('cut', 'Cut for each extra day off', { min: 0, quick: true, hint: 'Leave empty to cut nothing' }), date('started', 'Started on', { quick: true }),
      text('timing', 'Timings'), text('phone2', 'Family or second phone', { tel: true }), text('address', 'Address'), select('status', 'Status', ['Working', 'Stopped']), notes, onlyMe,
    ],
  },
  absence: {
    label: 'Day off', plural: 'Days off', group: 'Child', parents: ['helper'], titleKey: 'title', subtitle: ['date'], dateKey: 'date',
    fields: [text('title', 'What', { required: true, quick: true }), date('date', 'Date', { quick: true }), bool('half', 'Half day', { quick: true }), notes],
  },
  wage: {
    label: 'Pay', plural: 'Pay to household help', group: 'Child', parents: ['helper'], titleKey: 'title', subtitle: ['kind', 'date'], dateKey: 'date', slots: ['Payment receipt'],
    fields: [
      text('title', 'For', { required: true, quick: true }), select('kind', 'Type', ['Salary', 'Advance', 'Bonus'], { quick: true }), money('amount', 'Amount given', { min: 0, quick: true }), date('date', 'Given on', { quick: true }), { key: 'month', label: 'Salary for', type: 'month', quick: true }, money('taken_back', 'Taken off the advance', { min: 0, quick: true }),
      select('how', 'Paid by', ['UPI', 'Cash', 'Net banking', 'Cheque', 'Other'], { quick: true }), notes,
    ],
  },
  // Vault -------------------------------------------------------------------------------------
  document: {
    label: 'Document', plural: 'Documents', group: 'Vault', titleKey: 'title', subtitle: ['kind', 'number'], statusKey: 'kind', dateKey: 'issued',
    empty: 'Drop files anywhere in the app, or take a photo, to store them. Sort them now or later.',
    fields: [
      text('title', 'Name', { required: true, quick: true }), select('kind', 'Document type', DOC_TYPES, { quick: true }), refs('links', 'Belongs to', undefined, { quick: true }),
      text('number', 'Document number', { id: true, quick: true }), date('valid_until', 'Valid until', { cal: 'Document expires', quick: true }), text('original_at', 'Where the original is kept', { quick: true, hint: 'For example Blue file, bedroom cupboard' }), date('issued', 'Issued on'), text('issuer', 'Issued by'), notes, onlyMe,
    ],
  },
}

export const TYPES = Object.keys(MODULES) as RecordType[]
export const fieldOf = (type: RecordType, key: string) => MODULES[type].fields.find(x => x.key === key)

const DATE = /^\d{4}-\d{2}-\d{2}$/
export const isDate = (v: unknown): v is string => {
  if (typeof v !== 'string' || !DATE.test(v)) return false
  const d = new Date(v + 'T00:00:00Z')
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === v
}

/** Checks and tidies input for one record. Unknown fields are refused so typos never lose data silently. */
export function clean(type: RecordType, input: Record<string, unknown>, partial = false): { data: Record<string, any>; errors: Record<string, string> } {
  const data: Record<string, any> = {}, errors: Record<string, string> = {}
  const mod = MODULES[type]
  for (const key of Object.keys(input)) if (!mod.fields.some(x => x.key === key)) errors[key] = `${mod.label} has no field called ${key}`
  for (const fd of mod.fields) {
    if (!(fd.key in input)) { if (!partial && fd.required) errors[fd.key] = `Enter ${fd.label.toLowerCase()}`; continue }
    let v = input[fd.key]
    if (typeof v === 'string') v = v.trim()
    const blank = v === '' || v === null || v === undefined || (Array.isArray(v) && !v.length)
    if (blank) { if (fd.required) errors[fd.key] = `Enter ${fd.label.toLowerCase()}`; else data[fd.key] = null; continue }
    const bad = (m: string) => { errors[fd.key] = m }
    switch (fd.type) {
      case 'number': case 'money': {
        const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, ''))
        if (!Number.isFinite(n)) bad(`${fd.label} must be a number`)
        else if (fd.min !== undefined && n < fd.min) bad(`${fd.label} cannot be below ${fd.min}`)
        else if (fd.max !== undefined && n > fd.max) bad(`${fd.label} cannot be above ${fd.max}`)
        else data[fd.key] = n
        break
      }
      case 'date': isDate(v) ? data[fd.key] = v : bad(`${fd.label} is not a valid date`); break
      case 'month': typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? data[fd.key] = v : bad(`${fd.label} must be a month and year`); break
      case 'time': typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? data[fd.key] = v : bad(`${fd.label} is not a valid time`); break
      case 'datetime': typeof v === 'string' && isDate(v.slice(0, 10)) && /^T([01]\d|2[0-3]):[0-5]\d$/.test(v.slice(10)) ? data[fd.key] = v : bad(`${fd.label} is not a valid date and time`); break
      case 'bool': typeof v === 'boolean' ? data[fd.key] = v : bad(`${fd.label} must be yes or no`); break
      case 'select': fd.options!.includes(v as string) ? data[fd.key] = v : bad(`Choose ${fd.label.toLowerCase()} from the list`); break
      case 'url': {
        const s = /^[a-z][a-z0-9+.-]*:\/\//i.test(String(v)) ? String(v) : 'https://' + v
        let ok = false
        try { ok = ['http:', 'https:'].includes(new URL(s).protocol) } catch { /* reported below */ }
        ok ? data[fd.key] = s : bad(`${fd.label} must be a web address`)
        break
      }
      case 'list': case 'lines': case 'refs':
        Array.isArray(v) && v.every(x => typeof x === 'string') ? data[fd.key] = [...new Set((v as string[]).map(x => x.trim()).filter(Boolean))] : bad(`${fd.label} must be a list`)
        break
      default: typeof v === 'string' ? data[fd.key] = v : bad(`${fd.label} must be text`)
    }
  }
  return { data, errors }
}
