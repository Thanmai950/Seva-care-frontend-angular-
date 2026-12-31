import { z } from 'zod';
import { action, atTime, audit, DAY, dayOf, fail, hospitalOf, HOUR, MIN, must, newId, visitFor, zId, zText, type Ctx, type Role } from '../kernel';
import { addCharge, advance, finish, scanRole, start, stepsOf } from '../journey';
import type { Row } from '../schema';
import { GROUPS } from '../groups';
import { formOf } from '../tests';
import { latestVitals } from '../vitals';

/** The visit going on right now, so a doctor reading an old one can get back. */
async function openNow(ctx: Ctx, visit: Row): Promise<{ id: string } | null> {
  if (!visit.ended_at) return null;
  const v = (await ctx.db.find('visits', { patient_id: visit.patient_id, ended_at: null }, { order: 'arrived_at', desc: true })).find(x => x.arrived_at && x.status !== 'cancelled');
  return v ? { id: v.id } : null;
}
const CARE: Role[] = ['doctor', 'nurse'];
const zDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** What the doctor writes at the end. It becomes the paper the patient takes home. */
const zEnd = z.object({ diagnosis: z.string().trim().max(500).optional(), home: z.string().trim().max(1500).optional(), followUp: zDay.nullable().optional() });
const ending = (ctx: Ctx, i: z.infer<typeof zEnd>) => { if (i.followUp && i.followUp < dayOf(ctx.now)) fail('The next visit must be a later day'); return i.diagnosis || i.home || i.followUp ? { diagnosis: i.diagnosis || null, home: i.home || null, followUp: i.followUp ?? null } : null; };
const openVisit = async (ctx: Ctx, visitId: string) => {
  const v = await visitFor(ctx, visitId, 'medical');
  if (v.visit.ended_at) fail('This visit has ended');
  return v;
};
export const summary = async (ctx: Ctx, v: Row): Promise<Row> => {
  const p = (await ctx.db.get('patients', v.patient_id))!, bed = await ctx.db.get('beds', v.bed_id), d = await ctx.db.get('users', v.doctor_id);
  const steps = await stepsOf(ctx, v.id);
  return { id: v.id, kind: v.kind, status: v.status, token: v.token_no, reason: v.reason, date: v.date, since: v.arrived_at, patient: { id: p.id, name: p.name, uhid: p.uhid, dob: p.dob, sex: p.sex, allergies: p.allergies, unknown: p.unknown }, bed: bed && { ward: bed.ward, number: bed.number, category: bed.category }, doctor: d?.name, waiting: steps.filter(s => s.status === 'active').map(s => ({ id: s.id, key: s.key, holder: s.holder, since: s.started_at, limit: s.limit_min })) };
};

/** Stops an order that was never started, along with any doses planned for it. */
const cancelOrder = async (ctx: Ctx, orderId: string) => {
  await ctx.db.update('orders', orderId, { status: 'cancelled', done_at: ctx.now });
  for (const d of await ctx.db.find('doses', { order_id: orderId, given_at: null })) await ctx.db.update('doses', d.id, { dropped: true });
};

export const clinical = {
  'care.list': action(CARE, z.object({}), async ctx => {
    const doc = ctx.user!.role === 'doctor';
    const ipd = (await ctx.db.find('visits', { kind: 'ipd', ended_at: null, ...(doc ? { doctor_id: ctx.user!.id } : {}) }, { order: 'arrived_at' }));
    const opd = doc ? (await ctx.db.find('visits', { kind: 'opd', doctor_id: ctx.user!.id, date: dayOf(ctx.now) }, { order: 'token_no' })).filter(v => v.status !== 'cancelled') : [];
    const doses = ipd.length ? await ctx.db.find('doses', { visit_id: ipd.map(v => v.id), given_at: null, dropped: false }) : [];
    const latest = async (v: Row) => latestVitals(await ctx.db.find('vitals', { visit_id: v.id }, { order: 'created_at', desc: true, limit: 12 }));
    return {
      now: ctx.now, opd: await Promise.all(opd.map(v => summary(ctx, v))),
      ipd: await Promise.all(ipd.map(async (v): Promise<Row> => ({ ...(await summary(ctx, v)), vitals: await latest(v), dosesDue: doses.filter(d => d.visit_id === v.id && d.due_at < ctx.now + HOUR).length }))),
    };
  }),
  'chart': action(CARE, z.object({ visitId: zId }), async (ctx, { visitId }) => {
    const { visit, patient } = await visitFor(ctx, visitId, 'medical');
    // The open chart refreshes by itself, so one entry covers half an hour of reading.
    if (!(await ctx.db.find('audit', { user_id: ctx.user!.id, patient_id: patient.id, action: 'chart_opened' }, { since: ['at', ctx.now - 30 * MIN], limit: 1 })).length) await audit(ctx, 'chart_opened', patient.id);
    const names = new Map((await ctx.db.find('users', { role: CARE })).map(u => [u.id, u.name]));
    const orders = await ctx.db.find('orders', { visit_id: visitId }, { order: 'created_at', desc: true });
    const past = (await ctx.db.find('visits', { patient_id: patient.id }, { order: 'created_at', desc: true, limit: 10 })).filter(v => v.id !== visitId && v.ended_at && v.status !== 'cancelled');
    return {
      now: ctx.now, visit: { ...(await summary(ctx, visit)), locked: !!visit.locked_at, ended: !!visit.ended_at } as Row, steps: await stepsOf(ctx, visitId), blood: patient.blood,
      vitals: await ctx.db.find('vitals', { visit_id: visitId }, { order: 'created_at', desc: true, limit: 12 }),
      notes: (await ctx.db.find('notes', { visit_id: visitId }, { order: 'created_at', desc: true })).map((n): Row => ({ ...n, by: names.get(n.by_id) })),
      blood_requests: await ctx.db.find('blood_requests', { visit_id: visitId }, { order: 'created_at', desc: true }), summary: (visit.summary ?? null) as Row | null, unknown: patient.unknown as boolean,
      orders, doses: await ctx.db.find('doses', { visit_id: visitId, dropped: false }, { order: 'due_at' }), past: past.map(v => ({ id: v.id as string, date: v.date as string, kind: v.kind, reason: v.reason })), current: await openNow(ctx, visit),
    };
  }),
  'catalog': action(['doctor', 'nurse', 'billing'], z.object({}), async ctx => (await ctx.db.find('tariff', { active: true }, { order: 'label' })).map(t => ({ id: t.id, label: t.label, category: t.category, price: t.price, payable: t.payable, stock: t.stock, prep: t.category === 'lab' || t.category === 'scan' ? formOf(t).prep : null }))),

  'vitals.add': action(CARE, z.object({
    visitId: zId, sys: z.number().int().min(40).max(280).optional(), dia: z.number().int().min(20).max(180).optional(), pulse: z.number().int().min(20).max(260).optional(),
    spo2: z.number().int().min(40).max(100).optional(), temp: z.number().min(30).max(44).optional(), pain: z.number().int().min(0).max(10).optional(),
  }), async (ctx, { visitId, ...v }) => {
    const { visit, patient } = await openVisit(ctx, visitId);
    if (!Object.values(v).some(x => x != null)) fail('Enter at least one reading');
    const row = await ctx.db.insert('vitals', { id: newId(), visit_id: visitId, by_id: ctx.user!.id, ...v, created_at: ctx.now });
    const alarm = (v.spo2 ?? 100) < 92 || (v.sys ?? 120) > 180 || (v.sys ?? 120) < 90 || (v.pulse ?? 80) > 130 || (v.pulse ?? 80) < 45 || (v.temp ?? 37) >= 39.5;
    if (alarm) {
      const bed = await ctx.db.get('beds', visit.bed_id);
      await ctx.db.insert('tasks', { id: newId(), patient_id: patient.id, visit_id: visitId, kind: 'vitals_alert', place: bed ? `${bed.ward}, ${bed.number}` : 'OPD', role: 'doctor', status: 'open', urgent: true, by_id: ctx.user!.id, limit_min: 5, created_at: ctx.now });
    }
    return { ...row, alarm };
  }),
  'allergies.set': action(CARE, z.object({ visitId: zId, allergies: z.array(z.string().trim().toLowerCase().min(2).max(40)).max(20) }), async (ctx, { visitId, allergies }) => {
    const { patient } = await openVisit(ctx, visitId), list = [...new Set(allergies)];
    await audit(ctx, 'allergies_changed', patient.id, `${patient.allergies.join(', ') || 'none'} to ${list.join(', ') || 'none'}`);
    await ctx.db.update('patients', patient.id, { allergies: list });
    return {};
  }),
  'blood.correct': action(['doctor'], z.object({ visitId: zId, group: z.enum(GROUPS) }), async (ctx, { visitId, group }) => {
    const { patient } = await openVisit(ctx, visitId);
    await audit(ctx, 'blood_group_changed', patient.id, `${patient.blood ?? 'none'} to ${group}`);
    await ctx.db.update('patients', patient.id, { blood: group });
    return {};
  }),
  'note.add': action(CARE, z.object({ visitId: zId, text: zText(2000), shared: z.boolean() }), async (ctx, i) => {
    await openVisit(ctx, i.visitId);
    return ctx.db.insert('notes', { id: newId(), visit_id: i.visitId, by_id: ctx.user!.id, text: i.text, shared: i.shared, created_at: ctx.now });
  }),
  'order.add': action(['doctor'], z.object({
    visitId: zId, code: zId, dose: z.string().trim().max(60).optional(), times: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).max(6).optional(),
    days: z.number().int().min(1).max(90).optional(), food: z.enum(['before', 'after', 'any']).optional(), allergyReason: z.string().trim().min(3).max(200).optional(),
    urgent: z.boolean().optional(), reason: z.string().trim().max(300).optional(),
  }), async (ctx, i) => {
    const { visit, patient } = await openVisit(ctx, i.visitId);
    if (!['admitted', 'arrived', 'with_doctor'].includes(visit.status)) fail('This visit is finishing, so nothing new can be ordered');
    const t = await must(ctx, 'tariff', i.code);
    const kind = ({ medicine: 'medicine', lab: 'lab', scan: 'scan' } as Row)[t.category] ?? fail('This cannot be ordered');
    const clash = (patient.allergies as string[]).filter(a => t.tags.includes(a.toLowerCase()));
    if (clash.length && !i.allergyReason) return { allergy: clash };
    if (kind === 'medicine' && (!i.times?.length || !i.days)) fail('Choose when and for how many days');
    if (!t.active) fail('This is not offered any more');
    // A hospital without its own pharmacy or lab still prescribes. The patient gets it outside, so it is not on the bill.
    const outside = !(await hospitalOf(ctx)).parts.includes(kind === 'medicine' ? 'pharmacy' : 'lab');
    const order = await ctx.db.insert('orders', { id: newId(), visit_id: visit.id, patient_id: patient.id, kind, code: t.id, name: t.label, status: outside ? 'done' : 'open', done_at: outside ? ctx.now : null, ordered_by: ctx.user!.id, created_at: ctx.now, ...(kind === 'medicine' ? {} : { urgent: !!i.urgent, reason: i.reason || null }),
      details: { ...(outside ? { outside } : {}), ...(kind === 'medicine' ? { dose: i.dose || '1', times: i.times, days: i.days, food: i.food ?? 'any', ...(i.allergyReason ? { allergyReason: i.allergyReason } : {}) } : {}) } });
    if (clash.length) await audit(ctx, 'allergy_override', patient.id, `${t.label}: ${i.allergyReason}`);
    if (kind === 'medicine' && visit.kind === 'ipd') {
      const today = dayOf(ctx.now), due: number[] = [];
      for (let d = 0; due.length < i.times!.length * i.days!; d++) for (const tm of [...i.times!].sort()) {
        const at = atTime(today, tm) + d * DAY;
        if (at >= ctx.now && due.length < i.times!.length * i.days!) due.push(at);
      }
      for (const due_at of due) await ctx.db.insert('doses', { id: newId(), order_id: order.id, visit_id: visit.id, due_at });
    }
    return { order };
  }),
  'order.cancel': action(['doctor'], z.object({ id: zId }), async (ctx, { id }) => {
    const o = await must(ctx, 'orders', id);
    await openVisit(ctx, o.visit_id);
    if (o.status !== 'open' && !(o.status === 'done' && o.details.outside)) fail(o.kind === 'medicine' ? 'This was already given out by the pharmacy' : 'The lab has already started this');
    await audit(ctx, 'order_cancelled', o.patient_id, o.name);
    await cancelOrder(ctx, id);
    await advance(ctx, o.visit_id);
    return {};
  }),
  'dose.give': action(['nurse'], z.object({ id: zId }), async (ctx, { id }) => {
    const d = await must(ctx, 'doses', id);
    const { visit } = await openVisit(ctx, d.visit_id);
    if (d.given_at) fail('This dose was already given');
    if (d.dropped) fail('This medicine was stopped');
    if (d.due_at > ctx.now + HOUR) fail('This dose is not due yet');
    const o = await must(ctx, 'orders', d.order_id);
    if (o.status === 'cancelled') fail('The doctor stopped this medicine');
    if (o.status !== 'done') fail('The pharmacy has not sent this medicine yet');
    if (visit.kind !== 'ipd') fail('This patient is not admitted');
    return ctx.db.update('doses', id, { given_at: ctx.now, given_by: ctx.user!.id });
  }),

  'opd.call': action(['doctor'], z.object({ visitId: zId }), async (ctx, { visitId }) => {
    const { visit } = await openVisit(ctx, visitId);
    if (visit.doctor_id !== ctx.user!.id) fail('This patient is in another doctor’s queue');
    if (visit.status !== 'arrived') fail('This patient has not checked in yet');
    if ((await ctx.db.find('visits', { doctor_id: ctx.user!.id, date: visit.date, status: 'with_doctor' })).length) fail('Finish with the current patient first');
    return ctx.db.update('visits', visitId, { status: 'with_doctor', started_at: ctx.now });
  }),
  'opd.finish': action(['doctor'], zEnd.extend({ visitId: zId, advice: z.string().trim().max(1000).optional() }), async (ctx, { visitId, advice, ...end }) => {
    const { visit } = await openVisit(ctx, visitId);
    if (visit.doctor_id !== ctx.user!.id || visit.status !== 'with_doctor') fail('Call this patient in first');
    if (advice) await ctx.db.insert('notes', { id: newId(), visit_id: visitId, by_id: ctx.user!.id, text: advice, shared: true, created_at: ctx.now });
    await ctx.db.update('visits', visitId, { status: 'after_doctor', summary: ending(ctx, end) });
    await finish(ctx, visitId, 'consult');
    const orders = await ctx.db.find('orders', { visit_id: visitId, status: ['open', 'taken'] });
    for (const [key, holder, pos, limit, test] of [['tests', orders.some(o => o.kind === 'lab') || await scanRole(ctx) === 'lab' ? 'lab' : 'imaging', 2, 60, (o: Row) => o.kind !== 'medicine'], ['medicines', 'pharmacy', 3, 15, (o: Row) => o.kind === 'medicine']] as const)
      if (orders.some(test)) await ctx.db.insert('steps', { id: newId(), visit_id: visitId, key, holder, status: 'active', pos, limit_min: limit, started_at: ctx.now });
    await advance(ctx, visitId);
    return {};
  }),
  'visit.fit': action(['doctor'], zEnd.extend({ visitId: zId, advice: zText(1000) }), async (ctx, { visitId, advice, ...end }) => {
    const { visit, patient } = await openVisit(ctx, visitId);
    if (visit.kind !== 'ipd' || visit.status !== 'admitted') fail('This patient is not in a ward, or discharge has already started');
    await ctx.db.insert('notes', { id: newId(), visit_id: visitId, by_id: ctx.user!.id, text: advice, shared: true, created_at: ctx.now });
    await ctx.db.update('visits', visitId, { status: 'leaving', summary: ending(ctx, end) });
    for (const o of await ctx.db.find('operations', { visit_id: visitId, status: 'planned' })) await ctx.db.update('operations', o.id, { status: 'cancelled' });
    if ((await ctx.db.find('operations', { visit_id: visitId, status: 'running' })).length) fail('An operation is still going on');
    // Tests that were never started, and doses not yet taken, stop here so they do not hold up the bill.
    for (const o of await ctx.db.find('orders', { visit_id: visitId, status: 'open' })) await cancelOrder(ctx, o.id);
    await finish(ctx, visitId, 'preauth'); await finish(ctx, visitId, 'care'); await finish(ctx, visitId, 'fit');
    // The ward and the pharmacy work side by side, so the family is not kept waiting for one after the other.
    await start(ctx, visitId, 'handover'); await start(ctx, visitId, 'medicines');
    await audit(ctx, 'fit_for_discharge', patient.id);
    await advance(ctx, visitId);
    return {};
  }),
  'visit.handover': action(['nurse'], z.object({ visitId: zId }), async (ctx, { visitId }) => {
    const { visit } = await openVisit(ctx, visitId);
    if (visit.status !== 'leaving') fail('The doctor has not started the discharge yet');
    await finish(ctx, visitId, 'handover'); await advance(ctx, visitId);
    return {};
  }),
  'visit.leave': action(['nurse', 'support', 'reception'], z.object({ visitId: zId, gate: z.string().regex(/^\d{4}$/, 'Enter the 4-digit gate code') }), async (ctx, { visitId, gate }) => {
    const v = await must(ctx, 'visits', visitId);
    if (v.status !== 'cleared' || v.ended_at) fail('This patient is not cleared to leave yet');
    if (v.gate_code !== gate) fail('That gate code does not match');
    await finish(ctx, visitId, 'leave');
    await ctx.db.update('visits', visitId, { status: 'ended', ended_at: ctx.now });
    const bed = (await ctx.db.get('beds', v.bed_id))!;
    await ctx.db.update('beds', bed.id, { status: 'cleaning' });
    await ctx.db.insert('tasks', { id: newId(), bed_id: bed.id, kind: 'bed_cleaning', place: `${bed.ward}, ${bed.number}`, role: 'support', status: 'open', limit_min: 30, by_id: ctx.user!.id, created_at: ctx.now });
    await audit(ctx, 'left_hospital', v.patient_id);
    return {};
  }),
};
