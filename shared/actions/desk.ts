import { z } from 'zod';
import { action, audit, DAY, dayOf, fail, hospitalOf, must, needs, newId, visitFor, zId, zMoney, zPhone, zText, type Ctx, type Role, zDate } from '../kernel';
import { addCharge, advance, billFor, createSteps, finish, FINAL_LIMIT, PREAUTH_LIMIT, start } from '../journey';
import type { Row } from '../schema';
import { rupees } from '../format';
import { createPatient, checkBirth } from './account';
import { summary } from './clinical';
import { GROUPS } from '../groups';
import { PAPER_KINDS, savePolicy, zPolicy } from './insurance';
import { settlePayment } from './patient';

const BASIC_PAPERS = ['insurance_card', 'id_proof'];
export const openTask = (ctx: Ctx, t: Row) => ctx.db.insert('tasks', { id: newId(), status: 'open', by_id: ctx.user!.id, created_at: ctx.now, limit_min: 15, ...t });

const claimFor = async (ctx: Ctx, id: string) => {
  const claim = await must(ctx, 'claims', id);
  return { claim, ...(await visitFor(ctx, claim.visit_id, 'bill')) };
};
const moveClaim = (ctx: Ctx, claim: Row, patch: Row, event: string, amount?: number, note?: string) =>
  ctx.db.update('claims', claim.id, { ...patch, log: [...claim.log, { at: ctx.now, event, amount: amount ?? null, note: note ?? null }] });

/** A claim with the stay and the patient it belongs to. */
export interface OpenClaim { claim: Row; visit: Row; patient: Row }
// The insurer's four answers. The insurance desk records them by hand, or a connected company gives them itself, by the same rules.
export async function askAbout(ctx: Ctx, { claim }: OpenClaim, text: string) {
  if (!['pre_sent', 'final_sent'].includes(claim.stage)) fail('This claim is not with the insurer');
  return moveClaim(ctx, claim, { query: text }, 'query', undefined, text);
}
export async function approve(ctx: Ctx, { claim, visit, patient }: OpenClaim, amount: number, reference: string, note = reference) {
  if (claim.query) fail('Reply to the insurer’s question first');
  const final = claim.stage === 'final_sent';
  if (!final && claim.stage !== 'pre_sent') fail('This claim is not with the insurer');
  if (amount > (final ? claim.final_asked : claim.asked)) fail('This is more than the amount asked for');
  if (!final && amount < (claim.pre_ok ?? 0)) fail('The insurer has already approved more than this');
  await moveClaim(ctx, claim, final ? { stage: 'final_ok', final_ok: amount, clock_at: null, ask: null, ask_kinds: [] } : { stage: 'pre_ok', pre_ok: amount, clock_at: null }, final ? 'final_ok' : 'pre_ok', amount, note);
  // What this stay used comes off the cover the patient has on file for next time.
  if (final) { const filed = await ctx.db.get('policies', (await ctx.db.get('policies', claim.policy_id))?.from_id); if (filed) await ctx.db.update('policies', filed.id, { sum_left: Math.max(0, filed.sum_left - amount) }); }
  await audit(ctx, final ? 'final_approved' : 'preauth_approved', patient.id, `${amount / 100} ${reference}`);
  await finish(ctx, visit.id, final ? 'insurer' : 'preauth');
  await advance(ctx, visit.id);
  return {};
}
export async function reject(ctx: Ctx, { claim, visit, patient }: OpenClaim, reason: string) {
  if (!['pre_sent', 'final_sent'].includes(claim.stage)) fail('This claim is not with the insurer');
  // When only the request for more is refused, the first approval still stands.
  if (claim.stage === 'pre_sent' && claim.pre_ok != null) { await moveClaim(ctx, claim, { stage: 'pre_ok', clock_at: null, query: null }, 'more_refused', undefined, reason); await audit(ctx, 'claim_more_refused', patient.id, reason); return {}; }
  await moveClaim(ctx, claim, { stage: 'rejected', clock_at: null, query: null }, 'rejected', undefined, reason);
  await audit(ctx, 'claim_rejected', patient.id, reason);
  await finish(ctx, visit.id, 'preauth');
  if (visit.locked_at) await finish(ctx, visit.id, 'insurer');
  await advance(ctx, visit.id);
  return {};
}
/** What reached the bank, and the tax the insurer took at source. Anything else that is missing stays open until it is paid or given up. */
export async function settle(ctx: Ctx, { claim, patient }: OpenClaim, reference: string, x: { received?: number; tds?: number; note?: string } = {}) {
  if (claim.stage !== 'final_ok') fail('This claim has no final approval yet');
  const tds = x.tds ?? 0, received = x.received ?? claim.final_ok - tds, short = claim.final_ok - tds - received;
  if (short < 0) fail('This is more than the approved amount');
  if (short > 0 && !x.note) fail('Write why the insurer paid less');
  await audit(ctx, 'claim_settled', patient.id, `${received / 100} ${reference}`);
  return moveClaim(ctx, claim, { stage: 'settled', received, tds, short, short_state: short ? 'open' : null }, 'settled', received, [reference, tds && `Tax taken at source ${rupees(tds)}`, short && `Short by ${rupees(short)}: ${x.note}`].filter(Boolean).join('. '));
}

/** The end of a short payment. */
export async function payRest(ctx: Ctx, { claim, patient }: OpenClaim, end: 'paid' | 'left', note: string) {
  if (claim.short_state !== 'open') fail('Nothing is missing on this claim');
  await audit(ctx, end === 'paid' ? 'claim_short_paid' : 'claim_short_left', patient.id, `${claim.short / 100} ${note}`);
  return moveClaim(ctx, claim, { short_state: end, ...(end === 'paid' ? { received: claim.received + claim.short } : {}) }, end === 'paid' ? 'short_paid' : 'short_left', claim.short, note);
}
/** Approved money that has not arrived, by company and by how long it has been waiting. */
async function moneyAtInsurers(ctx: Ctx) {
  const open = [...await ctx.db.find('claims', { stage: 'final_ok' }), ...await ctx.db.find('claims', { short_state: 'open' })], names = new Map((await ctx.db.find('policies', { id: [...new Set(open.map(c => c.policy_id as string))] })).map(p => [p.id, p.insurer as string]));
  const all = new Map<string, { insurer: string; claims: number; amount: number; /** Up to 15 days, 16 to 30, 31 to 60, and longer. */ ages: number[]; days: number }>();
  for (const c of open) {
    const name = names.get(c.policy_id)!, x = all.get(name) ?? { insurer: name, claims: 0, amount: 0, ages: [0, 0, 0, 0], days: 0 }, amount = c.stage === 'final_ok' ? c.final_ok : c.short;
    const days = Math.floor((ctx.now - ((c.log as Row[]).findLast(e => e.event === 'final_ok')?.at ?? c.created_at)) / DAY);
    x.claims++; x.amount += amount; x.ages[days <= 15 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : 3]! += amount; x.days = Math.max(x.days, days); all.set(name, x);
  }
  return [...all.values()].sort((a, b) => b.days - a.days || b.amount - a.amount);
}

const zPatient = z.object({ name: zText(80), phone: zPhone, dob: zDate('Choose the date of birth'), sex: z.enum(['female', 'male', 'other']), blood: z.enum(['', ...GROUPS]).optional(), allergies: z.array(z.string().trim().toLowerCase().max(40)).max(20), abha: z.string().regex(/^(\d{14})?$/, 'An ABHA number has 14 digits').optional() });
const zAdmit = z.object({ patientId: zId, bedId: zId, doctorId: zId, reason: zText(200), policy: zPolicy.nullable(), policyId: zId.optional() });

async function admit(ctx: Ctx, i: z.infer<typeof zAdmit>): Promise<Row> {
  await needs(ctx, 'wards');
  const p = await must(ctx, 'patients', i.patientId), bed = await must(ctx, 'beds', i.bedId), d = await must(ctx, 'users', i.doctorId);
  if (p.joined_to) fail('This file was joined to another one. Open that one');
  if (d.role !== 'doctor' || !d.active) fail('Choose a doctor');
  if (bed.status !== 'free') fail('This bed is not free any more. Choose another');
  if ((await ctx.db.find('visits', { patient_id: p.id, kind: 'ipd', ended_at: null })).length) fail('This patient is already admitted');
  // The stay keeps its own copy of the policy, so later changes on file never rewrite an old bill.
  let policy: Row | null = null;
  if (i.policy || i.policyId) {
    await needs(ctx, 'insurance');
    const filed = i.policyId ? await must(ctx, 'policies', i.policyId) : await savePolicy(ctx, p.id, i.policy!);
    if (filed.patient_id !== p.id || !filed.on_file) fail('This policy belongs to someone else', 'forbidden', 403);
    if (filed.valid_to && filed.valid_to < dayOf(ctx.now)) fail('This policy has expired. Add the renewed one');
    policy = await ctx.db.insert('policies', { ...filed, id: newId(), on_file: false, from_id: filed.id, created_at: ctx.now });
  }
  const v = await ctx.db.insert('visits', { id: newId(), patient_id: p.id, kind: 'ipd', status: 'admitted', doctor_id: d.id, bed_id: bed.id, reason: i.reason, date: dayOf(ctx.now), policy_id: policy?.id ?? null, created_at: ctx.now, arrived_at: ctx.now });
  await ctx.db.insert('stays', { id: newId(), visit_id: v.id, bed_id: bed.id, category: bed.category, rate: bed.rate, from_at: ctx.now });
  await ctx.db.update('beds', bed.id, { status: 'occupied' });
  await createSteps(ctx, v, !!policy);
  await finish(ctx, v.id, 'admit'); await start(ctx, v.id, 'care');
  if (policy) {
    await start(ctx, v.id, 'preauth');
    await ctx.db.insert('claims', { id: newId(), visit_id: v.id, policy_id: policy.id, stage: 'to_send', created_at: ctx.now, log: [{ at: ctx.now, event: 'opened' }] });
  }
  await openTask(ctx, { patient_id: p.id, visit_id: v.id, kind: 'escort', place: `${bed.ward}, ${bed.number}`, role: 'support' });
  await audit(ctx, 'admitted', p.id, `${bed.ward} ${bed.number}`);
  return v;
}
export const desk = {
  // Reception
  'desk.today': action(['reception'], z.object({}), async ctx => ({
    now: ctx.now,
    opd: await Promise.all((await ctx.db.find('visits', { kind: 'opd', date: dayOf(ctx.now) }, { order: 'created_at' })).filter(v => v.status !== 'cancelled').map(v => summary(ctx, v))),
    ipd: await Promise.all((await ctx.db.find('visits', { kind: 'ipd', ended_at: null }, { order: 'created_at' })).map(v => summary(ctx, v))),
  })),
  'patients.search': action(['reception'], z.object({ q: z.string().trim().max(60) }), async (ctx, { q }) => {
    if (q.length < 3) return [];
    return (await ctx.db.find('patients', { joined_to: null }, { like: [['name', 'uhid', 'phone'], q], order: 'created_at', desc: true, limit: 20 }))
      .map(p => ({ id: p.id, name: p.name, uhid: p.uhid, phone: p.phone, dob: p.dob, sex: p.sex, unknown: p.unknown }));
  }),
  'patient.create': action(['reception'], zPatient, async (ctx, i) => {
    const p = await createPatient(ctx, i);
    const [u] = await ctx.db.find('users', { phone: i.phone });
    if (u) await ctx.db.update('patients', p.id, { user_id: u.id });
    await audit(ctx, 'patient_registered', p.id);
    return p;
  }),
  /** Everything on a patient's file that the front desk may correct. Also how an unknown patient gets a name. */
  'patient.get': action(['reception'], z.object({ id: zId }), async (ctx, { id }) => { const p = await must(ctx, 'patients', id); await audit(ctx, 'patient_opened', id); return { id: p.id, name: p.name, uhid: p.uhid, phone: p.phone, dob: p.dob, sex: p.sex, blood: p.blood, allergies: p.allergies as string[], abha: p.abha, unknown: p.unknown as boolean } as Row; }),
  'patient.update': action(['reception'], zPatient.extend({ id: zId }), async (ctx, { id, ...i }) => {
    const p = await must(ctx, 'patients', id);
    checkBirth(ctx, i.dob);
    const gone = (p.allergies as string[]).filter(a => !i.allergies.includes(a));
    if (gone.length) fail(`Only a doctor or nurse can remove an allergy: ${gone.join(', ')}`);
    // The phone number decides who can open this record, so a new number moves that access too.
    const [u] = p.phone === i.phone ? [] : await ctx.db.find('users', { phone: i.phone });
    await audit(ctx, 'patient_changed', id, p.phone === i.phone ? null : 'Phone number changed');
    await ctx.db.update('patients', id, { ...i, blood: i.blood || null, abha: i.abha || null, unknown: false, ...(p.phone === i.phone ? {} : { user_id: u?.id ?? null }) });
    return {};
  }),
  /** For someone who arrives unconscious or alone: a bed and a doctor first, the name later. */
  'patient.emergency': action(['reception', 'nurse'], z.object({ name: z.string().trim().max(80).optional(), sex: z.enum(['female', 'male', 'other']), age: z.number().int().min(0).max(120).nullable(), bedId: zId, doctorId: zId, reason: zText(200) }), async (ctx, i) => {
    const p = await createPatient(ctx, { name: i.name || `Unknown ${({ female: 'woman', male: 'man', other: 'person' })[i.sex]}${i.age == null ? '' : `, about ${i.age}`}`, phone: '', sex: i.sex, dob: i.age == null ? null : `${Number(dayOf(ctx.now).slice(0, 4)) - i.age}-01-01` });
    await ctx.db.update('patients', p.id, { unknown: true });
    await audit(ctx, 'emergency_registered', p.id);
    const v = await admit(ctx, { patientId: p.id, bedId: i.bedId, doctorId: i.doctorId, reason: i.reason, policy: null });
    const bed = await must(ctx, 'beds', i.bedId);
    await openTask(ctx, { patient_id: p.id, visit_id: v.id, kind: 'emergency_in', place: `${bed.ward}, ${bed.number}`, role: 'doctor', urgent: true, limit_min: 5 });
    return { patientId: p.id as string, visitId: v.id as string, uhid: p.uhid as string };
  }),
  /** Joins an emergency record to the person's real one once they are known, so nobody has two files. */
  'patient.merge': action(['reception'], z.object({ fromId: zId, toId: zId }), async (ctx, { fromId, toId }) => {
    const from = await must(ctx, 'patients', fromId), to = await must(ctx, 'patients', toId);
    if (!from.unknown || from.id === to.id || to.unknown) fail('Only an emergency record can be joined to a known patient');
    if (from.joined_to || to.joined_to) fail('One of these files was already joined to another one');
    if (from.blood && to.blood && from.blood !== to.blood) fail(`The blood groups differ, ${from.blood} and ${to.blood}. Check that this is the same person`);
    if ((await ctx.db.find('visits', { patient_id: to.id, kind: 'ipd', ended_at: null })).length) fail('That patient is already admitted. Check that this is the same person');
    for (const t of ['visits', 'orders', 'pictures', 'operations', 'documents', 'tasks', 'policies', 'blood_requests', 'attenders', 'trips', 'records', 'consents'] as const) for (const r of await ctx.db.find(t, { patient_id: from.id })) await ctx.db.update(t, r.id, { patient_id: to.id });
    await ctx.db.update('patients', to.id, { blood: to.blood ?? from.blood, allergies: [...new Set([...to.allergies, ...from.allergies])] });
    await ctx.db.update('patients', from.id, { name: `Joined to ${to.uhid}`, joined_to: to.id });
    await audit(ctx, 'patient_joined', to.id, from.uhid);
    return {};
  }),
  /** Bookings from today on, so the desk can call people and move them. */
  'bookings.list': action(['reception'], z.object({}), async ctx => Promise.all((await ctx.db.find('visits', { kind: 'opd', status: 'booked' }, { since: ['date', dayOf(ctx.now)], order: 'date', limit: 400 })).map(async (v): Promise<Row> => {
    const p = (await ctx.db.get('patients', v.patient_id))!, d = (await ctx.db.get('users', v.doctor_id))!;
    const away = (await ctx.db.find('leaves', { user_id: d.id, status: 'approved' })).some(l => l.from_day <= v.date && l.to_day >= v.date);
    return { id: v.id, date: v.date, token: v.token_no, reason: v.reason, away, patient: { id: p.id, name: p.name, phone: p.phone }, doctor: { id: d.id, name: d.name } };
  }))),
  'visit.arrive': action(['reception'], z.object({ visitId: zId }), async (ctx, { visitId }) => {
    const v = await must(ctx, 'visits', visitId);
    if (v.kind !== 'opd' || v.status !== 'booked') fail('This patient has already checked in');
    if (v.date !== dayOf(ctx.now)) fail('This booking is for another day');
    await ctx.db.update('visits', visitId, { status: 'arrived', arrived_at: ctx.now });
    await addCharge(ctx, visitId, 'consult', 1, ctx.now, (await ctx.db.get('users', v.doctor_id))?.fee);
    await finish(ctx, visitId, 'arrive'); await start(ctx, visitId, 'consult');
    return {};
  }),
  'beds': action(['reception', 'nurse', 'support', 'admin'], z.object({}), async ctx => {
    const open = await ctx.db.find('visits', { kind: 'ipd', ended_at: null });
    return Promise.all((await ctx.db.find('beds', { status: ['free', 'occupied', 'cleaning'] }, { order: 'number' })).map(async (b): Promise<Row> => {
      const v = open.find(x => x.bed_id === b.id);
      return { ...b, visitId: v?.id ?? null, status: b.status, patient: v ? (await ctx.db.get('patients', v.patient_id))!.name : null, leaving: v ? v.status !== 'admitted' : false };
    }));
  }),
  'visit.admit': action(['reception'], zAdmit, admit),
  'visit.move': action(['reception'], z.object({ visitId: zId, bedId: zId }), async (ctx, i) => {
    const v = await must(ctx, 'visits', i.visitId), bed = await must(ctx, 'beds', i.bedId);
    if (v.kind !== 'ipd' || v.status !== 'admitted') fail('This patient cannot be moved now');
    if (bed.status !== 'free') fail('This bed is not free any more. Choose another');
    for (const s of await ctx.db.find('stays', { visit_id: v.id, to_at: null })) await ctx.db.update('stays', s.id, { to_at: ctx.now });
    await ctx.db.insert('stays', { id: newId(), visit_id: v.id, bed_id: bed.id, category: bed.category, rate: bed.rate, from_at: ctx.now });
    const old = (await ctx.db.get('beds', v.bed_id))!;
    await ctx.db.update('beds', old.id, { status: 'cleaning' }); await ctx.db.update('beds', bed.id, { status: 'occupied' });
    await ctx.db.update('visits', v.id, { bed_id: bed.id });
    await openTask(ctx, { bed_id: old.id, kind: 'bed_cleaning', place: `${old.ward}, ${old.number}`, role: 'support', limit_min: 30 });
    await openTask(ctx, { patient_id: v.patient_id, visit_id: v.id, kind: 'escort', place: `${bed.ward}, ${bed.number}`, role: 'support' });
    await audit(ctx, 'bed_changed', v.patient_id, `${old.number} to ${bed.number}`);
    return {};
  }),

  // Billing
  'bills.list': action(['billing', 'reception'], z.object({}), async ctx => {
    // Recent leavers stay listed, so a payment that arrives late can still be refunded.
    const visits = [...await ctx.db.find('visits', { ended_at: null, kind: 'ipd' }), ...await ctx.db.find('visits', { kind: 'ipd' }, { since: ['ended_at', ctx.now - 7 * DAY] }), ...(await ctx.db.find('visits', { kind: 'opd', date: dayOf(ctx.now) })).filter(v => v.arrived_at)];
    return Promise.all(visits.map(async v => { const { bill } = await billFor(ctx, v); return <Row>{ ...(await summary(ctx, v)), locked: !!v.locked_at, ended: !!v.ended_at, total: bill.total, insurer: bill.insurer, insurerStatus: bill.insurerStatus, you: bill.you, due: bill.due }; }));
  }),
  'charge.add': action(['billing', 'nurse'], z.object({ visitId: zId, code: zId, qty: z.number().int().min(1).max(200) }), async (ctx, i) => {
    const v = await must(ctx, 'visits', i.visitId), t = await must(ctx, 'tariff', i.code);
    if (v.locked_at || v.ended_at) fail('The final bill is closed, so charges cannot be added');
    if (!v.arrived_at) fail('This patient has not checked in yet');
    if (['medicine', 'lab', 'scan'].includes(t.category)) fail('Medicines and tests are billed by the pharmacy and the lab');
    await audit(ctx, 'charge_added', v.patient_id, `${t.label} x${i.qty}`);
    return addCharge(ctx, v.id, i.code, i.qty);
  }),
  'charge.void': action(['billing'], z.object({ id: zId, reason: zText(200) }), async (ctx, i) => {
    const c = await must(ctx, 'charges', i.id), v = await must(ctx, 'visits', c.visit_id);
    if (v.locked_at) fail('The final bill is closed, so charges cannot be removed');
    await audit(ctx, 'charge_removed', v.patient_id, `${c.label}: ${i.reason}`);
    return ctx.db.update('charges', c.id, { void_reason: i.reason });
  }),
  'bill.close': action(['billing'], z.object({ visitId: zId }), async (ctx, { visitId }) => {
    const v = await must(ctx, 'visits', visitId);
    if (v.status !== 'leaving') fail('The doctor has not started the discharge yet');
    if ((await ctx.db.find('steps', { visit_id: visitId, key: 'medicines' })).some(s => s.status !== 'done')) fail('Wait for the pharmacy to finish medicine returns');
    if (v.locked_at) fail('This bill is already closed');
    if ((await ctx.db.find('orders', { visit_id: visitId, status: 'taken' })).length) fail('A test is still being processed. Wait for its result');
    await ctx.db.update('visits', visitId, { locked_at: ctx.now });
    for (const s of await ctx.db.find('stays', { visit_id: visitId, to_at: null })) await ctx.db.update('stays', s.id, { to_at: ctx.now });
    await finish(ctx, visitId, 'final_bill');
    const [claim] = await ctx.db.find('claims', { visit_id: visitId });
    if (claim && claim.stage !== 'rejected') await moveClaim(ctx, claim, { stage: 'final_to_send', clock_at: null }, 'bill_closed');
    if (claim?.stage === 'rejected') await finish(ctx, visitId, 'insurer');
    await audit(ctx, 'bill_closed', v.patient_id);
    await advance(ctx, visitId);
    return {};
  }),
  'pay.desk': action(['billing', 'reception'], z.object({ visitId: zId, amount: zMoney, method: z.enum(['cash', 'upi', 'card', 'cheque']), payer: zText(80) }), async (ctx, i) => {
    const v = await must(ctx, 'visits', i.visitId);
    if (v.status === 'cancelled') fail('This visit was cancelled');
    const { bill } = await billFor(ctx, v);
    if (v.locked_at && i.amount > bill.due) fail('This is more than the amount left to pay');
    const p = await ctx.db.insert('payments', { id: newId(), visit_id: v.id, user_id: ctx.user!.id, payer: i.payer, amount: i.amount, method: i.method, status: 'pending', created_at: ctx.now });
    return settlePayment(ctx, p);
  }),
  'pay.refund': action(['billing'], z.object({ visitId: zId, method: z.enum(['cash', 'upi', 'card', 'cheque']) }), async (ctx, i) => {
    const v = await must(ctx, 'visits', i.visitId);
    const { bill } = await billFor(ctx, v);
    if (!v.locked_at || bill.due >= 0) fail('There is nothing to refund');
    const p = await ctx.db.insert('payments', { id: newId(), visit_id: v.id, user_id: ctx.user!.id, payer: 'Refund', amount: bill.due, method: i.method, status: 'pending', created_at: ctx.now });
    return settlePayment(ctx, p);
  }),

  // Insurance
  'claims.list': action(['insurance'], z.object({}), async ctx => {
    const recent = await ctx.db.find('claims', { stage: ['settled', 'rejected'] }, { since: ['created_at', ctx.now - 30 * DAY] }), short = (await ctx.db.find('claims', { short_state: 'open' })).filter(c => !recent.some(r => r.id === c.id));
    return { now: ctx.now, hospital: (await hospitalOf(ctx)).name as string, money: await moneyAtInsurers(ctx), claims: await Promise.all([...await ctx.db.find('claims', { stage: ['to_send', 'pre_sent', 'pre_ok', 'final_to_send', 'final_sent', 'final_ok'] }, { order: 'created_at' }), ...recent, ...short].map(async (c): Promise<Row> => {
      const v = (await ctx.db.get('visits', c.visit_id))!, { bill, policy } = await billFor(ctx, v);
      const docs = await ctx.db.find('documents', { patient_id: v.patient_id }), company = await ctx.db.get('insurers', policy!.insurer_id), wanted: string[] = company?.papers?.length ? company.papers : BASIC_PAPERS;
      return { ...c, missing: wanted.filter(k => !docs.some(d => d.kind === k)), wanted, portal: company?.portal ?? null, connected: (company?.connected ?? null) as string | null, insurerPhone: company?.phone ?? null, copay: policy!.copay_pct, roomCap: policy!.room_cap, validTo: policy!.valid_to, visit: await summary(ctx, v), insurer: policy!.insurer, tpa: policy!.tpa, policyNo: policy!.policy_no, sumLeft: policy!.sum_left, total: bill.total, expected: bill.expected, confirmed: bill.insurer, docs: docs.map(d => ({ id: d.id, kind: d.kind })) };
    })) };
  }),
  'claim.send': action(['insurance'], z.object({ id: zId, amount: zMoney }), async (ctx, { id, amount }) => {
    const { claim, visit } = await claimFor(ctx, id);
    if (claim.stage === 'to_send') {
      await start(ctx, visit.id, 'preauth', { holder: 'insurer', limit_min: PREAUTH_LIMIT });
      return moveClaim(ctx, claim, { stage: 'pre_sent', asked: amount, clock_at: ctx.now, clock_min: PREAUTH_LIMIT, query: null }, 'pre_sent', amount);
    }
    if (claim.stage === 'final_to_send') {
      if (amount > (await billFor(ctx, visit)).bill.total) fail('This is more than the bill');
      await start(ctx, visit.id, 'insurer', { holder: 'insurer', limit_min: FINAL_LIMIT });
      return moveClaim(ctx, claim, { stage: 'final_sent', final_asked: amount, clock_at: ctx.now, clock_min: FINAL_LIMIT, query: null }, 'final_sent', amount);
    }
    return fail('This claim is already with the insurer');
  }),
  'claim.query': action(['insurance'], z.object({ id: zId, text: zText(500) }), async (ctx, { id, text }) => askAbout(ctx, await claimFor(ctx, id), text)),
  'claim.reply': action(['insurance'], z.object({ id: zId, text: zText(500) }), async (ctx, { id, text }) => {
    const { claim } = await claimFor(ctx, id);
    if (!claim.query) fail('There is no open question');
    return moveClaim(ctx, claim, { query: null }, 'reply', undefined, text);
  }),
  'claim.approve': action(['insurance'], z.object({ id: zId, amount: zMoney, reference: zText(40) }), async (ctx, { id, amount, reference }) => approve(ctx, await claimFor(ctx, id), amount, reference)),
  'claim.reject': action(['insurance'], z.object({ id: zId, reason: zText(300) }), async (ctx, { id, reason }) => reject(ctx, await claimFor(ctx, id), reason)),
  /** Sends the family a request on their phone, instead of a phone call or a walk to the desk. */
  'claim.ask': action(['insurance'], z.object({ id: zId, text: z.string().trim().max(300), kinds: z.array(z.enum(PAPER_KINDS)).max(8) }), async (ctx, { id, text, kinds }) => {
    const { claim } = await claimFor(ctx, id);
    if (!text && !kinds.length) fail('Choose a paper or write what you need');
    if (['settled', 'rejected'].includes(claim.stage)) fail('This claim is finished');
    return moveClaim(ctx, claim, { ask: text || 'Please add these papers', ask_kinds: kinds }, 'asked_family', undefined, text || kinds.map(k => k.replace(/_/g, ' ')).join(', '));
  }),
  'claim.settle': action(['insurance'], z.object({ id: zId, reference: zText(40), received: zMoney.optional(), tds: z.number().int().min(0).max(10_000_000_000).optional(), note: z.string().trim().max(300).optional() }), async (ctx, { id, reference, ...x }) => settle(ctx, await claimFor(ctx, id), reference, x)),
  /** The treatment costs more than the first approval. The insurer is asked again before the patient goes home, not after. */
  'claim.more': action(['insurance'], z.object({ id: zId, amount: zMoney, reason: zText(300) }), async (ctx, { id, amount, reason }) => {
    const { claim } = await claimFor(ctx, id);
    if (claim.stage !== 'pre_ok') fail('You can ask for more after the first approval and before the final bill');
    if (amount <= claim.pre_ok) fail('Enter the new total. It has to be more than the approved amount');
    return moveClaim(ctx, claim, { stage: 'pre_sent', asked: amount, clock_at: ctx.now, clock_min: PREAUTH_LIMIT, query: null }, 'more_sent', amount, reason);
  }),
  /** The insurer has approved and not paid. One reminder a day, kept in the history. */
  'claim.remind': action(['insurance'], z.object({ id: zId }), async (ctx, { id }) => {
    const { claim } = await claimFor(ctx, id);
    if (claim.stage !== 'final_ok' && claim.short_state !== 'open') fail('No money is waiting on this claim');
    if (claim.reminded_at && dayOf(claim.reminded_at) === dayOf(ctx.now)) fail('A reminder was already sent today');
    return moveClaim(ctx, claim, { reminded_at: ctx.now }, 'reminded', claim.stage === 'final_ok' ? claim.final_ok : claim.short);
  }),
  /** How a short payment ended: the insurer paid the rest, or the hospital gave it up. */
  'claim.short': action(['insurance'], z.object({ id: zId, end: z.enum(['paid', 'left']), note: zText(300) }), async (ctx, { id, end, note }) => {
    return payRest(ctx, await claimFor(ctx, id), end, note);
  }),

  // Pharmacy. Tests and scans are in reports.ts
  'orders.list': action(['pharmacy', 'lab'], z.object({}), async ctx => {
    const pharm = ctx.user!.role === 'pharmacy', kind = pharm ? 'medicine' : ['lab', 'scan'];
    const rows = [...await ctx.db.find('orders', { kind, status: ['open', 'taken'] }, { order: 'created_at' }), ...await ctx.db.find('orders', { kind, status: ['check', 'done'] }, { order: 'done_at', desc: true, limit: 10 })];
    const steps = pharm ? await ctx.db.find('steps', { key: 'medicines', holder: 'pharmacy', status: 'active' }) : [];
    const returns: Row[] = [];
    for (const s of steps) { const v = (await ctx.db.get('visits', s.visit_id))!; if (v.kind === 'ipd') returns.push({ ...(await summary(ctx, v)), unused: await unused(ctx, v.id) }); }
    return { now: ctx.now, returns, orders: await Promise.all(rows.map(async (o): Promise<Row> => { const { patient, bed, id, kind: k } = await summary(ctx, (await ctx.db.get('visits', o.visit_id))!); return { ...o, patient, bed, visit: { id, kind: k }, need: pharm ? units(o) : 0, stock: pharm ? (await ctx.db.get('tariff', o.code))!.stock : null }; })) };
  }),
  'order.dispense': action(['pharmacy'], z.object({ id: zId }), async (ctx, { id }) => {
    const o = await must(ctx, 'orders', id);
    if (o.kind !== 'medicine' || o.status !== 'open') fail('This medicine was already given out');
    const t = await must(ctx, 'tariff', o.code), n = units(o);
    if (t.expiry && t.expiry < dayOf(ctx.now)) fail(`${t.label} in stock has expired. Receive new stock first`);
    if ((t.stock ?? 0) < n) fail(`Only ${t.stock ?? 0} left and ${n} are needed. Receive new stock first`);
    await ctx.db.update('tariff', t.id, { stock: t.stock - n });
    await ctx.db.update('orders', id, { status: 'done', done_at: ctx.now });
    await addCharge(ctx, o.visit_id, o.code, n);
    await advance(ctx, o.visit_id);
    return {};
  }),
  'returns.accept': action(['pharmacy'], z.object({ visitId: zId }), async (ctx, { visitId }) => {
    const v = await must(ctx, 'visits', visitId);
    if (v.kind !== 'ipd' || v.status !== 'leaving' || v.locked_at) fail('There are no returns for this patient');
    for (const u of await unused(ctx, visitId)) {
      const t = await must(ctx, 'tariff', u.code);
      await ctx.db.update('tariff', t.id, { stock: t.stock + u.qty });
      await ctx.db.insert('charges', { id: newId(), visit_id: visitId, label: `${t.label} (returned)`, category: 'medicine', qty: u.qty, amount: -t.price * u.qty, payable: t.payable, by_id: ctx.user!.id, created_at: ctx.now });
    }
    for (const d of await ctx.db.find('doses', { visit_id: visitId, given_at: null, dropped: false })) await ctx.db.update('doses', d.id, { dropped: true });
    await finish(ctx, visitId, 'medicines'); await advance(ctx, visitId);
    return {};
  }),
  'stock.list': action(['pharmacy'], z.object({}), async ctx => ({ today: dayOf(ctx.now), items: (await ctx.db.find('tariff', { category: 'medicine', active: true }, { order: 'label' })) })),
  'stock.receive': action(['pharmacy'], z.object({ id: zId, qty: z.number().int().min(1).max(100_000), expiry: zDate('Enter the expiry date as YYYY-MM-DD') }), async (ctx, i) => {
    const t = await must(ctx, 'tariff', i.id);
    if (t.stock == null) fail('This item is not kept in stock');
    if (i.expiry <= dayOf(ctx.now)) fail('This stock has already expired');
    await audit(ctx, 'stock_received', null, `${t.label} x${i.qty}`);
    const old = t.stock > 0 && t.expiry && t.expiry > dayOf(ctx.now);
    return ctx.db.update('tariff', t.id, { stock: (old ? t.stock : 0) + i.qty, expiry: old && t.expiry < i.expiry ? t.expiry : i.expiry });
  }),

  // Work for people on their feet
  'tasks.list': action(['doctor', 'nurse', 'reception', 'billing', 'insurance', 'pharmacy', 'lab', 'imaging', 'support'] as Role[], z.object({}), async ctx => {
    const rows = await ctx.db.find('tasks', { role: ctx.user!.role, status: ['open', 'taken'] }, { order: 'created_at' });
    const done = await ctx.db.find('tasks', { taken_by: ctx.user!.id, status: 'done' }, { order: 'done_at', desc: true, limit: 200 });
    return { now: ctx.now, doneToday: done.filter(t => dayOf(t.done_at) === dayOf(ctx.now)).length, tasks: await Promise.all(rows.map(async (t): Promise<Row> => ({ ...t, mine: t.taken_by === ctx.user!.id, takenBy: (await ctx.db.get('users', t.taken_by))?.name ?? null, patient: (await ctx.db.get('patients', t.patient_id))?.name ?? null }))) };
  }),
  'task.take': action('user', z.object({ id: zId }), async (ctx, { id }) => {
    const t = await must(ctx, 'tasks', id);
    if (t.role !== ctx.user!.role) fail('This task is for another team', 'forbidden', 403);
    if (t.status !== 'open') fail('Someone else has already taken this');
    return ctx.db.update('tasks', id, { status: 'taken', taken_by: ctx.user!.id, taken_at: ctx.now });
  }),
  'task.done': action('user', z.object({ id: zId }), async (ctx, { id }) => {
    const t = await must(ctx, 'tasks', id);
    if (t.role !== ctx.user!.role) fail('This task is for another team', 'forbidden', 403);
    if (t.status !== 'taken' || t.taken_by !== ctx.user!.id) fail('Take this task first');
    if (t.kind === 'bed_cleaning') { const b = (await ctx.db.get('beds', t.bed_id))!; if (b.status === 'cleaning') await ctx.db.update('beds', b.id, { status: 'free' }); }
    return ctx.db.update('tasks', id, { status: 'done', done_at: ctx.now });
  }),
  'task.create': action(['nurse', 'reception', 'doctor'], z.object({ kind: z.enum(['escort', 'wheelchair', 'cleaning', 'linen', 'water', 'food', 'sample']), place: zText(80), note: z.string().trim().max(200).optional(), urgent: z.boolean() }), async (ctx, i) =>
    openTask(ctx, { kind: i.kind, place: i.place, note: i.note || null, urgent: i.urgent, role: 'support', limit_min: i.urgent ? 5 : 20 })),
};

const units = (o: Row) => (o.details.times?.length ?? 1) * (o.details.days ?? 1) * perDose(String(o.details.dose ?? ''));
/** "2" and "2 tablets" are two units each time. "500 mg" is a strength, not a count, so it is one. */
const perDose = (dose: string) => { const [, n, word] = /^\s*([\d.]+)\s*([a-z%]*)/i.exec(dose) ?? []; return !n || /^(mg|mcg|g|gm|ml|iu|%)$/i.test(word) ? 1 : Math.max(1, Math.ceil(parseFloat(n) || 1)); };

/** Medicines the pharmacy gave out that were never taken go back to the shelf and off the bill. */
async function unused(ctx: Ctx, visitId: string) {
  const out: { code: string; name: string; qty: number }[] = [];
  const doses = await ctx.db.find('doses', { visit_id: visitId, given_at: null, dropped: false });
  for (const o of await ctx.db.find('orders', { visit_id: visitId, kind: 'medicine', status: 'done' })) {
    if (o.details.outside) continue;
    const left = doses.filter(d => d.order_id === o.id).length, per = units(o) / Math.max(1, (o.details.times?.length ?? 1) * o.details.days);
    if (left) out.push({ code: o.code, name: o.name, qty: left * per });
  }
  return out;
}
