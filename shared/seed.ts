import { AppError, DAY, dayOf, dispatch, MIN, newId, PARTS, type Services } from './kernel';
import type { Database, Store } from './store';
import { actions } from './index';

/** Sample hospital. Every person, policy and price here is invented. */
const TARIFF: [id: string, label: string, category: string, rupees: number, payable?: boolean, tags?: string[], stock?: number, reorder?: number][] = [
  ['consult', 'Doctor consultation', 'doctor', 600], ['visit_day', 'Doctor ward visit', 'doctor', 900], ['nursing_day', 'Nursing care, one day', 'nursing', 700],
  ['dressing', 'Wound dressing', 'procedure', 450], ['appendix', 'Appendix surgery, keyhole', 'procedure', 48000], ['stone', 'Kidney stone removal', 'procedure', 38000], ['ot_hour', 'Operation theatre, one hour', 'procedure', 9000],
  ['kit', 'Gloves, masks and gowns', 'supplies', 850, false], ['toiletry', 'Toiletry kit', 'supplies', 220, false], ['attender_meal', 'Attender meal', 'supplies', 150, false],
  ['cbc', 'Complete blood count', 'lab', 350], ['crp', 'CRP, infection marker', 'lab', 550], ['sugar', 'Blood sugar, fasting', 'lab', 120], ['kft', 'Kidney function test', 'lab', 800], ['lipid', 'Lipid profile', 'lab', 750],
  ['xray', 'Chest X-ray', 'scan', 500], ['usg', 'Ultrasound, abdomen', 'scan', 1400], ['ecg', 'ECG', 'scan', 300],
  ['para650', 'Paracetamol 650 mg', 'medicine', 3, true, ['paracetamol'], 1240, 300], ['amox500', 'Amoxicillin 500 mg', 'medicine', 11, true, ['penicillin', 'amoxicillin'], 420, 200], ['ceft1g', 'Ceftriaxone 1 g injection', 'medicine', 64, true, ['cephalosporin'], 88, 60],
  ['panto40', 'Pantoprazole 40 mg', 'medicine', 9, true, [], 610, 200], ['metf500', 'Metformin 500 mg', 'medicine', 4, true, [], 900, 300], ['amlo5', 'Amlodipine 5 mg', 'medicine', 5, true, [], 36, 150], ['ondan4', 'Ondansetron 4 mg', 'medicine', 7, true, [], 260, 100], ['ibu400', 'Ibuprofen 400 mg', 'medicine', 4, true, ['ibuprofen', 'nsaid'], 380, 150],
];
const STAFF: [key: string, name: string, role: string, title?: string, dept?: string][] = [
  ['board', 'Sudha Raman', 'board', 'Board member'], ['admin', 'Imran Sheikh', 'admin', 'Hospital administrator'],
  ['drmeera', 'Dr Meera Nair', 'doctor', 'MS General Surgery', 'Surgery'], ['drarjun', 'Dr Arjun Rao', 'doctor', 'MD General Medicine', 'General medicine'], ['drfathima', 'Dr Fathima Begum', 'doctor', 'MD Paediatrics', 'Children'], ['drvikram', 'Dr Vikram Shetty', 'doctor', 'DM Cardiology', 'Heart'],
  ['nurse', 'Lakshmi Prasad', 'nurse', 'Ward sister'], ['reception', 'Kavya Reddy', 'reception', 'Front desk'], ['billing', 'Joseph Mathew', 'billing', 'Billing desk'], ['insurance', 'Neha Kulkarni', 'insurance', 'Insurance desk'],
  ['pharmacy', 'Ravi Teja', 'pharmacy', 'Pharmacist'], ['lab', 'Anita Das', 'lab', 'Lab technician'], ['support', 'Manju Gowda', 'support', 'Ward support'],
  ['chairman', 'Raghunath Pai', 'chairman', 'Chairman'], ['board2', 'Zubeda Merchant', 'board', 'Board member'], ['board3', 'Thomas Kurian', 'board', 'Board member'],
];
const WARDS: [ward: string, prefix: string, category: string, rupees: number, count: number][] = [['General ward', 'G', 'general', 1800, 8], ['Twin sharing', 'T', 'twin', 3500, 6], ['Private rooms', 'P', 'private', 6500, 5], ['Intensive care', 'I', 'icu', 12000, 4]];

export async function seed(store: Store, now: number) {
  if ((await store.find('users', {}, { limit: 1 })).length) return;
  // Runs the real actions at past moments, so sample records are built by the same rules as real ones.
  const same: Database = { tx: fn => fn(store) };
  let clock = now;
  const services: Services = { hospital: '', demo: true, now: () => clock, sendCode: async () => {}, payments: { mode: 'test', createLink: async p => ({ gatewayId: 'seed_' + p.id, url: null }) } };
  const tokens = new Map<string, string>(), ids = new Map<string, string>();
  const at = async (minutesAgo: number, who: string, name: keyof typeof actions, input: object = {}): Promise<any> => {
    clock = now - minutesAgo * MIN;
    if (!tokens.has(who)) tokens.set(who, (await dispatch(same, { ...services, now: () => now }, actions, 'demo.enter', { userId: ids.get(who) }, null) as any).token);
    return dispatch(same, services, actions, name, input, tokens.get(who)!);
  };

  let n = 0;
  const user = async (key: string, name: string, role: string | null, title?: string, dept?: string, phone?: string) => {
    const u = await store.insert('users', { id: newId(), phone: phone ?? '90000000' + String(10 + n), name, role, title: title ?? null, dept: dept ?? null, created_at: now - 100 * DAY + n++ }); ids.set(key, u.id); return u;
  };
  for (const s of STAFF) await user(...s);
  await store.insert('settings', { id: 'hospital', name: 'Rekha Hospital', kind: 'large', phone: '080 4000 0100', address: '14 Lake Road, Bengaluru', parts: [...PARTS], departments: ['Surgery', 'General medicine', 'Children', 'Heart'], theatres: ['Theatre 1', 'Theatre 2'], approve_above: 50000_00, done_at: now - 100 * DAY });
  for (const [name, tpa, papers] of [['Suraksha General Insurance', 'MedAssist TPA', ['insurance_card', 'id_proof', 'doctor_letter']], ['Janata Health Insurance', null, ['insurance_card', 'id_proof']]] as const) await store.insert('insurers', { id: newId(), name, tpa, papers: [...papers], active: true });
  for (const [id, label, category, rupees, payable = true, tags = [], stock, reorder] of TARIFF) await store.insert('tariff', { id, label, category, price: rupees * 100, payable, tags, stock: stock ?? null, reorder: reorder ?? null, expiry: stock ? dayOf(now + 280 * DAY) : null });
  for (const [part, label, rupees] of [['red', 'Blood, red cells, one bag', 1450], ['whole', 'Whole blood, one bag', 1450], ['plasma', 'Plasma, one bag', 400], ['platelets', 'Platelets, one bag', 400]] as const) await store.insert('tariff', { id: 'blood_' + part, label, category: 'blood', price: rupees * 100 });
  const beds: Record<string, string> = {};
  for (const [ward, prefix, category, rupees, count] of WARDS) for (let i = 1; i <= count; i++) { const b = await store.insert('beds', { id: newId(), ward, number: `${prefix}${String(i).padStart(2, '0')}`, category, rate: rupees * 100, status: 'free' }); beds[b.number] = b.id; }

  const person = async (key: string, name: string, dob: string, sex: string, phone: string, x: { blood?: string; allergies?: string[] } = {}, login = true) => {
    if (login) await user(key, name, null, undefined, undefined, phone);
    const p = await at(60 * 24 * 6, 'reception', 'patient.create', { name, phone, dob, sex, blood: x.blood, allergies: x.allergies ?? [] }); ids.set('p:' + key, p.id); return p.id as string;
  };
  const suresh = await person('suresh', 'Suresh Kumar', '1968-04-12', 'male', '9845000101', { blood: 'B+', allergies: ['penicillin'] });
  await user('divya', 'Divya Suresh', null, undefined, undefined, '9845000102');
  await user('arun', 'Arun Suresh', null, undefined, undefined, '9845000103');
  const asha = await person('asha', 'Asha Menon', '1990-09-02', 'female', '9845000104', { blood: 'O+' });
  const others: [string, string, string, string][] = [['Gopal Hegde', '1955-01-20', 'male', 'G03'], ['Rukmini Bai', '1949-07-08', 'female', 'G05'], ['Faisal Khan', '1982-11-30', 'male', 'T01'], ['Mary D’Souza', '1974-03-15', 'female', 'I02'], ['Harish Patil', '1991-06-25', 'male', 'T04']];

  // Suresh: surgery three days ago, insured, in a room above his policy's daily limit, waiting for the insurer.
  const D = 60 * 24;
  const v = await at(3 * D + 200, 'reception', 'visit.admit', { patientId: suresh, bedId: beds.P02, doctorId: ids.get('drmeera'), reason: 'Acute appendicitis', policy: { insurer: 'Suraksha General Insurance', tpa: 'MedAssist TPA', number: 'SGI-44820917', sumLeft: 500000_00, roomCap: 5000_00, proportionate: true, copay: 10 } });
  await at(3 * D + 199, 'suresh', 'family.save', { patientId: suresh, name: 'Divya Suresh', phone: '9845000102', relation: 'Daughter', canMedical: true, canPay: true });
  await at(3 * D + 198, 'suresh', 'family.save', { patientId: suresh, name: 'Arun Suresh', phone: '9845000103', relation: 'Son', canMedical: false, canPay: true });
  const [claim] = await store.find('claims', { visit_id: v.id });
  await at(3 * D + 180, 'insurance', 'claim.send', { id: claim.id, amount: 90000_00 });
  await at(3 * D + 142, 'insurance', 'claim.approve', { id: claim.id, amount: 80000_00, reference: 'PA-7731' });
  for (const code of ['cbc', 'crp', 'usg']) {
    const { order } = await at(3 * D + 170, 'drmeera', 'order.add', { visitId: v.id, code });
    await at(3 * D + 160, 'lab', 'order.take', { id: order.id });
    const r = { cbc: ['White cells 14,200 per µL (4,000 to 11,000). Haemoglobin 13.8 g/dL. Platelets 2.4 lakh', 'White cells are high, which means the body is fighting an infection'], crp: ['CRP 86 mg/L (below 6)', 'This also points to an infection'], usg: ['Inflamed appendix, 11 mm. No abscess', 'The appendix is swollen. This matches the pain'] }[code]!;
    await at(3 * D + 120, 'lab', 'order.result', { id: order.id, result: r[0], plain: r[1], flagged: code !== 'usg' });
  }
  for (const [code, qty, ago] of [['appendix', 1, 3 * D], ['ot_hour', 2, 3 * D], ['kit', 1, 3 * D], ['toiletry', 1, 3 * D - 60], ['nursing_day', 1, 3 * D], ['visit_day', 1, 3 * D], ['nursing_day', 1, 2 * D], ['visit_day', 1, 2 * D], ['nursing_day', 1, D], ['visit_day', 1, D], ['dressing', 1, D]] as const) await at(ago, 'billing', 'charge.add', { visitId: v.id, code, qty });
  for (const [code, times, days, food] of [['ceft1g', ['09:00', '21:00'], 4, 'any'], ['panto40', ['07:00'], 5, 'before'], ['para650', ['08:00', '14:00', '20:00'], 5, 'after']] as const) {
    const { order } = await at(3 * D - 30, 'drmeera', 'order.add', { visitId: v.id, code, dose: '1', times: [...times], days, food });
    await at(3 * D - 45, 'pharmacy', 'order.dispense', { id: order.id });
  }
  const nurse = ids.get('nurse')!;
  for (const d of await store.find('doses', { visit_id: v.id })) if (d.due_at < now - 20 * MIN) await store.update('doses', d.id, { given_at: d.due_at + 6 * MIN, given_by: nurse });
  for (const [ago, sys, dia, pulse, spo2, temp, pain] of [[3 * D, 132, 86, 98, 97, 38.4, 7], [2 * D, 126, 82, 88, 98, 37.6, 5], [D, 122, 80, 80, 98, 37.1, 3], [150, 120, 78, 76, 99, 36.8, 1]]) await at(ago, 'nurse', 'vitals.add', { visitId: v.id, sys, dia, pulse, spo2, temp, pain });
  await at(3 * D - 200, 'drmeera', 'note.add', { visitId: v.id, text: 'The surgery went well and took a little under two hours. He is awake. He can sip water from this evening.', shared: true });
  await at(D, 'drmeera', 'note.add', { visitId: v.id, text: 'Wound clean, no discharge. Bowel sounds present. Plan discharge tomorrow if afebrile.', shared: false });
  await at(D - 5, 'drmeera', 'note.add', { visitId: v.id, text: 'He is healing well and eating normally. If there is no fever tonight he can go home tomorrow.', shared: true });
  await at(2 * D, 'divya', 'pay.start', { visitId: v.id, amount: 10000_00, method: 'upi' }).then(p => at(2 * D, 'divya', 'pay.test', { id: p.id }));
  await at(168, 'drmeera', 'visit.fit', { visitId: v.id, advice: 'He is fit to go home. Keep the wound dry for five days, eat light food, and come back on the seventh day so I can check the stitches.' });
  await at(150, 'nurse', 'visit.handover', { visitId: v.id });
  await at(146, 'pharmacy', 'returns.accept', { visitId: v.id });
  await at(128, 'billing', 'bill.close', { visitId: v.id });
  const { claims } = await at(121, 'insurance', 'claims.list');
  await at(120, 'insurance', 'claim.send', { id: claim.id, amount: claims.find((c: any) => c.id === claim.id).expected });

  // Someone who already went home, so the board has a finished stay to look at.
  const latha = await person('latha', 'Latha Rao', '1971-10-10', 'female', '9845000299', {}, false);
  const w = await at(5 * D, 'reception', 'visit.admit', { patientId: latha, bedId: beds.T02, doctorId: ids.get('drarjun'), reason: 'Severe dehydration', policy: { insurer: 'Janata Health Insurance', number: 'JH-5470', sumLeft: 200000_00, roomCap: 4000_00, proportionate: true, copay: 10 } });
  const [lc] = await store.find('claims', { visit_id: w.id });
  await at(5 * D - 20, 'insurance', 'claim.send', { id: lc.id, amount: 15000_00 }); await at(5 * D - 55, 'insurance', 'claim.approve', { id: lc.id, amount: 15000_00, reference: 'PA-6604' });
  await at(5 * D - 60, 'billing', 'charge.add', { visitId: w.id, code: 'nursing_day', qty: 2 }); await at(5 * D - 60, 'billing', 'charge.add', { visitId: w.id, code: 'visit_day', qty: 2 });
  await at(3 * D, 'drarjun', 'visit.fit', { visitId: w.id, advice: 'Drink plenty of fluids and rest for two days.' }); await at(3 * D - 20, 'pharmacy', 'returns.accept', { visitId: w.id }); await at(3 * D - 25, 'nurse', 'visit.handover', { visitId: w.id });
  await at(3 * D - 45, 'billing', 'bill.close', { visitId: w.id });
  const lb = await at(3 * D - 50, 'billing', 'bill', { visitId: w.id });
  await at(3 * D - 55, 'insurance', 'claim.send', { id: lc.id, amount: lb.bill.expected }); await at(3 * D - 170, 'insurance', 'claim.approve', { id: lc.id, amount: lb.bill.expected, reference: 'FA-3310' });
  await at(3 * D - 180, 'billing', 'pay.desk', { visitId: w.id, amount: lb.bill.total - lb.bill.expected, method: 'upi', payer: 'Latha Rao' });
  await at(3 * D - 192, 'nurse', 'visit.leave', { visitId: w.id, gate: (await store.get('visits', w.id))!.gate_code });

  // Other patients, so every desk opens with work on it.
  for (const [i, [name, dob, sex, bed]] of others.entries()) {
    const id = await person('x' + i, name, dob, sex, '98450002' + (10 + i), i === 2 ? { allergies: ['nsaid'] } : {}, false);
    const insured = i === 2 || i === 3 || i === 4;
    const ago = i === 4 ? 25 : (i + 1) * D + 90;
    const x = await at(ago, 'reception', 'visit.admit', { patientId: id, bedId: beds[bed], doctorId: ids.get(i % 2 ? 'drmeera' : 'drarjun'), reason: ['Pneumonia', 'Hip fracture care', 'Dengue fever', 'Heart failure', 'Kidney stone'][i], policy: insured ? { insurer: ['', '', 'Janata Health Insurance', 'Suraksha General Insurance', 'Janata Health Insurance'][i], number: 'JH-' + (5511 + i), sumLeft: 300000_00, roomCap: i === 2 ? null : 4000_00, proportionate: true, copay: 0 } : null });
    const [c] = await store.find('claims', { visit_id: x.id });
    if (i === 2) { await at(ago - 20, 'insurance', 'claim.send', { id: c.id, amount: 40000_00 }); await at(ago - 60, 'insurance', 'claim.approve', { id: c.id, amount: 40000_00, reference: 'PA-9120' }); }
    if (i === 3) { await at(84, 'insurance', 'claim.send', { id: c.id, amount: 150000_00 }); await at(40, 'insurance', 'claim.query', { id: c.id, text: 'Send the ECG and the first consultation paper' }); }
    if (i < 4) { await at(ago - 30, 'billing', 'charge.add', { visitId: x.id, code: 'nursing_day', qty: i + 1 }); await at(ago - 30, 'billing', 'charge.add', { visitId: x.id, code: 'visit_day', qty: i + 1 });
      await at(180 - i * 30, 'nurse', 'vitals.add', { visitId: x.id, sys: 118 + i * 9, dia: 76 + i * 3, pulse: 78 + i * 6, spo2: i === 3 ? 93 : 97, temp: 36.9 + (i === 2 ? 1.6 : 0.1) });
      const { order } = await at(ago - 40, i % 2 ? 'drmeera' : 'drarjun', 'order.add', { visitId: x.id, code: i === 3 ? 'panto40' : 'para650', dose: '1', times: ['08:00', '14:00', '20:00'], days: i + 3, food: 'after' });
      await at(ago - 55, 'pharmacy', 'order.dispense', { id: order.id });
      for (const d of await store.find('doses', { visit_id: x.id })) if (d.due_at < now - 30 * MIN) await store.update('doses', d.id, { given_at: d.due_at + 9 * MIN, given_by: nurse });
      await at(D * (i % 3), 'billing', 'pay.desk', { visitId: x.id, amount: [8000, 3000, 5000, 20000][i] * 100, method: i % 2 ? 'upi' : 'cash', payer: name }); }
    if (i === 0) await at(35, 'drarjun', 'order.add', { visitId: x.id, code: 'xray' });
    if (i === 1) await at(18, 'drmeera', 'order.add', { visitId: x.id, code: 'panto40', dose: '1', times: ['07:00'], days: 5, food: 'before' });
    if (i === 3) await at(12, 'drmeera', 'order.add', { visitId: x.id, code: 'kft' });
  }
  await at(9, 'nurse', 'task.create', { kind: 'wheelchair', place: 'General ward, G03', note: 'To the X-ray room', urgent: false });

  // Outpatients today. Asha has the next token but one.
  const today = dayOf(now), names: [string, string, string][] = [['Prakash Iyer', '1977-02-11', 'male'], ['Shabana Khan', '1988-12-01', 'female'], ['Naveen Bhat', '1996-05-19', 'male']];
  const queue: string[] = [];
  for (const [i, [name, dob, sex]] of names.entries()) {
    const id = await person('o' + i, name, dob, sex, '98450003' + (10 + i), {}, false);
    const b = await at(0, 'reception', 'visit.book', { patientId: id, doctorId: ids.get('drarjun'), date: today, reason: ['Follow-up for sugar', 'Fever for three days', 'Cough'][i] }); queue.push(b.id);
  }
  const mine = await at(0, 'asha', 'visit.book', { patientId: asha, doctorId: ids.get('drarjun'), date: today, reason: 'Headache and tiredness' });
  for (const [i, id] of [...queue, mine.id].entries()) { await store.update('visits', id, { created_at: now - (300 - i) * MIN }); await at(50 - i * 6, 'reception', 'visit.arrive', { visitId: id }).catch(e => { if (!(e instanceof AppError)) throw e; }); }
  await at(8, 'drarjun', 'opd.call', { visitId: queue[0] }).catch(e => { if (!(e instanceof AppError)) throw e; });

  await newer(store, now, ids, at, { beds, suresh: v.id });
  await leadership(store, now, ids, at);
  await at(30, 'insurance', 'claim.ask', { id: claim.id, text: 'The insurer wants a photo ID for Suresh before it pays. A clear photo of the Aadhaar card, PAN card or passport is enough.', kinds: ['id_proof'] });
  const [ja] = await store.find('insurers', { name: 'Janata Health Insurance' });
  await at(D, 'asha', 'policy.save', { patientId: asha, insurerId: ja.id, insurer: ja.name, tpa: '', number: 'JH-77120', sumLeft: 500000_00, roomCap: 5000_00, proportionate: true, copay: 0, validTo: dayOf(now + 200 * DAY) });
  const [stone] = await store.find('visits', { reason: 'Kidney stone' });
  await store.insert('operations', { id: newId(), visit_id: stone.id, patient_id: stone.patient_id, doctor_id: ids.get('drmeera'), theatre: 'Theatre 1', name: 'Kidney stone removal', code: 'stone', start_at: Math.min(Math.ceil((now + 90 * MIN) / (30 * MIN)) * 30 * MIN, Date.parse(dayOf(now) + 'T23:30:00+05:30')), minutes: 75, status: 'planned', checks: ['identity', 'consent'], created_at: now - 20 * MIN });

  // Work from earlier days was finished at the time.
  for (const t of await store.find('tasks', { status: 'open' })) if (t.created_at < now - 60 * MIN) {
    await store.update('tasks', t.id, { status: 'done', taken_by: ids.get(t.role === 'doctor' ? 'drmeera' : t.role), taken_at: t.created_at + 3 * MIN, done_at: t.created_at + 11 * MIN });
    if (t.bed_id) await store.update('beds', t.bed_id, { status: 'free' });
  }
  await store.update('beds', beds.T06, { status: 'cleaning' });
  await store.insert('tasks', { id: newId(), bed_id: beds.T06, kind: 'bed_cleaning', place: 'Twin sharing, T06', role: 'support', status: 'open', limit_min: 30, created_at: now - 14 * MIN });
  // Sign-ins made while building the sample data are closed again.
  for (const s of await store.find('sessions')) await store.update('sessions', s.id, { expires_at: 0 });
}

type At = (ago: number, who: string, name: keyof typeof actions, input?: object) => Promise<any>;
/** The blood bank, coming bookings, an emergency patient without a name, and last month's salaries. */
async function newer(store: Store, now: number, ids: Map<string, string>, at: At, x: { beds: Record<string, string>; suresh: string }) {
  const D = 24 * 60, day = (n: number) => dayOf(now + n * DAY);
  await store.update('visits', x.suresh, { summary: { diagnosis: 'Acute appendicitis. Keyhole surgery done without problems', home: 'Paracetamol 650 mg, one after food, three times a day for 3 days\nPantoprazole 40 mg, one before breakfast for 5 days', followUp: day(7) } });
  let n = 0;
  for (const [grp, red, plasma, platelets] of [['O+', 9, 4, 2], ['O-', 1, 1, 0], ['A+', 6, 3, 2], ['A-', 1, 0, 0], ['B+', 8, 4, 3], ['B-', 2, 1, 0], ['AB+', 3, 2, 1], ['AB-', 0, 1, 0]] as const) for (const [part, count] of [['red', red], ['plasma', plasma], ['platelets', platelets]] as const)
    for (let i = 0; i < count; i++) await store.insert('blood_bags', { id: newId(), grp, part, bag_no: `RB${String(4100 + n++)}`, expiry: day(part === 'platelets' ? 2 + i : 6 + i * 3), status: 'in', created_at: now - 2 * DAY });
  await store.insert('blood_bags', { id: newId(), grp: 'A+', part: 'platelets', bag_no: 'RB4080', expiry: day(-1), status: 'in', created_at: now - 6 * DAY });
  const [heart] = await store.find('visits', { reason: 'Hip fracture care' });
  await at(22, 'drmeera', 'blood.ask', { visitId: heart.id, part: 'red', units: 2, urgent: false, reason: 'Haemoglobin 7.1 g/dL before surgery' });
  await at(16, 'reception', 'patient.emergency', { sex: 'male', age: 35, bedId: x.beds.I04, doctorId: ids.get('drmeera'), reason: 'Road accident, unconscious' });
  for (const [i, [name, dob, sex, doctor, ahead, reason]] of ([['Nandini Shenoy', '1985-03-14', 'female', 'drfathima', 5, 'Child’s cough'], ['Imtiaz Ali', '1969-08-02', 'male', 'drarjun', 1, 'Sugar check'], ['Savitha Kamath', '1978-05-27', 'female', 'drarjun', 2, 'Joint pain'], ['George Fernandes', '1958-12-09', 'male', 'drmeera', 2, 'Hernia'], ['Pooja Desai', '1994-01-30', 'female', 'drarjun', 3, 'Migraine']] as const).entries()) {
    const p = await at(30, 'reception', 'patient.create', { name, dob, sex, phone: '98450004' + (10 + i), allergies: [] });
    await at(29, 'reception', 'visit.book', { patientId: p.id, doctorId: ids.get(doctor), date: day(ahead), reason });
  }
  const before = new Date(Date.parse(dayOf(now).slice(0, 7) + '-15T00:00:00Z') - 30 * DAY).toISOString().slice(0, 7), pay: Record<string, number> = { doctor: 140000, nurse: 34000, admin: 72000, reception: 24000, billing: 28000, insurance: 28000, pharmacy: 30000, lab: 27000, support: 18000 };
  for (const u of await store.find('users')) if (pay[u.role]) {
    await store.update('users', u.id, { pay: pay[u.role] * 100 });
    await store.insert('payslips', { id: newId(), month: before, user_id: u.id, basic: pay[u.role] * 100, net: pay[u.role] * 100, status: 'paid', paid_at: now - 24 * DAY });
  }
}

/** What the chairman, the board and the administrator open the app to: money, decisions and who is working. */
async function leadership(store: Store, now: number, ids: Map<string, string>, at: (ago: number, who: string, name: keyof typeof actions, input?: object) => Promise<any>) {
  const D = 24 * 60, day = (n: number) => dayOf(now + n * DAY), staff = (await store.find('users')).filter(u => u.role && !['chairman', 'board'].includes(u.role));
  for (const [key, days, from, to, slot, fee] of [['drmeera', [1, 2, 3, 4, 5, 6], '10:00', '14:00', 15, 800], ['drarjun', [0, 1, 2, 3, 4, 5, 6], '08:00', '20:00', 10, null], ['drfathima', [1, 2, 3, 4, 5, 6], '09:00', '13:00', 10, null], ['drvikram', [1, 3, 5], '16:00', '19:00', 15, 1000]] as const) await store.update('users', ids.get(key)!, { days: [...days], from_time: from, to_time: to, slot_min: slot, fee: fee && fee * 100 });
  for (const [i, u] of staff.entries()) {
    for (let n = -6; n < 7; n++) await store.insert('shifts', { id: newId(), user_id: u.id, day: day(n), shift: (n + i + 7) % 7 === 6 ? 'off' : u.role === 'nurse' && n > 3 ? 'night' : i % 4 === 3 ? 'evening' : 'morning', area: u.role === 'nurse' || u.role === 'support' ? 'General ward' : null });
    if (i % 3) await store.insert('duty', { id: newId(), user_id: u.id, in_at: now - (110 + i * 7) * MIN, out_at: null });
  }
  await store.insert('leaves', { id: newId(), user_id: ids.get('drfathima'), from_day: day(5), to_day: day(7), reason: 'Family wedding', status: 'asked', created_at: now - D * MIN });
  const spent: [ago: number, category: string, payee: string, rupees: number][] = [[24, 'salaries', 'Ward support, December', 24000], [20, 'medicines', 'Sri Balaji Pharma Distributors', 8600], [16, 'power_water', 'City electricity board', 6400], [9, 'food', 'Annapurna Caterers', 2800], [6, 'repairs', 'Lift maintenance', 1850], [1, 'supplies', 'MedLine Supplies', 3240]];
  for (const [ago, category, payee, rupees] of spent) await store.insert('expenses', { id: newId(), day: day(-ago), category, payee, amount: rupees * 100, status: 'recorded', by_id: ids.get('admin'), created_at: now - ago * DAY });
  await at(D + 40, 'admin', 'expense.add', { day: day(-1), category: 'equipment', payee: 'Two patient monitors, Medisys India', amount: 185000_00 });
  const [rukmini] = await store.find('visits', { reason: 'Hip fracture care' });
  await at(70, 'billing', 'discount.ask', { visitId: rukmini.id, amount: 2000_00, reason: 'The family is short of money. The son has asked for help' });
  const m = await at(2 * D, 'chairman', 'motion.add', { title: 'Buy a second ultrasound machine', text: 'Patients wait up to two days for a scan. A second machine costs about ₹18 lakh and should pay for itself in three years.' });
  await at(D, 'board2', 'motion.vote', { id: m.id, choice: 'yes' });
  const old = await at(20 * D, 'board', 'motion.add', { title: 'Open the pharmacy at night', text: 'Keep one pharmacist on duty from 10 pm to 6 am.' });
  for (const [who, choice] of [['board', 'yes'], ['board2', 'yes'], ['chairman', 'yes']] as const) await at(19 * D, who, 'motion.vote', { id: old.id, choice });
  await at(18 * D, 'chairman', 'motion.close', { id: old.id });
}
