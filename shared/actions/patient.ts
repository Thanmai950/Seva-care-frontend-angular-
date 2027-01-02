import { z } from 'zod';
import { projectRoom, ROOM_LINKED } from '../bill';
import { accessTo, action, audit, DAY, dayOf, fail, hospitalOf, MIN, must, newId, patientFor, visitFor, zId, zMoney, zText, type Ctx, photo, realPhoto, zDate } from '../kernel';
import { advance, billFor, createSteps, start, stepsOf } from '../journey';
import type { Row } from '../schema';
import { formOf } from '../tests';
import { answerAsk, PAPER_KINDS } from './insurance';
import { dayState } from './work';

const HELP: Record<string, [role: string, limit: number, urgent: boolean]> = {
  emergency: ['nurse', 2, true], pain: ['nurse', 10, true], nurse: ['nurse', 15, false], water: ['support', 15, false], food: ['support', 30, false],
  cleaning: ['support', 30, false], wheelchair: ['support', 15, false], linen: ['support', 30, false], billing: ['billing', 30, false], insurance: ['insurance', 30, false],
};
const CONSULT_MIN = 10;
const PRIVATE: Record<string, string> = { medicine: 'Medicine', lab: 'Lab test', scan: 'Scan', procedure: 'Procedure', blood: 'Blood' };

export async function currentVisit(ctx: Ctx, patientId: string) {
  const open = await ctx.db.find('visits', { patient_id: patientId, ended_at: null });
  const today = dayOf(ctx.now);
  return open.find(v => v.kind === 'ipd') ?? open.filter(v => v.date === today || v.arrived_at).sort((a, b) => a.date < b.date ? -1 : 1)[0] ?? null;
}
export async function queueAhead(ctx: Ctx, visit: Row) {
  const day = await ctx.db.find('visits', { doctor_id: visit.doctor_id, date: visit.date, kind: 'opd' });
  const waiting = day.filter(v => v.token_no < visit.token_no && ['booked', 'arrived', 'with_doctor'].includes(v.status));
  return { ahead: waiting.length, minutes: waiting.length * CONSULT_MIN, now: day.find(v => v.status === 'with_doctor')?.token_no ?? null };
}
const place = async (ctx: Ctx, v: Row | null) => { const b = await ctx.db.get('beds', v?.bed_id); return b ? `${b.ward}, ${b.number}` : null; };
const doctorName = async (ctx: Ctx, id: string) => { const d = await ctx.db.get('users', id); return d ? { name: d.name, title: d.title, dept: d.dept } : null; };

/** How far a test or scan is. The result itself appears only once it is signed. */
async function stageOf(ctx: Ctx, o: Row) {
  const done = o.status === 'done', form = formOf(await ctx.db.get('tariff', o.code));
  return { id: o.id as string, name: o.name as string, kind: o.kind as string, outside: !!o.details.outside, status: o.status as string, stage: ['open', 'taken', 'check', 'done'].indexOf(o.status), result: done ? o.result as string | null : null, plain: done ? o.plain as string | null : null, flagged: done && !!o.flagged, critical: done && !!o.critical,
    prep: o.status === 'open' ? form.prep : 'none', askPregnant: o.status === 'open' && o.kind === 'scan' && form.machine !== 'ecg', planAt: o.status === 'open' ? o.plan_at as number | null : null, planPlace: o.plan_place as string | null, again: o.status === 'open' ? o.back as string | null : null, at: (o.done_at ?? o.created_at) as number };
}
/** What is being done now, and reports from the last day. */
async function testsNow(ctx: Ctx, patientId: string) {
  const mine = (await ctx.db.find('orders', { patient_id: patientId, kind: ['lab', 'scan'] }, { order: 'created_at', desc: true, since: ['created_at', ctx.now - 60 * DAY] })).filter(o => !o.details.outside && (['open', 'taken', 'check'].includes(o.status) || (o.status === 'done' && o.done_at > ctx.now - DAY)));
  return Promise.all(mine.slice(0, 6).map(o => stageOf(ctx, o)));
}

export const patient = {
  'home': action('user', z.object({ patientId: zId }), async (ctx, { patientId }) => {
    const { patient: p, access } = await patientFor(ctx, patientId, 'family');
    const visit = await currentVisit(ctx, patientId);
    const upcoming = (await ctx.db.find('visits', { patient_id: patientId, status: 'booked' }, { order: 'date' })).filter(v => v.id !== visit?.id && v.date >= dayOf(ctx.now));
    const money = visit && access.bill ? (await billFor(ctx, visit)).bill : null;
    const notes = visit ? await ctx.db.find('notes', { visit_id: visit.id, shared: true }, { order: 'created_at', desc: true, limit: 1 }) : [];
    const claim = visit ? (await ctx.db.find('claims', { visit_id: visit.id }))[0] : null;
    const [op] = visit ? await ctx.db.find('operations', { visit_id: visit.id, status: ['planned', 'running', 'done'] }, { order: 'start_at', desc: true, limit: 1 }) : [];
    return {
      operation: op ? { status: op.status, name: access.medical ? op.name : null, startAt: op.began_at ?? op.start_at, minutes: op.minutes, endedAt: op.ended_at } : null,
      now: ctx.now, access, patient: { id: p.id, name: p.name, uhid: p.uhid },
      visit: visit && { id: visit.id, kind: visit.kind, status: visit.status, token: visit.token_no, gate: visit.gate_code, since: visit.arrived_at, place: await place(ctx, visit), doctor: await doctorName(ctx, visit.doctor_id) },
      steps: visit ? await stepsOf(ctx, visit.id) : [],
      queue: visit?.kind === 'opd' && ['booked', 'arrived'].includes(visit.status) ? await queueAhead(ctx, visit) : null,
      money: money && { total: money.total, insurer: money.insurer, you: money.you, due: money.due, status: money.insurerStatus },
      claim: claim && access.bill ? { id: claim.id, stage: claim.stage, query: claim.query, ask: claim.ask, askKinds: claim.ask_kinds as string[] } : null,
      note: access.medical && notes[0] ? { text: notes[0].text, at: notes[0].created_at, by: (await doctorName(ctx, notes[0].by_id))?.name } : null,
      tasks: visit ? (await ctx.db.find('tasks', { patient_id: patientId, visit_id: visit.id }, { order: 'created_at', desc: true, limit: 6 })).filter(t => HELP[t.kind] && (t.status !== 'done' || ctx.now - t.done_at < 30 * MIN)) : [],
      tests: access.medical ? await testsNow(ctx, patientId) : [],
      upcoming: await Promise.all(upcoming.map(async v => ({ id: v.id, date: v.date, token: v.token_no, doctor: await doctorName(ctx, v.doctor_id) }))),
    };
  }),

  'visit.book': action('user', z.object({ patientId: zId, doctorId: zId, date: zDate(), reason: z.string().trim().max(200).optional() }), async (ctx, i) => {
    const p = (await ctx.db.get('patients', i.patientId)) ?? fail('Not found', 'not_found', 404);
    if (p.joined_to) fail('This file was joined to another one. Open that one');
    const access = await accessTo(ctx, p);
    if (!access.family && ctx.user!.role !== 'reception') fail('You do not have permission to do this', 'forbidden', 403);
    if (i.date < dayOf(ctx.now) || i.date > dayOf(ctx.now + 30 * DAY)) fail('Choose a day in the next 30 days');
    const d = await ctx.db.get('users', i.doctorId);
    if (d?.role !== 'doctor' || !d.active) fail('Choose a doctor');
    const day = await ctx.db.find('visits', { doctor_id: i.doctorId, date: i.date, kind: 'opd' });
    if (day.some(v => v.patient_id === i.patientId && !v.ended_at)) fail('There is already a booking with this doctor on that day');
    if (!(ctx.user!.role === 'reception') && (await ctx.db.find('visits', { patient_id: p.id, kind: 'opd', status: 'booked' }, { since: ['date', dayOf(ctx.now)] })).length >= 8) fail('There are already 8 bookings for this patient. Cancel one first');
    const state = await dayState(ctx, d!, i.date, day);
    if (!state.open) fail(state.why!);
    const visit = await ctx.db.insert('visits', { id: newId(), patient_id: i.patientId, kind: 'opd', status: 'booked', doctor_id: i.doctorId, reason: i.reason || null, date: i.date, token_no: Math.max(0, ...day.map(v => v.token_no)) + 1, created_at: ctx.now });
    await createSteps(ctx, visit, false);
    await start(ctx, visit.id, 'arrive');
    return visit;
  }),
  /** Moves a booking to another day or doctor without losing it. The token number is new, because the queue is. */
  'visit.rebook': action('user', z.object({ visitId: zId, doctorId: zId, date: zDate() }), async (ctx, i) => {
    const v = await must(ctx, 'visits', i.visitId), access = await accessTo(ctx, await must(ctx, 'patients', v.patient_id)), d = await must(ctx, 'users', i.doctorId);
    if (!access.family && ctx.user!.role !== 'reception') fail('You do not have permission to do this', 'forbidden', 403);
    if (v.kind !== 'opd' || v.status !== 'booked') fail('This visit has already started');
    if (d.role !== 'doctor' || !d.active) fail('Choose a doctor');
    if (i.date < dayOf(ctx.now) || i.date > dayOf(ctx.now + 30 * DAY)) fail('Choose a day in the next 30 days');
    const day = (await ctx.db.find('visits', { doctor_id: d.id, date: i.date, kind: 'opd' })).filter(x => x.id !== v.id);
    if (day.some(x => x.patient_id === v.patient_id && !x.ended_at)) fail('There is already a booking with this doctor on that day');
    const state = await dayState(ctx, d, i.date, day);
    if (!state.open) fail(state.why!);
    return ctx.db.update('visits', v.id, { doctor_id: d.id, date: i.date, token_no: Math.max(0, ...day.map(x => x.token_no)) + 1 });
  }),
  'visit.cancel': action('user', z.object({ visitId: zId }), async (ctx, { visitId }) => {
    const v = (await ctx.db.get('visits', visitId)) ?? fail('Not found', 'not_found', 404);
    const access = await accessTo(ctx, (await ctx.db.get('patients', v.patient_id))!);
    if (!access.family && ctx.user!.role !== 'reception') fail('You do not have permission to do this', 'forbidden', 403);
    if (v.status !== 'booked') fail('This visit has already started');
    return ctx.db.update('visits', visitId, { status: 'cancelled', ended_at: ctx.now });
  }),

  'care': action('user', z.object({ patientId: zId }), async (ctx, { patientId }) => {
    const { patient: p } = await patientFor(ctx, patientId, 'medical');
    const visits = (await ctx.db.find('visits', { patient_id: patientId }, { order: 'created_at', desc: true, limit: 20 }));
    const v = await currentVisit(ctx, patientId) ?? visits[0];
    const ids = visits.map(x => x.id);
    const orders = ids.length ? await ctx.db.find('orders', { visit_id: ids }, { order: 'created_at', desc: true }) : [];
    const doses = v ? await ctx.db.find('doses', { visit_id: v.id, dropped: false }, { order: 'due_at' }) : [];
    return {
      now: ctx.now, allergies: p.allergies, blood: p.blood,
      medicines: orders.filter(o => o.kind === 'medicine' && o.visit_id === v?.id && o.status !== 'cancelled').map(o => {
        const mine = doses.filter(d => d.order_id === o.id);
        return { id: o.id, name: o.name, details: o.details, next: mine.find(d => !d.given_at)?.due_at ?? null, given: mine.filter(d => d.given_at).length, total: mine.length };
      }),
      reports: await Promise.all(orders.filter(o => o.kind !== 'medicine' && o.status !== 'cancelled').map(o => stageOf(ctx, o))),
      vitals: v ? await ctx.db.find('vitals', { visit_id: v.id }, { order: 'created_at', desc: true, limit: 8 }) : [],
      notes: v ? await Promise.all((await ctx.db.find('notes', { visit_id: v.id, shared: true }, { order: 'created_at', desc: true })).map(async n => ({ id: n.id, text: n.text, at: n.created_at, by: (await doctorName(ctx, n.by_id))?.name }))) : [],
      visits: await Promise.all(visits.filter(x => x.ended_at && x.status !== 'cancelled').map(async x => ({ id: x.id, kind: x.kind, date: x.date, reason: x.reason, doctor: await doctorName(ctx, x.doctor_id) }))),
      current: v && v.status !== 'cancelled' && v.arrived_at ? { id: v.id as string, date: v.date as string } : null,
    };
  }),

  'bill': action('user', z.object({ visitId: zId }), async (ctx, { visitId }) => {
    const { visit, patient: p, access } = await visitFor(ctx, visitId, 'bill');
    const { bill, claim, policy, payments } = await billFor(ctx, visit);
    // Someone who may pay but may not see health details gets the amounts without the names of tests and medicines.
    if (access.family && !access.medical) for (const l of bill.lines) if (PRIVATE[l.category]) l.label = PRIVATE[l.category] + (l.amount < 0 ? ' (returned)' : '');
    return {
      now: ctx.now, access, bill, locked: !!visit.locked_at, kind: visit.kind, ended: !!visit.ended_at, patient: { id: p.id, name: p.name, uhid: p.uhid },
      policy: policy && { insurer: policy.insurer, tpa: policy.tpa, number: policy.policy_no, roomCap: policy.room_cap, copay: policy.copay_pct, left: policy.sum_left },
      claim: claim && { stage: claim.stage, clockAt: claim.clock_at, clockMin: claim.clock_min, query: claim.query, preOk: claim.pre_ok, log: claim.log },
      payments: payments.filter(x => x.status === 'paid').map(x => ({ id: x.id, payer: x.payer, amount: x.amount, method: x.method, at: x.paid_at, receipt: x.receipt })),
      shares: await ctx.db.find('shares', { visit_id: visitId, status: ['open', 'paid'] }, { order: 'created_at' }).then(l => l.map((s): Row => ({ ...s, phone: !access.family || access.manage || s.phone === ctx.user!.phone ? s.phone : null }))),
      payMode: ctx.services.payments?.mode ?? null,
    };
  }),
  'bill.rooms': action('user', z.object({ visitId: zId, days: z.number().int().min(1).max(30) }), async (ctx, { visitId, days }) => {
    const { visit } = await visitFor(ctx, visitId, 'bill');
    const { bill, policy } = await billFor(ctx, visit);
    const stayDays = Math.max(1, bill.lines.filter(l => l.category === 'room').reduce((n, l) => n + l.qty, 0));
    const linkedPerDay = Math.round(bill.lines.filter(l => ROOM_LINKED.includes(l.category) && l.category !== 'room' && l.category !== 'procedure').reduce((n, l) => n + l.amount, 0) / stayDays);
    const current = await ctx.db.get('beds', visit.bed_id);
    const kinds = new Map<string, Row>();
    for (const b of await ctx.db.find('beds', { status: ['free', 'occupied', 'cleaning'] }, { order: 'rate' })) if (['general', 'twin', 'private', 'deluxe'].includes(b.category)) {
      const k = kinds.get(b.category) ?? { category: b.category, rate: b.rate, free: 0 }; if (b.status === 'free') k.free++; kinds.set(b.category, k);
    }
    return [...kinds.values()].map((k): Row => ({ ...k, current: current?.category === k.category, ...projectRoom({ rate: k.rate, category: k.category, days, linkedPerDay, policy }) }));
  }),

  'pay.start': action('user', z.object({ visitId: zId, amount: zMoney, method: z.enum(['upi', 'card', 'netbanking']), shareId: zId.optional() }), async (ctx, i) => {
    const { visit, patient: p } = await visitFor(ctx, i.visitId, 'pay');
    const gateway = ctx.services.payments ?? fail('Online payment is not switched on yet. Please pay at the billing desk', 'payments_off');
    if (visit.status === 'cancelled') fail('This visit was cancelled');
    const { bill } = await billFor(ctx, visit);
    if (visit.locked_at && i.amount > bill.due) fail('This is more than the amount left to pay');
    if (i.shareId) {
      const s = await ctx.db.get('shares', i.shareId);
      if (s?.visit_id !== visit.id || s?.status !== 'open' || s.amount !== i.amount) fail('This share has changed. Open the bill again');
    }
    const id = newId();
    const ask = { id, amount: i.amount, name: ctx.user!.name as string, phone: ctx.user!.phone as string, about: `${(await hospitalOf(ctx)).name} bill ${p.uhid}` };
    await ctx.db.insert('payments', { id, visit_id: visit.id, user_id: ctx.user!.id, payer: ctx.user!.name, amount: i.amount, method: i.method, status: 'pending', share_id: i.shareId ?? null, created_at: ctx.now });
    const answer: { id: string; url: string | null; mode: 'test' | 'live' } = { id, url: null, mode: gateway!.mode };
    ctx.after!(async database => {
      const link = await gateway!.createLink(ask).catch(e => { console.error('Payment link failed:', (e as Error).message); return null; });
      await database.tx(db => db.update('payments', id, link ? { gateway_id: link.gatewayId, url: link.url } : { status: 'failed' }));
      return link ? { ...answer, url: link.url } : fail('The payment page did not open. Try again in a minute, or pay at the billing desk', 'payments_off', 502);
    });
    return answer;
  }),
  'pay.status': action('user', z.object({ id: zId }), async (ctx, { id }) => {
    const p = await ctx.db.get('payments', id);
    if (p?.user_id !== ctx.user!.id) fail('Not found', 'not_found', 404);
    return { status: p!.status, receipt: p!.receipt, amount: p!.amount };
  }),
  /** Stands in for the payment gateway while no real one is connected. */
  'pay.test': action('user', z.object({ id: zId }), async (ctx, { id }) => {
    if (ctx.services.payments?.mode !== 'test') fail('Not available', 'not_found', 404);
    const p = await ctx.db.get('payments', id);
    if (p?.user_id !== ctx.user!.id) fail('Not found', 'not_found', 404);
    return settlePayment(ctx, p!);
  }),
  'share.set': action('user', z.object({ visitId: zId, shares: z.array(z.object({ attenderId: zId.nullable(), amount: zMoney })).max(9) }), async (ctx, i) => {
    const { visit, patient: p } = await visitFor(ctx, i.visitId, 'pay');
    const { bill } = await billFor(ctx, visit);
    const old = await ctx.db.find('shares', { visit_id: visit.id, status: 'open' });
    if (i.shares.reduce((n, s) => n + s.amount, 0) > bill.due) fail('The shares add up to more than the amount left to pay');
    for (const s of old) await ctx.db.update('shares', s.id, { status: 'replaced' });
    for (const s of i.shares) {
      const a = s.attenderId ? await ctx.db.get('attenders', s.attenderId) : null;
      if (s.attenderId && (a?.patient_id !== p.id || !a?.active || !a?.can_pay)) fail('One of these people cannot see the bill. Turn on bills for them first');
      await ctx.db.insert('shares', { id: newId(), visit_id: visit.id, phone: a?.phone ?? p.phone, name: a?.name ?? p.name, amount: s.amount, status: 'open', created_at: ctx.now });
    }
    return {};
  }),

  'help.ask': action('user', z.object({ patientId: zId, kind: z.string().refine(k => Object.hasOwn(HELP, k)), note: z.string().trim().max(200).optional() }), async (ctx, i) => {
    await patientFor(ctx, i.patientId, 'family');
    const visit = (await currentVisit(ctx, i.patientId)) ?? fail('Help is available once you are at the hospital');
    const open = await ctx.db.find('tasks', { patient_id: i.patientId, kind: i.kind, status: ['open', 'taken'] });
    if (open.length) return open[0];
    const [role, limit, urgent] = HELP[i.kind];
    return ctx.db.insert('tasks', { id: newId(), patient_id: i.patientId, visit_id: visit!.id, kind: i.kind, note: i.note || null, place: await place(ctx, visit) ?? 'OPD', role, status: 'open', urgent, by_id: ctx.user!.id, limit_min: limit, created_at: ctx.now });
  }),
  'help.nudge': action('user', z.object({ stepId: zId }), async (ctx, { stepId }) => {
    const step = (await ctx.db.get('steps', stepId)) ?? fail('Not found', 'not_found', 404);
    const { visit, patient: p } = await visitFor(ctx, step!.visit_id, 'family');
    if (step!.status !== 'active') fail('This step is already finished');
    const role = step!.holder === 'insurer' ? 'insurance' : step!.holder;
    if (role === 'family') fail('This step is waiting for you');
    const [last] = await ctx.db.find('tasks', { visit_id: visit.id, kind: 'nudge', role }, { order: 'created_at', desc: true, limit: 1 });
    if (last && ctx.now - last.created_at < 15 * MIN) fail('They were reminded a few minutes ago', 'slow_down', 429);
    return ctx.db.insert('tasks', { id: newId(), patient_id: p.id, visit_id: visit.id, kind: 'nudge', note: step!.key, place: await place(ctx, visit) ?? 'OPD', role, status: 'open', urgent: true, by_id: ctx.user!.id, limit_min: 10, created_at: ctx.now });
  }),

  'docs.add': action('user', z.object({ patientId: zId, kind: z.enum(PAPER_KINDS), ...photo }), async (ctx, i) => {
    realPhoto(i);
    const { access } = await docAccess(ctx, i.patientId);
    if (!access.family && !['reception', 'insurance', 'nurse'].includes(ctx.user!.role)) fail('You do not have permission to do this', 'forbidden', 403);
    if ((await ctx.db.find('documents', { patient_id: i.patientId }, { limit: 40 })).length >= 40) fail('There are already 40 documents for this patient');
    const d = await ctx.db.insert('documents', { id: newId(), patient_id: i.patientId, kind: i.kind, mime: i.mime, data: i.data, by_id: ctx.user!.id, created_at: ctx.now });
    await audit(ctx, 'document_added', i.patientId, i.kind);
    if (access.family) await answerAsk(ctx, i.patientId, i.kind);
    return { id: d.id };
  }),
  'docs.list': action('user', z.object({ patientId: zId }), async (ctx, { patientId }) => {
    const { sees } = await docAccess(ctx, patientId);
    return (await ctx.db.find('documents', { patient_id: patientId }, { order: 'created_at', desc: true })).filter(d => sees(d.kind)).map(d => ({ id: d.id, kind: d.kind, at: d.created_at }));
  }),
  'docs.get': action('user', z.object({ id: zId }), async (ctx, { id }) => {
    const d = (await ctx.db.get('documents', id)) ?? fail('Not found', 'not_found', 404);
    const { sees } = await docAccess(ctx, d!.patient_id);
    if (!sees(d!.kind)) fail('You do not have permission to see this', 'forbidden', 403);
    await audit(ctx, 'document_opened', d!.patient_id, d!.kind);
    return { mime: d!.mime, data: d!.data };
  }),
};

/** Reports need health access; insurance and identity papers need bill access. */
async function docAccess(ctx: Ctx, patientId: string) {
  const { access } = await patientFor(ctx, patientId, 'journey');
  return { access, sees: (kind: string) => kind === 'old_report' || kind === 'other' ? access.medical || ctx.user!.role === 'insurance' : access.bill };
}

/** Marks a payment as received. Calling it twice for the same payment changes nothing. */
export async function settlePayment(ctx: Ctx, p: Row) {
  if (p.status === 'paid') return { receipt: p.receipt };
  const receipt = 'R' + dayOf(ctx.now).replace(/-/g, '').slice(2) + newId(5).toUpperCase();
  await ctx.db.update('payments', p.id, { status: 'paid', paid_at: ctx.now, receipt });
  if (p.share_id) await ctx.db.update('shares', p.share_id, { status: 'paid' });
  const visit = (await ctx.db.get('visits', p.visit_id))!;
  await audit(ctx, 'payment', visit.patient_id, `${p.method} ${p.amount / 100}`);
  await advance(ctx, p.visit_id);
  return { receipt };
}
