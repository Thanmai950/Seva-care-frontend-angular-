/** Database tables. The server creates and extends them from this one description. */
export type Row = Record<string, any>;

const id = 'text primary key';
const ref = (t: string) => `text not null references ${t}(id)`;
const refOpt = (t: string) => `text references ${t}(id)`;
const at = 'bigint not null';

export const schema = {
  users: { id, phone: 'text not null unique', name: 'text not null', role: 'text', title: 'text', dept: 'text', active: 'boolean not null default true', lang: "text not null default 'en'", fee: 'bigint', days: 'jsonb', from_time: 'text', to_time: 'text', slot_min: 'integer', pay: 'bigint', /** Which reports this doctor checks and signs: lab, scan or both. */ signs: "jsonb not null default '[]'", pass_hash: 'text', pass_tries: 'integer not null default 0', pass_wait: 'bigint', created_at: at },
  settings: { id, name: 'text not null', kind: 'text not null', phone: 'text', address: 'text', parts: 'jsonb not null', departments: "jsonb not null default '[]'", theatres: "jsonb not null default '[]'", approve_above: 'bigint', done_at: 'bigint' },
  insurers: { id, name: 'text not null unique', tpa: 'text', portal: 'text', phone: 'text', papers: "jsonb not null default '[]'", active: 'boolean not null default true' },
  otps: { id, phone: 'text not null', code_hash: 'text not null', expires_at: at, attempts: 'integer not null default 0', created_at: at },
  sessions: { id, user_id: ref('users'), expires_at: at, by: "text not null default 'code'", created_at: at },
  patients: { id, uhid: 'text not null unique', user_id: refOpt('users'), name: 'text not null', phone: 'text not null', dob: 'text', sex: 'text', blood: 'text', allergies: "jsonb not null default '[]'", abha: 'text', unknown: 'boolean not null default false', joined_to: 'text', created_at: at },
  policies: { id, patient_id: ref('patients'), insurer: 'text not null', tpa: 'text', policy_no: 'text not null', sum_left: 'bigint not null', room_cap: 'bigint', proportionate: 'boolean not null default true', copay_pct: 'integer not null default 0', valid_to: 'text', insurer_id: 'text', on_file: 'boolean not null default false', from_id: 'text', created_at: at },
  attenders: { id, patient_id: ref('patients'), phone: 'text not null', name: 'text not null', relation: 'text not null', can_medical: 'boolean not null', can_pay: 'boolean not null', pass_code: 'text not null unique', active: 'boolean not null default true', created_at: at },
  beds: { id, ward: 'text not null', number: 'text not null', category: 'text not null', rate: 'bigint not null', status: 'text not null' },
  visits: { id, patient_id: ref('patients'), kind: 'text not null', status: 'text not null', doctor_id: ref('users'), bed_id: refOpt('beds'), reason: 'text', date: 'text not null', token_no: 'integer', policy_id: refOpt('policies'), created_at: at, arrived_at: 'bigint', started_at: 'bigint', locked_at: 'bigint', ended_at: 'bigint', gate_code: 'text', summary: 'jsonb' },
  stays: { id, visit_id: ref('visits'), bed_id: ref('beds'), category: 'text not null', rate: 'bigint not null', from_at: at, to_at: 'bigint' },
  steps: { id, visit_id: ref('visits'), key: 'text not null', holder: 'text not null', status: 'text not null', pos: 'integer not null', limit_min: 'integer', started_at: 'bigint', done_at: 'bigint' },
  orders: { id, visit_id: ref('visits'), patient_id: ref('patients'), kind: 'text not null', code: 'text not null', name: 'text not null', details: "jsonb not null default '{}'", status: 'text not null', ordered_by: ref('users'), result: 'text', plain: 'text', flagged: 'boolean not null default false', created_at: at, done_at: 'bigint',
    /** Blood tests and scans only. Statuses: open, taken, check (waiting for a doctor to sign), done, cancelled. */
    urgent: 'boolean not null default false', reason: 'text', sample_no: 'text', taken_at: 'bigint', taken_by: 'text', plan_at: 'bigint', plan_place: 'text', safety: 'jsonb', vals: 'jsonb', report: 'jsonb', critical: 'boolean not null default false', charged: 'boolean not null default false',
    entered_at: 'bigint', entered_by: 'text', signed_by: 'text', back: 'text', seen_at: 'bigint', seen_by: 'text', corrected_at: 'bigint', versions: "jsonb not null default '[]'" },
  /** Pictures of a scan. The picture itself is kept apart, so a list of them stays quick to read. */
  pictures: { id, order_id: ref('orders'), patient_id: ref('patients'), note: 'text', by_id: ref('users'), active: 'boolean not null default true', created_at: at },
  picture_data: { id, mime: 'text not null', data: 'text not null' },
  doses: { id, order_id: ref('orders'), visit_id: ref('visits'), due_at: at, given_at: 'bigint', given_by: refOpt('users'), dropped: 'boolean not null default false' },
  vitals: { id, visit_id: ref('visits'), by_id: ref('users'), sys: 'integer', dia: 'integer', pulse: 'integer', spo2: 'integer', temp: 'real', pain: 'integer', created_at: at },
  notes: { id, visit_id: ref('visits'), by_id: ref('users'), text: 'text not null', shared: 'boolean not null', created_at: at },
  charges: { id, visit_id: ref('visits'), label: 'text not null', category: 'text not null', qty: 'integer not null', amount: 'bigint not null', payable: 'boolean not null', by_id: refOpt('users'), created_at: at, void_reason: 'text' },
  payments: { id, visit_id: ref('visits'), user_id: refOpt('users'), payer: 'text not null', amount: 'bigint not null', method: 'text not null', status: 'text not null', receipt: 'text unique', gateway_id: 'text unique', url: 'text', share_id: 'text', created_at: at, paid_at: 'bigint' },
  shares: { id, visit_id: ref('visits'), phone: 'text not null', name: 'text not null', amount: 'bigint not null', status: 'text not null', created_at: at },
  claims: { id, visit_id: ref('visits'), policy_id: ref('policies'), stage: 'text not null', asked: 'bigint', pre_ok: 'bigint', final_asked: 'bigint', final_ok: 'bigint', clock_at: 'bigint', clock_min: 'integer', query: 'text', ask: 'text', ask_kinds: "jsonb not null default '[]'", log: "jsonb not null default '[]'", created_at: at },
  documents: { id, patient_id: ref('patients'), kind: 'text not null', mime: 'text not null', data: 'text not null', by_id: ref('users'), created_at: at },
  /** Health events from before this hospital or from other places. What happened here is read from visits and orders. */
  records: { id, patient_id: ref('patients'), day: 'text not null', kind: 'text not null', title: 'text not null', detail: 'text', place: 'text not null', doctor: 'text', document_id: 'text', by_id: ref('users'), active: 'boolean not null default true', sent_by: 'text', flagged: 'boolean not null default false', created_at: at },
  consents: { id, patient_id: ref('patients'), code_hash: 'text not null unique', given_to: 'text not null', until: at, stopped_at: 'bigint', opens: "jsonb not null default '[]'", created_at: at },
  tasks: { id, patient_id: refOpt('patients'), visit_id: refOpt('visits'), bed_id: refOpt('beds'), order_id: 'text', kind: 'text not null', note: 'text', place: 'text', role: 'text not null', status: 'text not null', urgent: 'boolean not null default false', by_id: refOpt('users'), taken_by: refOpt('users'), limit_min: 'integer not null', created_at: at, taken_at: 'bigint', done_at: 'bigint' },
  tariff: { id, label: 'text not null', category: 'text not null', price: 'bigint not null', payable: 'boolean not null default true', tags: "jsonb not null default '[]'", stock: 'integer', reorder: 'integer', expiry: 'text', active: 'boolean not null default true', form: 'jsonb' },
  shifts: { id, user_id: ref('users'), day: 'text not null', shift: 'text not null', area: 'text' },
  leaves: { id, user_id: ref('users'), from_day: 'text not null', to_day: 'text not null', reason: 'text', status: 'text not null', by_id: refOpt('users'), created_at: at },
  duty: { id, user_id: ref('users'), in_at: at, out_at: 'bigint' },
  operations: { id, visit_id: ref('visits'), patient_id: ref('patients'), doctor_id: ref('users'), theatre: 'text not null', name: 'text not null', code: 'text not null', start_at: at, minutes: 'integer not null', status: 'text not null', checks: "jsonb not null default '[]'", began_at: 'bigint', ended_at: 'bigint', created_at: at },
  expenses: { id, day: 'text not null', category: 'text not null', payee: 'text not null', amount: 'bigint not null', status: 'text not null', by_id: ref('users'), created_at: at },
  requests: { id, kind: 'text not null', amount: 'bigint not null', reason: 'text not null', visit_id: refOpt('visits'), expense_id: refOpt('expenses'), ref: 'text', status: 'text not null', by_id: ref('users'), decided_by: refOpt('users'), decided_at: 'bigint', note: 'text', created_at: at },
  motions: { id, title: 'text not null', text: 'text not null', status: 'text not null', by_id: ref('users'), created_at: at, closed_at: 'bigint' },
  votes: { id, motion_id: ref('motions'), user_id: ref('users'), choice: 'text not null', created_at: at },
  blood_bags: { id, grp: 'text not null', part: 'text not null', bag_no: 'text not null unique', expiry: 'text not null', status: 'text not null', request_id: 'text', created_at: at },
  blood_requests: { id, visit_id: ref('visits'), patient_id: ref('patients'), part: 'text not null', units: 'integer not null', urgent: 'boolean not null default false', reason: 'text', status: 'text not null', by_id: ref('users'), issued: 'integer', created_at: at, done_at: 'bigint' },
  payslips: { id, month: 'text not null', user_id: ref('users'), basic: 'bigint not null', unpaid_days: 'real not null default 0', extra: 'bigint not null default 0', cut: 'bigint not null default 0', note: 'text', net: 'bigint', status: 'text not null', paid_at: 'bigint' },
  once: { id, user_id: ref('users'), result: 'jsonb', created_at: at },
  /** `word` and `vars` are kept instead of a sentence, so each person reads it in their own language. */
  notices: { id, user_id: ref('users'), word: 'text not null', vars: "jsonb not null default '{}'", patient_id: 'text', path: 'text not null', urgent: 'boolean not null default false', created_at: at, read_at: 'bigint', pushed_at: 'bigint' },
  devices: { id, user_id: ref('users'), session_id: ref('sessions'), token: 'text not null unique', platform: 'text not null', active: 'boolean not null default true', created_at: at },
  audit: { id, at, user_id: refOpt('users'), action: 'text not null', patient_id: 'text', detail: 'text' },
} as const;

export type Table = keyof typeof schema;

export const indexes = [
  `create unique index if not exists one_token on visits(doctor_id, date, token_no) where kind = 'opd'`,
  `create unique index if not exists one_patient_per_bed on visits(bed_id) where kind = 'ipd' and ended_at is null`,
  `create unique index if not exists one_open_stay on visits(patient_id) where kind = 'ipd' and ended_at is null`,
  `create unique index if not exists one_claim_per_visit on claims(visit_id)`,
  `create unique index if not exists one_shift on shifts(user_id, day)`,
  `create unique index if not exists one_payslip on payslips(month, user_id)`,
  `create index if not exists blood_requests_visit on blood_requests(visit_id)`,
  `create unique index if not exists one_vote on votes(motion_id, user_id)`,
  `create unique index if not exists one_duty on duty(user_id) where out_at is null`,
  `create index if not exists operations_start on operations(start_at)`,
  `create index if not exists operations_visit on operations(visit_id)`,
  `create index if not exists charges_at on charges(created_at)`,
  `create index if not exists expenses_day on expenses(day)`,
  `create index if not exists policies_patient on policies(patient_id)`,
  `create unique index if not exists one_step on steps(visit_id, key)`,
  ...(['orders', 'doses', 'vitals', 'notes', 'charges', 'payments', 'shares', 'stays'] as const).map(t => `create index if not exists ${t}_visit on ${t}(visit_id)`),
  `create index if not exists orders_status on orders(kind, status)`,
  `create index if not exists orders_patient on orders(patient_id)`,
  `create index if not exists pictures_order on pictures(order_id)`,
  `create index if not exists visits_patient on visits(patient_id)`,
  `create index if not exists attenders_phone on attenders(phone)`,
  `create index if not exists attenders_patient on attenders(patient_id)`,
  `create index if not exists records_patient on records(patient_id)`,
  `create index if not exists consents_patient on consents(patient_id)`,
  `create index if not exists tasks_status on tasks(status, role)`,
  `create index if not exists otps_phone on otps(phone, created_at)`,
  `create index if not exists notices_user on notices(user_id, created_at)`,
  `create index if not exists notices_push on notices(created_at) where pushed_at is null`,
  `create index if not exists devices_user on devices(user_id)`,
  `create index if not exists audit_at on audit(at)`,
  `create index if not exists audit_who on audit(user_id, patient_id, at)`,
  `create index if not exists payments_paid on payments(paid_at)`,
  `create index if not exists visits_day on visits(date, kind)`,
];
