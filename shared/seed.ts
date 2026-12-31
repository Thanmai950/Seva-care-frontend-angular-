import { AppError, DAY, dayOf, dispatch, MIN, newId, PARTS, type Services } from './kernel';
import type { Database, Store } from './store';
import { actions } from './index';
import { FARES } from './actions/ambulance';
import { SAMPLE_HOSPITAL } from './places';
import { SAMPLE_PICTURES } from './pictures';
import { PAY_RULES, workOut } from './salary';

/**
 * Sample hospital. Every person, policy and price here is invented. The insurance companies are real ones, so a hospital sees
 * names it knows, but none of them is connected and nothing here was decided by them. So the sample holds no refusals.
 */
const TARIFF: [id: string, label: string, category: string, rupees: number, payable?: boolean, tags?: string[], stock?: number, reorder?: number][] = [
  ['consult', 'Doctor consultation', 'doctor', 600], ['visit_day', 'Doctor ward visit', 'doctor', 900], ['nursing_day', 'Nursing care, one day', 'nursing', 700],
  ['dressing', 'Wound dressing', 'procedure', 450], ['appendix', 'Appendix surgery, keyhole', 'procedure', 48000], ['stone', 'Kidney stone removal', 'procedure', 38000], ['ot_hour', 'Operation theatre, one hour', 'procedure', 9000],
  ['kit', 'Gloves, masks and gowns', 'supplies', 850, false], ['toiletry', 'Toiletry kit', 'supplies', 220, false], ['attender_meal', 'Attender meal', 'supplies', 150, false],
  ['cbc', 'Complete blood count', 'lab', 350], ['crp', 'CRP, infection marker', 'lab', 550], ['sugar', 'Blood sugar, fasting', 'lab', 120], ['kft', 'Kidney function test', 'lab', 800], ['lipid', 'Lipid profile', 'lab', 750],
  ['hba1c', 'HbA1c, three-month sugar', 'lab', 450], ['lft', 'Liver function test', 'lab', 700], ['thyroid', 'Thyroid profile', 'lab', 650], ['lytes', 'Electrolytes', 'lab', 400], ['vitd', 'Vitamin D', 'lab', 1200], ['urine', 'Urine test, routine', 'lab', 150], ['dengue', 'Dengue test with platelets', 'lab', 900],
  ['xray', 'Chest X-ray', 'scan', 500], ['usg', 'Ultrasound, abdomen', 'scan', 1400], ['ecg', 'ECG', 'scan', 300],
  ['xhand', 'X-ray, arm or leg', 'scan', 450], ['ct', 'CT scan, head', 'scan', 3200], ['mri', 'MRI, spine', 'scan', 6500], ['echo', 'Echo of the heart', 'scan', 1800],
  ['para650', 'Paracetamol 650 mg', 'medicine', 3, true, ['paracetamol'], 1240, 300], ['amox500', 'Amoxicillin 500 mg', 'medicine', 11, true, ['penicillin', 'amoxicillin'], 420, 200], ['ceft1g', 'Ceftriaxone 1 g injection', 'medicine', 64, true, ['cephalosporin'], 88, 60],
  ['panto40', 'Pantoprazole 40 mg', 'medicine', 9, true, [], 610, 200], ['metf500', 'Metformin 500 mg', 'medicine', 4, true, [], 900, 300], ['amlo5', 'Amlodipine 5 mg', 'medicine', 5, true, [], 36, 150], ['ondan4', 'Ondansetron 4 mg', 'medicine', 7, true, [], 260, 100], ['ibu400', 'Ibuprofen 400 mg', 'medicine', 4, true, ['ibuprofen', 'nsaid'], 380, 150],
];
const STAFF: [key: string, name: string, role: string, title?: string, dept?: string][] = [
  ['board', 'Sudha Raman', 'board', 'Board member'], ['admin', 'Imran Sheikh', 'admin', 'Hospital administrator'],
  ['drmeera', 'Dr Meera Nair', 'doctor', 'MS General Surgery', 'Surgery'], ['drarjun', 'Dr Arjun Rao', 'doctor', 'MD General Medicine', 'General medicine'], ['drfathima', 'Dr Fathima Begum', 'doctor', 'MD Paediatrics', 'Children'], ['drvikram', 'Dr Vikram Shetty', 'doctor', 'DM Cardiology', 'Heart'],
  ['nurse', 'Lakshmi Prasad', 'nurse', 'Ward sister'], ['reception', 'Kavya Reddy', 'reception', 'Front desk'], ['billing', 'Joseph Mathew', 'billing', 'Billing desk'], ['insurance', 'Neha Kulkarni', 'insurance', 'Insurance desk'],
  ['pharmacy', 'Ravi Teja', 'pharmacy', 'Pharmacist'], ['lab', 'Anita Das', 'lab', 'Lab technician'], ['imaging', 'Salim Pasha', 'imaging', 'X-ray and scan technician'], ['drkiran', 'Dr Kiran Joshi', 'doctor', 'MD Radiology', 'X-ray and scan'], ['drleela', 'Dr Leela Thomas', 'doctor', 'MD Pathology', 'Lab'], ['support', 'Manju Gowda', 'support', 'Ward support'],
  ['driver', 'Basava Naik', 'driver', 'Ambulance driver'], ['driver2', 'Yogesh Kumar', 'driver', 'Ambulance driver'],
  ['chairman', 'Raghunath Pai', 'chairman', 'Chairman'], ['board2', 'Zubeda Merchant', 'board', 'Board member'], ['board3', 'Thomas Kurian', 'board', 'Board member'],
];
/** Sample phone numbers that are easy to type, one for every kind of login. The code is always DEMO_CODE. */
const PHONES: Record<string, string> = Object.fromEntries(['chairman', 'board', 'admin', 'drmeera', 'nurse', 'reception', 'billing', 'insurance', 'pharmacy', 'lab', 'support', 'suresh', 'divya', 'arun', 'asha', 'drarjun', 'drfathima', 'drvikram', 'board2', 'board3', 'imaging', 'drkiran', 'drleela', 'driver', 'driver2', 'insurer', 'insurer2'].map((k, i) => [k, String(9000000001 + i)]));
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
  const user = async (key: string, name: string, role: string | null, title?: string, dept?: string, phone = PHONES[key]) => {
    const u = await store.insert('users', { id: newId(), phone, name, role, title: title ?? null, dept: dept ?? null, created_at: now - 100 * DAY + n++ }); ids.set(key, u.id); return u;
  };
  for (const s of STAFF) await user(...s);
  // These two sign reports and see no outpatients.
  for (const [who, kind] of [['drkiran', 'scan'], ['drleela', 'lab']]) await store.update('users', ids.get(who)!, { signs: [kind], days: [] });
  await store.insert('settings', { id: 'hospital', name: 'Rekha Hospital', kind: 'large', phone: '080 4000 0100', address: '14 Lake Road, Bengaluru', parts: [...PARTS], departments: ['Surgery', 'General medicine', 'Children', 'Heart'], theatres: ['Theatre 1', 'Theatre 2'], approve_above: 50000_00, done_at: now - 100 * DAY, ...SAMPLE_HOSPITAL, amb_km: 10, pay_rules: PAY_RULES });
  for (const [i, [id, label]] of FARES.entries()) await store.insert('tariff', { id, label, category: 'ambulance', price: [800, 1500, 3500, 25][i]! * 100 });
  for (const [number, kind] of [['KA 05 AB 1108', 'icu'], ['KA 05 AB 2204', 'basic'], ['KA 05 MC 3310', 'transport']]) await store.insert('vehicles', { id: newId(), number, kind, created_at: now - 90 * DAY });
  const firms: Record<string, string> = {}, basic = ['insurance_card', 'id_proof'];
  for (const [key, name, tpa, papers, connected] of [['star', 'Star Health and Allied Insurance', null, [...basic, 'doctor_letter'], 'sample'], ['hdfc', 'HDFC ERGO General Insurance', null, basic, 'sample'], ['newindia', 'New India Assurance', 'Medi Assist', [...basic, 'employee_card'], null], ['icici', 'ICICI Lombard General Insurance', null, basic, null], ['niva', 'Niva Bupa Health Insurance', null, basic, null], ['care', 'Care Health Insurance', null, basic, null]] as const)
    firms[key] = (await store.insert('insurers', { id: newId(), name, tpa, papers: [...papers], active: true, connected })).id;
  for (const [id, label, category, rupees, payable = true, tags = [], stock, reorder] of TARIFF) await store.insert('tariff', { id, label, category, price: rupees * 100, payable, tags, stock: stock ?? null, reorder: reorder ?? null, expiry: stock ? dayOf(now + 280 * DAY) : null });
  for (const [part, label, rupees] of [['red', 'Blood, red cells, one bag', 1450], ['whole', 'Whole blood, one bag', 1450], ['plasma', 'Plasma, one bag', 400], ['platelets', 'Platelets, one bag', 400]] as const) await store.insert('tariff', { id: 'blood_' + part, label, category: 'blood', price: rupees * 100 });
  const beds: Record<string, string> = {};
  for (const [ward, prefix, category, rupees, count] of WARDS) for (let i = 1; i <= count; i++) { const b = await store.insert('beds', { id: newId(), ward, number: `${prefix}${String(i).padStart(2, '0')}`, category, rate: rupees * 100, status: 'free' }); beds[b.number] = b.id; }

  const person = async (key: string, name: string, dob: string, sex: string, phone: string, x: { blood?: string; allergies?: string[]; days?: number } = {}, login = true) => {
    if (login) await user(key, name, null, undefined, undefined, phone);
    const p = await at(60 * 24 * (x.days ?? 6), 'reception', 'patient.create', { name, phone, dob, sex, blood: x.blood, allergies: x.allergies ?? [] }); ids.set('p:' + key, p.id); return p.id as string;
  };
  const suresh = await person('suresh', 'Suresh Kumar', '1968-04-12', 'male', PHONES.suresh, { blood: 'B+', allergies: ['penicillin'], days: 400 });
  await user('divya', 'Divya Suresh', null, undefined, undefined, PHONES.divya);
  await user('arun', 'Arun Suresh', null, undefined, undefined, PHONES.arun);
  const asha = await person('asha', 'Asha Menon', '1990-09-02', 'female', PHONES.asha, { blood: 'O+', days: 400 });
  const others: [string, string, string, string][] = [['Gopal Hegde', '1955-01-20', 'male', 'G03'], ['Rukmini Bai', '1949-07-08', 'female', 'G05'], ['Faisal Khan', '1982-11-30', 'male', 'T01'], ['Mary D’Souza', '1974-03-15', 'female', 'I02'], ['Harish Patil', '1991-06-25', 'male', 'T04']];

  await earlier(at, now, { suresh, asha, drarjun: ids.get('drarjun')! });

  // Suresh: surgery three days ago, insured, in a room above his policy's daily limit, waiting for the insurer.
  const D = 60 * 24;
  const v = await at(3 * D + 200, 'reception', 'visit.admit', { patientId: suresh, bedId: beds.P02, doctorId: ids.get('drmeera'), reason: 'Acute appendicitis', policy: { insurerId: firms.star, insurer: 'Star Health', number: 'SAMPLE-4482', sumLeft: 500000_00, roomCap: 5000_00, proportionate: true, copay: 10 } });
  await at(3 * D + 199, 'suresh', 'family.save', { patientId: suresh, name: 'Divya Suresh', phone: PHONES.divya, relation: 'Daughter', canMedical: true, canPay: true });
  await at(3 * D + 198, 'suresh', 'family.save', { patientId: suresh, name: 'Arun Suresh', phone: PHONES.arun, relation: 'Son', canMedical: false, canPay: true });
  const [claim] = await store.find('claims', { visit_id: v.id });
  await at(3 * D + 180, 'insurance', 'claim.send', { id: claim.id, amount: 90000_00 });
  await at(3 * D + 142, 'insurance', 'claim.approve', { id: claim.id, amount: 80000_00, reference: 'PA-7731' });
  await tested(at, 3 * D + 170, 'drmeera', v.id, 'cbc', { values: { hb: '13.8', wbc: '14200', plt: '240000' }, plain: 'White cells are high, which means the body is fighting an infection' });
  await tested(at, 3 * D + 170, 'drmeera', v.id, 'crp', { values: { crp: '86' }, plain: 'This also points to an infection' });
  await tested(at, 3 * D + 170, 'drmeera', v.id, 'usg', { picture: 'usg', findings: 'The appendix is swollen, 11 mm across, and does not flatten under pressure. A little fluid around it. No abscess. Liver, gall bladder and both kidneys are normal.', conclusion: 'Inflamed appendix, 11 mm. No abscess', plain: 'The appendix is swollen. This matches the pain', flagged: true });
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
  const w = await at(5 * D, 'reception', 'visit.admit', { patientId: latha, bedId: beds.T02, doctorId: ids.get('drarjun'), reason: 'Severe dehydration', policy: { insurerId: firms.star, insurer: 'Star Health', number: 'SAMPLE-5470', sumLeft: 200000_00, roomCap: 4000_00, proportionate: true, copay: 10 } });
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
    const x = await at(ago, 'reception', 'visit.admit', { patientId: id, bedId: beds[bed], doctorId: ids.get(i % 2 ? 'drmeera' : 'drarjun'), reason: ['Pneumonia', 'Hip fracture care', 'Dengue fever', 'Heart failure', 'Kidney stone'][i], policy: insured ? { insurerId: firms[['', '', 'hdfc', 'star', 'hdfc'][i]], insurer: 'By id', number: 'SAMPLE-' + (5511 + i), sumLeft: 300000_00, roomCap: i === 2 ? null : 4000_00, proportionate: true, copay: 0 } : null });
    const [c] = await store.find('claims', { visit_id: x.id });
    if (i === 2) { await at(ago - 20, 'insurance', 'claim.send', { id: c.id, amount: 40000_00 }); await at(ago - 60, 'insurance', 'claim.approve', { id: c.id, amount: 40000_00, reference: 'PA-9120' }); }
    if (i === 3) { await at(84, 'insurance', 'claim.send', { id: c.id, amount: 150000_00 }); await at(40, 'insurance', 'claim.query', { id: c.id, text: 'Send the ECG and the first consultation paper' }); }
    if (i < 4) { await at(ago - 30, 'billing', 'charge.add', { visitId: x.id, code: 'nursing_day', qty: i + 1 }); await at(ago - 30, 'billing', 'charge.add', { visitId: x.id, code: 'visit_day', qty: i + 1 });
      await at(180 - i * 30, 'nurse', 'vitals.add', { visitId: x.id, sys: 118 + i * 9, dia: 76 + i * 3, pulse: 78 + i * 6, spo2: i === 3 ? 93 : 97, temp: 36.9 + (i === 2 ? 1.6 : 0.1) });
      const { order } = await at(ago - 40, i % 2 ? 'drmeera' : 'drarjun', 'order.add', { visitId: x.id, code: i === 3 ? 'panto40' : 'para650', dose: '1', times: ['08:00', '14:00', '20:00'], days: i + 3, food: 'after' });
      await at(ago - 55, 'pharmacy', 'order.dispense', { id: order.id });
      for (const d of await store.find('doses', { visit_id: x.id })) if (d.due_at < now - 30 * MIN) await store.update('doses', d.id, { given_at: d.due_at + 9 * MIN, given_by: nurse });
      await at(D * (i % 3), 'billing', 'pay.desk', { visitId: x.id, amount: [8000, 3000, 5000, 20000][i] * 100, method: i % 2 ? 'upi' : 'cash', payer: name }); }
    if (i === 0) {
      await tested(at, ago - 60, 'drarjun', x.id, 'xray', { picture: 'chest', findings: 'A patch in the lower part of the right lung. The left lung is clear. The heart is normal in size.', conclusion: 'Pneumonia, lower right lung', plain: 'There is an infection in the lower right lung. The medicines are for this', flagged: true });
      await at(35, 'drarjun', 'order.add', { visitId: x.id, code: 'xray', reason: 'Is the right lung clearing?' });
    }
    if (i === 1) await tested(at, 75, 'drmeera', x.id, 'xray', { picture: 'chest', reason: 'Before the operation', stop: 'check' });
    if (i === 2) { await tested(at, D + 60, 'drarjun', x.id, 'dengue', { values: { dengue: 'Positive', plt: '96000' }, plain: 'This is dengue. Platelets are low, so we check them every day' }); await tested(at, 70, 'drarjun', x.id, 'cbc', { values: { hb: '14.1', rbc: '4.8', hct: '43', mcv: '88', wbc: '3900', plt: '82000' }, reason: 'Daily platelet count', stop: 'check' }); }
    if (i === 4) { const { order } = await at(20, 'drarjun', 'order.add', { visitId: x.id, code: 'usg', reason: 'Size and place of the stone' }); await at(15, 'imaging', 'scan.plan', { id: order.id, at: Math.ceil((now + 40 * MIN) / (15 * MIN)) * 15 * MIN, place: 'Ultrasound room' }); }
    if (i === 1) await at(18, 'drmeera', 'order.add', { visitId: x.id, code: 'panto40', dose: '1', times: ['07:00'], days: 5, food: 'before' });
    if (i === 3) { await tested(at, 65, 'drmeera', x.id, 'lytes', { values: { na: '134', k: '6.4', cl: '101' }, urgent: true, stop: 'check' }); await at(12, 'drmeera', 'order.add', { visitId: x.id, code: 'kft', urgent: true, reason: 'Potassium is very high' }); }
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
  // Just after midnight, today's patients came a moment ago and not yesterday.
  const today0 = Math.floor((now - Date.parse(today + 'T00:00:00+05:30')) / MIN);
  for (const [i, id] of [...queue, mine.id].entries()) { await store.update('visits', id, { created_at: now - (300 - i) * MIN }); await at(Math.min(50 - i * 6, today0), 'reception', 'visit.arrive', { visitId: id }); }
  await at(Math.min(8, today0), 'drarjun', 'opd.call', { visitId: queue[0] });

  await newer(store, now, ids, at, { beds, suresh: v.id });
  await leadership(store, now, ids, at);
  await ambulances(store, now, ids, at, suresh);
  await at(30, 'insurance', 'claim.ask', { id: claim.id, text: 'The insurer wants a photo ID for Suresh before it pays. A clear photo of the Aadhaar card, PAN card or passport is enough.', kinds: ['id_proof'] });
  await at(D, 'asha', 'policy.save', { patientId: asha, insurerId: firms.newindia, insurer: 'New India', tpa: '', number: 'SAMPLE-7712', sumLeft: 500000_00, roomCap: 5000_00, proportionate: true, copay: 0, validTo: dayOf(now + 200 * DAY) });
  const [stone] = await store.find('visits', { reason: 'Kidney stone' });
  await store.insert('operations', { id: newId(), visit_id: stone.id, patient_id: stone.patient_id, doctor_id: ids.get('drmeera'), theatre: 'Theatre 1', name: 'Kidney stone removal', code: 'stone', start_at: Math.min(Math.ceil((now + 90 * MIN) / (30 * MIN)) * 30 * MIN, Date.parse(dayOf(now) + 'T23:30:00+05:30')), minutes: 75, status: 'planned', checks: ['identity', 'consent'], created_at: now - 20 * MIN });

  // The claims desks of the two companies that answer inside the sample. Added last, because they are not hospital staff.
  for (const [key, name, firm] of [['insurer', 'Farida Contractor', 'star'], ['insurer2', 'Mohit Bansal', 'hdfc']] as const) await store.update('users', (await user(key, name, 'insurer', 'Claims officer, sample')).id, { insurer_id: firms[firm] });

  await lifetimes(store, now, ids.get('reception')!);
  await busyMonths(store, now, ids, beds, person);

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

interface Told { values?: Record<string, string>; picture?: keyof typeof SAMPLE_PICTURES; findings?: string; conclusion?: string; plain?: string; flagged?: boolean; urgent?: boolean; reason?: string; /** Leaves the report waiting for the doctor who signs. */ stop?: 'check' }
/** A blood test or scan from the order to the signed report, by the people who really do each step. */
async function tested(at: At, ago: number, doctor: string, visitId: string, code: string, x: Told, order?: string) {
  const id = order ?? (await at(ago, doctor, 'order.add', { visitId, code, urgent: x.urgent, reason: x.reason })).order.id as string;
  if (x.values) {
    await at(ago - 10, 'lab', 'order.take', { id });
    await at(ago - 45, 'lab', 'test.enter', { id, values: Object.entries(x.values).map(([key, value]) => ({ key, value })), plain: x.plain, sure: true });
    if (!x.stop) await at(ago - 52, 'drleela', 'report.sign', { id });
  } else {
    await at(ago - 20, 'imaging', 'scan.start', { id, answers: { pregnant: 'no', form_f: 'no' } });
    await at(ago - 25, 'imaging', 'picture.add', { orderId: id, mime: 'image/webp', data: SAMPLE_PICTURES[x.picture!], note: code === 'xray' ? 'From the front' : undefined });
    await at(ago - 30, 'imaging', 'scan.send', { id });
    if (!x.stop) await at(ago - 52, 'drkiran', 'report.sign', { id, scan: { findings: x.findings, conclusion: x.conclusion, plain: x.plain, flagged: !!x.flagged } });
  }
  if (!x.stop) await at(ago - 58, doctor, 'report.seen', { id });
}

/** Finished visits from earlier in the year, made by the same steps as any other visit. */
async function earlier(at: At, now: number, x: { suresh: string; asha: string; drarjun: string }) {
  type Past = [days: number, who: string, reason: string, diagnosis: string, advice: string, tests: [code: string, told: Told][], medicines: [code: string, times: string[], days: number, food: 'before' | 'after' | 'any'][]];
  const past: Past[] = [
    [330, x.suresh, 'Yearly health check', 'Healthy for his age. Cholesterol a little high', 'Walk for half an hour every day and eat less fried food. Come back in a year.', [['lipid', { values: { chol: '228', ldl: '148', hdl: '44', tg: '142' }, plain: 'Cholesterol is a little high. Food and walking can bring it down' }], ['sugar', { values: { sugar: '96' }, plain: 'Your sugar is normal' }], ['cbc', { values: { hb: '14.6', wbc: '7200', plt: '260000' }, plain: 'Your blood count is normal' }], ['ecg', { picture: 'ecg', findings: 'Regular rhythm, 74 per minute. No sign of strain or an old heart attack.', conclusion: 'Normal ECG', plain: 'Your heart rhythm is normal' }]], []],
    [150, x.suresh, 'Knee pain after a long walk', 'Strained knee, no fracture', 'Rest the knee for a week. Use an ice pack for ten minutes, twice a day.', [], [['para650', ['09:00', '21:00'], 5, 'after']]],
    [240, x.asha, 'Tiredness for a month', 'Mild anaemia from low iron', 'Eat green leaves, dates and lentils. Take the iron tablets you were given for three months.', [['cbc', { values: { hb: '10.4', rbc: '4.1', hct: '33', mcv: '76', wbc: '6900', plt: '280000' }, plain: 'Your blood is a little low in iron. This explains the tiredness' }]], []],
    [120, x.asha, 'Iron check after three months', 'Anaemia has healed', 'The iron level is good again. You can stop the tablets.', [['cbc', { values: { hb: '12.9', rbc: '4.4', hct: '39', mcv: '86', wbc: '7100', plt: '260000' }, plain: 'Your blood count is normal now' }]], []],
    [45, x.asha, 'Stomach burning at night', 'Acidity', 'Eat dinner two hours before sleeping and avoid spicy food for two weeks.', [], [['panto40', ['07:00'], 14, 'before']]],
  ];
  for (const [days, patientId, reason, diagnosis, advice, tests, medicines] of past) {
    const D = days * 24 * 60, v = await at(D + 60, 'reception', 'visit.book', { patientId, doctorId: x.drarjun, date: dayOf(now - (D + 60) * MIN), reason });
    await at(D + 60, 'reception', 'visit.arrive', { visitId: v.id }); await at(D + 40, 'drarjun', 'opd.call', { visitId: v.id });
    const orders: [string, string, Told][] = [], tablets: string[] = [];
    for (const [code, told] of tests) orders.push([(await at(D + 35, 'drarjun', 'order.add', { visitId: v.id, code })).order.id, code, told]);
    for (const [code, times, n, food] of medicines) tablets.push((await at(D + 34, 'drarjun', 'order.add', { visitId: v.id, code, dose: '1', times, days: n, food })).order.id);
    await at(D + 30, 'drarjun', 'opd.finish', { visitId: v.id, diagnosis, advice });
    for (const [id, code, told] of orders) await tested(at, D + 29, 'drarjun', v.id, code, told, id);
    for (const id of tablets) await at(D + 10, 'pharmacy', 'order.dispense', { id });
    const { bill, patient } = await at(D - 30, 'billing', 'bill', { visitId: v.id });
    if (bill.due > 0) await at(D - 30, 'billing', 'pay.desk', { visitId: v.id, amount: bill.due, method: 'upi', payer: patient.name });
  }
}

/**
 * Three months of finished visits, so reports and charts look like a hospital at work. These are written straight to the
 * store: made step by step they would keep a phone waiting at the start. Nothing here is open, so no desk has work from it.
 */
async function busyMonths(store: Store, now: number, ids: Map<string, string>, beds: Record<string, string>, person: (key: string, name: string, dob: string, sex: string, phone: string, x?: { days?: number }, login?: boolean) => Promise<string>) {
  let s = 7; const any = (n: number) => Math.floor((s = s * 48271 % 2147483647) / 2147483647 * n);
  const names = ['Ananya Shenoy', 'Ramesh Babu', 'Fatima Sheikh', 'Joseph Pinto', 'Savitri Devi', 'Manjunath Hegde', 'Pooja Nayak', 'Irfan Ahmed', 'Kavitha Reddy', 'Deepak Joshi', 'Lalitha Murthy', 'Santosh Kamath', 'Nirmala Pai', 'Abdul Rahman', 'Geetha Krishnan', 'Vinod Kumar', 'Rekha Bhandari', 'Peter Fernandes', 'Usha Rani', 'Mahesh Gowda', 'Sneha Kulkarni', 'Yusuf Ali', 'Padma Iyengar', 'Rohit Shah'], women = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
  const patients: string[] = []; for (const [i, name] of names.entries()) patients.push(await person('b' + i, name, `${1945 + any(60)}-${String(1 + any(12)).padStart(2, '0')}-${String(1 + any(28)).padStart(2, '0')}`, women.includes(i) ? 'female' : 'male', '98460001' + String(10 + i), { days: 120 }, false));
  const price = new Map((await store.find('tariff')).map(t => [t.id as string, t])), by = ids.get('billing')!, insurers = await store.find('insurers'); let receipt = 0;
  const charge = (visit_id: string, code: string, qty: number, at: number, amount = price.get(code)!.price) => store.insert('charges', { id: newId(), visit_id, label: price.get(code)!.label, category: price.get(code)!.category, qty, amount: amount * qty, payable: price.get(code)!.payable, by_id: by, created_at: at }).then(() => amount * qty);
  const pay = (visit_id: string, payer: string, amount: number, at: number) => store.insert('payments', { id: newId(), visit_id, payer, amount, method: ['upi', 'upi', 'upi', 'cash', 'card'][any(5)], status: 'paid', receipt: `R25${String(++receipt).padStart(5, '0')}`, created_at: at, paid_at: at });
  const see: [key: string, days: number[], fee: number, from: number, reasons: string[]][] = [['drarjun', [0, 1, 2, 3, 4, 5, 6], 600, 8, ['Fever', 'Sugar check', 'Blood pressure check', 'Cough and cold']], ['drmeera', [1, 2, 3, 4, 5, 6], 800, 10, ['Stomach pain', 'Wound check']], ['drfathima', [1, 2, 3, 4, 5, 6], 600, 9, ['Fever', 'Vaccine advice']], ['drvikram', [1, 3, 5], 1000, 16, ['Chest pain', 'Heart check']]];
  const tests = ['cbc', 'sugar', 'lipid', 'thyroid', 'kft', 'xray', 'ecg', 'hba1c'], medicines = ['para650', 'panto40', 'amlo5', 'metf500'];
  for (let ago = 92; ago > 0; ago--) {
    const day = dayOf(now - ago * DAY), start = Date.parse(day + 'T00:00:00+05:30'), week = new Date(start + DAY / 2).getUTCDay();
    for (const [key, days, fee, from, reasons] of see) if (days.includes(week)) for (let token = 1, n = key === 'drarjun' ? 2 + any(3) : 1 + any(2); token <= n; token++) {
      const k = any(names.length), at = start + (from * 60 + token * 35) * MIN, v = await store.insert('visits', { id: newId(), patient_id: patients[k], kind: 'opd', status: 'ended', doctor_id: ids.get(key), reason: reasons[any(reasons.length)], date: day, token_no: 100 + token, created_at: at - 3 * 60 * MIN, arrived_at: at - 20 * MIN, started_at: at, locked_at: at + 25 * MIN, ended_at: at + 45 * MIN });
      let total = await charge(v.id, 'consult', 1, at, fee * 100);
      if (any(3)) total += await charge(v.id, tests[any(tests.length)], 1, at + 10 * MIN);
      if (any(2)) total += await charge(v.id, medicines[any(medicines.length)], 10 + any(3) * 10, at + 20 * MIN);
      await pay(v.id, names[k], total, at + 30 * MIN);
    }
    // Someone goes home on two days out of three, after two to five nights.
    if (ago > 1 && (any(3) || ago === 3)) {
      const k = any(names.length), nights = 2 + any(4), out = start + (11 * 60 + any(240)) * MIN, came = out - nights * DAY, [bed, category, rate] = ([['G06', 'general', 1800], ['T05', 'twin', 3500], ['P04', 'private', 6500], ['G08', 'general', 1800]] as const)[any(4)];
      const insured = any(5) < 3 || ago === 3, operation = any(4) === 0, pick = insurers[any(insurers.length)]!, hand = insurers.filter(x => !x.connected), insurer = out + 9 * DAY < now ? pick : hand[k % hand.length]!;
      const policy = insured ? await store.insert('policies', { id: newId(), patient_id: patients[k], insurer: insurer.name, tpa: insurer.tpa, insurer_id: insurer.id, policy_no: `SAMPLE-${20100 + ago}`, sum_left: 300000_00, room_cap: 5000_00, created_at: came }) : null;
      const v = await store.insert('visits', { id: newId(), patient_id: patients[k], kind: 'ipd', status: 'ended', doctor_id: ids.get(operation ? 'drmeera' : ['drarjun', 'drvikram', 'drfathima'][any(3)]!), bed_id: beds[bed], policy_id: policy?.id ?? null, reason: operation ? 'Planned operation' : ['Dengue fever', 'Pneumonia', 'Chest pain, observation', 'Dehydration'][any(4)], date: dayOf(came), created_at: came, arrived_at: came, started_at: came, locked_at: out - 90 * MIN, ended_at: out });
      await store.insert('stays', { id: newId(), visit_id: v.id, bed_id: beds[bed], category, rate: rate * 100, from_at: came, to_at: out });
      let total = rate * 100 * nights;
      for (const [code, qty] of [['nursing_day', nights], ['visit_day', nights], ['cbc', 2], ['ceft1g', nights * 2], ...(operation ? [['stone', 1], ['ot_hour', 1]] as const : [])] as const) total += await charge(v.id, code, qty, came + 5 * 60 * MIN);
      const covered = insured ? Math.round(total * .8 / 100) * 100 : 0;
      // Insurers pay about nine days after the approval, and keep back 10% as tax. The newest ones are still on their way.
      const tds = Math.round(covered / 1000) * 100, here = out + 9 * DAY < now, ref = `APPROVAL-${20100 + ago}`;
      if (policy) await store.insert('claims', { id: newId(), visit_id: v.id, policy_id: policy.id, stage: here ? 'settled' : 'final_ok', asked: covered, pre_ok: covered, final_asked: covered, final_ok: covered, ...(here ? { received: covered - tds, tds, short: 0 } : {}), log: [{ at: came + 90 * MIN, event: 'pre_sent', amount: covered }, { at: came + 140 * MIN, event: 'pre_ok', amount: covered, note: ref }, { at: out - 240 * MIN, event: 'final_sent', amount: covered }, { at: out - 100 * MIN, event: 'final_ok', amount: covered, note: ref }, ...(here ? [{ at: out + 9 * DAY, event: 'settled', amount: covered - tds, note: `SAMPLE-${30100 + ago}. Tax taken at source ₹${(tds / 100).toLocaleString('en-IN')}` }] : [])], created_at: came });
      await pay(v.id, names[k], total - covered, out - 60 * MIN);
    }
  }
  for (let back = 0; back <= 3; back++) for (const [d, category, payee, rupees] of [[28, 'salaries', 'Salaries of the month', 520000], [12, 'medicines', 'Sri Balaji Pharma Distributors', 64000], [18, 'supplies', 'MedLine Supplies', 38000], [9, 'power_water', 'City electricity board', 41000], [22, 'food', 'Annapurna Caterers', 18000], [15, 'repairs', 'Lift and generator service', 7500]] as const) {
    const [y, m] = dayOf(now).split('-').map(Number) as [number, number, number], at = Date.UTC(y, m - 1 - back, d, 6);
    if (at > now || (!back && category === 'salaries')) continue;
    await store.insert('expenses', { id: newId(), day: dayOf(at), category, payee, amount: rupees * 100, status: 'recorded', by_id: ids.get('admin'), created_at: at });
  }
}

/** Health events from other hospitals, back to the day of birth. Every hospital and event is invented. */
type Event = [day: string, kind: string, title: string, detail: string, place: string, doctor?: string];
const LIVES: Record<string, Event[]> = {
  'Asha Menon': [
    ['1990-09-02', 'birth', 'Born, 2.9 kg', 'Birth certificate number KL-1990-20418. Mother: Radha Menon. Father: Mohan Menon', 'Mother Care Hospital, Kochi', 'Dr Susan Varghese'],
    ['1990-09-04', 'vaccine', 'BCG and first polio drops', 'Given two days after birth', 'Mother Care Hospital, Kochi'], ['1990-12-10', 'vaccine', 'DPT and polio, all three doses', 'October, November and December 1990', 'City Health Centre, Kochi'],
    ['1991-06-15', 'vaccine', 'Measles vaccine', 'Given at nine months', 'City Health Centre, Kochi'], ['1998-03-21', 'visit', 'Chickenpox', 'Healed at home in ten days', 'City Health Centre, Kochi', 'Dr K. Balan'],
    ['2006-07-11', 'vaccine', 'Tetanus booster', 'School health camp', 'City Health Centre, Kochi'], ['2009-08-19', 'stay', 'Broken left arm', 'X-ray and plaster for six weeks. Healed fully', 'Lakeside Clinic, Bengaluru', 'Dr Rohan Das'],
    ['2014-02-03', 'visit', 'Migraine', 'Comes with little sleep. Rest in a dark room helps', 'Lakeside Clinic, Bengaluru', 'Dr Rohan Das'], ['2017-11-28', 'operation', 'Wisdom tooth removed', 'Lower right. No problems after', 'Smile Dental Care, Bengaluru'],
    ['2021-06-08', 'vaccine', 'COVID vaccine, first dose', 'Covishield', 'City Health Centre, Bengaluru'], ['2021-09-02', 'vaccine', 'COVID vaccine, second dose', 'Covishield', 'City Health Centre, Bengaluru'],
    ['2024-05-16', 'test', 'Vitamin D test', '17 ng/mL (30 to 100). Low. Vitamin D once a week for eight weeks', 'Lakeside Clinic, Bengaluru', 'Dr Rohan Das'], ['2025-01-20', 'test', 'Thyroid test', 'TSH 2.1 mIU/L (0.4 to 4.0). Normal', 'Lakeside Clinic, Bengaluru', 'Dr Rohan Das'],
  ],
  'Suresh Kumar': [
    ['1968-04-12', 'birth', 'Born, 3.1 kg', 'Birth certificate number KA-1968-00731. Mother: Kamala Bai. Father: Ramesh Kumar', 'Government Hospital, Mysuru'], ['1968-05-20', 'vaccine', 'BCG and smallpox vaccines', 'Card kept by the family', 'Government Hospital, Mysuru'],
    ['1979-08-05', 'stay', 'Typhoid fever', 'Eight days in hospital. Healed fully', 'Government Hospital, Mysuru'], ['1986-01-17', 'visit', 'Broken wrist, cricket', 'Right wrist, plaster for five weeks', 'Government Hospital, Mysuru'],
    ['1999-10-03', 'visit', 'Allergic to penicillin', 'Rash and swelling one hour after an amoxicillin tablet. Must not take penicillin again', 'Green Cross Hospital, Bengaluru', 'Dr P. Kulkarni'],
    ['2012-06-22', 'test', 'Full health check', 'Sugar and kidneys normal. Blood pressure 134/86', 'Green Cross Hospital, Bengaluru', 'Dr P. Kulkarni'], ['2019-03-09', 'operation', 'Hernia repair', 'Right side, went home the next day', 'Green Cross Hospital, Bengaluru', 'Dr Anil Shah'],
    ['2021-04-14', 'vaccine', 'COVID vaccine, first dose', 'Covishield', 'City Health Centre, Bengaluru'], ['2021-07-10', 'vaccine', 'COVID vaccine, second dose', 'Covishield', 'City Health Centre, Bengaluru'], ['2022-05-02', 'vaccine', 'COVID vaccine, booster', 'Covishield', 'City Health Centre, Bengaluru'],
  ],
  'Prakash Iyer': [['1977-02-11', 'birth', 'Born, 3.0 kg', 'Birth certificate on file', 'Railway Hospital, Chennai'], ['2018-09-12', 'visit', 'Diabetes found', 'Fasting sugar 168 mg/dL. Metformin started', 'Lakeside Clinic, Bengaluru', 'Dr Rohan Das'], ['2025-12-04', 'test', 'HbA1c, three-month sugar', '7.4% (goal below 7%)', 'Lakeside Clinic, Bengaluru', 'Dr Rohan Das']],
  'Shabana Khan': [['1988-12-01', 'birth', 'Born, 2.7 kg', 'Birth certificate on file', 'City Maternity Home, Hyderabad'], ['2016-04-18', 'stay', 'Birth of a son', 'Normal delivery, both well', 'Mother Care Hospital, Bengaluru']],
  'Naveen Bhat': [['1996-05-19', 'birth', 'Born, 3.2 kg', 'Birth certificate on file', 'District Hospital, Udupi'], ['2004-11-02', 'visit', 'Asthma as a child', 'Inhaler until 2010. No attacks since', 'District Hospital, Udupi']],
  'Gopal Hegde': [['1955-01-20', 'birth', 'Born at home', 'Date from the school certificate', 'Sirsi, Karnataka'], ['2011-02-27', 'visit', 'High blood pressure found', 'Amlodipine 5 mg, one every morning', 'Green Cross Hospital, Bengaluru'], ['2023-12-15', 'vaccine', 'Flu vaccine', 'Yearly', 'City Health Centre, Bengaluru']],
  'Rukmini Bai': [['1949-07-08', 'birth', 'Born at home', 'Date from the ration card', 'Hassan, Karnataka'], ['2015-08-30', 'operation', 'Cataract surgery, both eyes', 'Sees well without glasses', 'Drishti Eye Hospital, Bengaluru'], ['2022-01-11', 'test', 'Bone density scan', 'Weak bones. Calcium and vitamin D advised', 'Green Cross Hospital, Bengaluru']],
  'Faisal Khan': [['1982-11-30', 'birth', 'Born, 3.4 kg', 'Birth certificate on file', 'Government Hospital, Mysuru'], ['2013-07-07', 'visit', 'Allergic to ibuprofen', 'Breathing trouble after one tablet. Must avoid painkillers of this kind', 'Lakeside Clinic, Bengaluru', 'Dr Rohan Das']],
  'Mary D’Souza': [['1974-03-15', 'birth', 'Born, 2.8 kg', 'Birth certificate on file', 'St Anne’s Hospital, Mangaluru'], ['2020-10-21', 'stay', 'Heart attack', 'One stent placed. Follow-up every six months', 'Green Cross Hospital, Bengaluru', 'Dr Anil Shah']],
  'Harish Patil': [['1991-06-25', 'birth', 'Born, 3.1 kg', 'Birth certificate on file', 'District Hospital, Hubballi'], ['2022-08-13', 'visit', 'First kidney stone', '4 mm, passed on its own', 'Lakeside Clinic, Bengaluru', 'Dr Rohan Das']],
  'Latha Rao': [['1971-10-10', 'birth', 'Born, 2.9 kg', 'Birth certificate on file', 'Government Hospital, Mysuru'], ['2008-05-05', 'operation', 'Gall bladder removed', 'Keyhole surgery', 'Green Cross Hospital, Bengaluru']],
};
async function lifetimes(store: Store, now: number, by: string) {
  for (const p of await store.find('patients')) for (const [day, kind, title, detail, place, doctor] of LIVES[p.name] ?? []) await store.insert('records', { id: newId(), patient_id: p.id, day, kind, title, detail, place, doctor: doctor ?? null, by_id: p.user_id ?? by, created_at: now - 5 * DAY });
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
  const before = new Date(Date.parse(dayOf(now).slice(0, 7) + '-15T00:00:00Z') - 30 * DAY).toISOString().slice(0, 7), pay: Record<string, number> = { doctor: 140000, nurse: 34000, admin: 72000, reception: 24000, billing: 28000, insurance: 28000, pharmacy: 30000, lab: 27000, imaging: 29000, driver: 21000, support: 18000 };
  for (const u of await store.find('users')) if (pay[u.role]) {
    await store.update('users', u.id, { pay: pay[u.role] * 100 });
    const row = { basic: pay[u.role] * 100, unpaid_days: 0, extra: 0, cut: 0 }, { pf, esi, pt, tax, er_pf, er_esi, net } = workOut(PAY_RULES, before, 30, row);
    await store.insert('payslips', { id: newId(), month: before, user_id: u.id, ...row, pf, esi, pt, tax, er_pf, er_esi, net, status: 'paid', paid_at: now - 24 * DAY, dues_at: now - 17 * DAY });
  }
}

/** One emergency on its way in, one trip home booked for tomorrow, a fare to collect, and two months of finished trips. The second driver is out; the first is free. */
async function ambulances(store: Store, now: number, ids: Map<string, string>, at: At, suresh: string) {
  const cars = await store.find('vehicles', {}, { order: 'number' }), [icu, basic, transport] = cars as [any, any, any], place = { lat: 12.938, lng: 77.627 };
  for (const who of ['driver', 'driver2']) if (!(await store.find('duty', { user_id: ids.get(who), out_at: null })).length) await store.insert('duty', { id: newId(), user_id: ids.get(who), in_at: now - 130 * MIN, out_at: null });
  const { id } = await at(26, 'reception', 'ambulance.ask', { urgent: true, need: 'chest', name: 'Venkatesh Murthy', phone: '9845000511', address: '27, 4th Cross, Koramangala, near the water tank', ...place, note: 'Sixty years old, sweating' });
  await store.update('trips', id, place);
  await at(25, 'reception', 'ambulance.send', { id, vehicleId: icu.id, driverId: ids.get('driver2') });
  for (const [ago, to] of [[24, 'going'], [13, 'there'], [5, 'moving']] as const) await at(ago, 'driver2', 'trip.step', { id, to });
  await at(4, 'driver2', 'trip.state', { id, awake: 'yes', breathing: 'hard', bleeding: false, pulse: 108, spo2: 93, note: 'Oxygen started' });
  await store.update('trips', id, { eta_at: now + 9 * MIN });
  await at(35, 'divya', 'ambulance.ask', { patientId: suresh, urgent: false, way: 'home', at: Date.parse(dayOf(now + DAY) + 'T11:00:00+05:30'), name: 'Suresh Kumar', phone: '9000000013', address: '52, 9th Main, Jayanagar', move: 'wheelchair', kind: 'transport' });
  let s = 11; const any = (n: number) => Math.floor((s = s * 48271 % 2147483647) / 2147483647 * n), people = await store.find('patients', {}, { order: 'created_at', limit: 30 });
  for (let ago = 60; ago > 0; ago -= 1 + any(3)) {
    const p = people[any(people.length)]!, urgent = any(3) > 0, car = urgent ? [icu, basic][any(2)] : transport, t0 = Date.parse(dayOf(now - ago * DAY) + 'T00:00:00+05:30') + (7 * 60 + any(14 * 60)) * MIN, there = t0 + (9 + any(12)) * MIN, km = 3 + any(16), done = there + (15 + any(20)) * MIN, fare = ({ transport: 800, basic: 1500, icu: 3500 } as Record<string, number>)[car.kind]! * 100 + Math.max(0, km - 10) * 25_00;
    await store.insert('trips', { id: newId(), code: 'A' + String(1000 + ago * 7), status: 'done', urgent, way: any(4) || urgent ? 'in' : 'home', patient_id: p.id, by_id: ids.get('reception'), name: p.name, phone: p.phone || '9845000000', address: 'Bengaluru', vehicle_id: car.id, driver_id: ids.get(any(2) ? 'driver' : 'driver2'), km, fare, paid_at: ago > 1 ? done + 20 * MIN : null, method: ago > 1 ? ['upi', 'cash', 'card'][any(3)] : null, created_at: t0, sent_at: t0 + 2 * MIN, going_at: t0 + 3 * MIN, there_at: there, moving_at: there + 5 * MIN, done_at: done });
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
  await at(D + 40, 'admin', 'expense.add', { day: dayOf(now - (D + 40) * MIN), category: 'equipment', payee: 'Two patient monitors, Medisys India', amount: 185000_00 });
  const [rukmini] = await store.find('visits', { reason: 'Hip fracture care' });
  await at(70, 'billing', 'discount.ask', { visitId: rukmini.id, amount: 2000_00, reason: 'The family is short of money. The son has asked for help' });
  const m = await at(2 * D, 'chairman', 'motion.add', { title: 'Buy a second ultrasound machine', text: 'Patients wait up to two days for a scan. A second machine costs about ₹18 lakh and should pay for itself in three years.' });
  await at(D, 'board2', 'motion.vote', { id: m.id, choice: 'yes' });
  const old = await at(20 * D, 'board', 'motion.add', { title: 'Open the pharmacy at night', text: 'Keep one pharmacist on duty from 10 pm to 6 am.' });
  for (const [who, choice] of [['board', 'yes'], ['board2', 'yes'], ['chairman', 'yes']] as const) await at(19 * D, who, 'motion.vote', { id: old.id, choice });
  await at(18 * D, 'chairman', 'motion.close', { id: old.id });
}
