import { z } from 'zod';
import { action, atTime, audit, DAY, dayOf, fail, hospitalOf, MIN, must, needs, newId, ROLES, visitFor, zId, zText, type Ctx, type Role } from '../kernel';
import { addCharge } from '../journey';
import type { Row } from '../schema';

const zDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter the day as YYYY-MM-DD'), zTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter the time as HH:MM');
const nextDay = (day: string, n = 1) => dayOf(atTime(day, '12:00') + n * DAY);
export const weekday = (day: string) => new Date(day + 'T12:00:00Z').getUTCDay();
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

/** Whether a doctor sees outpatients on a day, from their usual days, approved leave and how many tokens fit. */
export async function dayState(ctx: Ctx, d: Row, day: string, visits: Row[]): Promise<{ open: boolean; why: string | null; left: number }> {
  const slot = d.slot_min || 10, max = d.from_time && d.to_time ? Math.max(1, Math.floor((minutes(d.to_time) - minutes(d.from_time)) / slot)) : 60, left = Math.max(0, max - visits.filter(v => v.status !== 'cancelled').length);
  if (d.days && !d.days.includes(weekday(day))) return { open: false, why: 'The doctor does not see patients on this day. Choose another day', left: 0 };
  const away = (await ctx.db.find('leaves', { user_id: d.id, status: 'approved' })).some(l => l.from_day <= day && l.to_day >= day);
  if (away) return { open: false, why: 'The doctor is away on this day. Choose another day', left: 0 };
  if (day === dayOf(ctx.now) && d.to_time && ctx.now > atTime(day, d.to_time)) return { open: false, why: 'The doctor has finished for today. Choose another day', left: 0 };
  return left ? { open: true, why: null, left } : { open: false, why: 'This day is full. Choose another day', left: 0 };
}

const CHECKS = ['identity', 'consent', 'site', 'allergies', 'fasting'] as const;
const THEATRE: Role[] = ['doctor', 'nurse', 'admin'];
const opOf = async (ctx: Ctx, id: string) => { await needs(ctx, 'theatre'); return must(ctx, 'operations', id); };

export const work = {
  'doctor.days': action('user', z.object({ doctorId: zId }), async (ctx, { doctorId }) => {
    const d = await must(ctx, 'users', doctorId), today = dayOf(ctx.now), out: { day: string; open: boolean; left: number }[] = [];
    if (d.role !== 'doctor') fail('Choose a doctor');
    for (let n = 0; n < 14; n++) { const day = nextDay(today, n), s = await dayState(ctx, d, day, await ctx.db.find('visits', { doctor_id: d.id, date: day, kind: 'opd' })); out.push({ day, open: s.open, left: s.left }); }
    return out;
  }),
  'doctor.hours': action(['admin', 'doctor'], z.object({ id: zId.optional(), days: z.array(z.number().int().min(0).max(6)).min(1, 'Choose at least one day'), from: zTime, to: zTime, slot: z.number().int().min(3).max(120) }), async (ctx, i) => {
    const id = i.id ?? ctx.user!.id;
    if (ctx.user!.role === 'doctor' && id !== ctx.user!.id) fail('You can only change your own hours', 'forbidden', 403);
    if ((await must(ctx, 'users', id)).role !== 'doctor') fail('Only doctors have consulting hours');
    if (i.from >= i.to) fail('The end time must be after the start time');
    await ctx.db.update('users', id, { days: [...new Set(i.days)].sort(), from_time: i.from, to_time: i.to, slot_min: i.slot });
    return {};
  }),

  'my.work': action(ROLES, z.object({}), async ctx => {
    const u = ctx.user!, today = dayOf(ctx.now), [on] = await ctx.db.find('duty', { user_id: u.id, out_at: null });
    return {
      now: ctx.now, today, onSince: (on?.in_at ?? null) as number | null, shifts: await ctx.db.find('shifts', { user_id: u.id }, { since: ['day', today], order: 'day', limit: 14 }),
      leaves: await ctx.db.find('leaves', { user_id: u.id }, { order: 'created_at', desc: true, limit: 8 }), hours: u.role === 'doctor' ? { days: u.days as number[] | null, from: u.from_time as string | null, to: u.to_time as string | null, slot: u.slot_min as number | null } : null,
      worked: Math.round((await ctx.db.find('duty', { user_id: u.id }, { since: ['in_at', atTime(today.slice(0, 8) + '01', '00:00')] })).reduce((n, d) => n + ((d.out_at ?? ctx.now) - d.in_at), 0) / MIN),
    };
  }),
  'duty.toggle': action(ROLES, z.object({}), async ctx => {
    const [on] = await ctx.db.find('duty', { user_id: ctx.user!.id, out_at: null });
    on ? await ctx.db.update('duty', on.id, { out_at: ctx.now }) : await ctx.db.insert('duty', { id: newId(), user_id: ctx.user!.id, in_at: ctx.now });
    return { on: !on };
  }),
  'leave.ask': action(ROLES, z.object({ from: zDay, to: zDay, reason: z.string().trim().max(200).optional() }), async (ctx, i) => {
    if (i.from < dayOf(ctx.now) || i.to < i.from || i.to > nextDay(i.from, 90)) fail('Check the dates. Leave starts today or later, and ends within 90 days');
    if ((await ctx.db.find('leaves', { user_id: ctx.user!.id, status: ['asked', 'approved'] })).some(l => l.from_day <= i.to && l.to_day >= i.from)) fail('You already have leave on some of these days');
    return ctx.db.insert('leaves', { id: newId(), user_id: ctx.user!.id, from_day: i.from, to_day: i.to, reason: i.reason || null, status: 'asked', created_at: ctx.now });
  }),
  'leave.cancel': action(ROLES, z.object({ id: zId }), async (ctx, { id }) => {
    const l = await must(ctx, 'leaves', id);
    if (l.user_id !== ctx.user!.id || !['asked', 'approved'].includes(l.status) || l.to_day < dayOf(ctx.now)) fail('This leave cannot be cancelled');
    return ctx.db.update('leaves', id, { status: 'cancelled' });
  }),
  'leaves.list': action(['admin', 'chairman'], z.object({}), async ctx => {
    const rows = [...await ctx.db.find('leaves', { status: 'asked' }, { order: 'from_day' }), ...await ctx.db.find('leaves', { status: 'approved' }, { since: ['to_day', dayOf(ctx.now)], order: 'from_day' })];
    return Promise.all(rows.map(async (l): Promise<Row> => { const u = (await ctx.db.get('users', l.user_id))!; return { ...l, name: u.name, role: u.role, bookings: u.role === 'doctor' ? (await booked(ctx, l)).length : 0 }; }));
  }),
  'leave.decide': action(['admin', 'chairman'], z.object({ id: zId, ok: z.boolean() }), async (ctx, { id, ok }) => {
    const l = await must(ctx, 'leaves', id);
    if (l.status !== 'asked') fail('This was already decided');
    if (l.user_id === ctx.user!.id) fail('Someone else has to decide on your own leave', 'forbidden', 403);
    await ctx.db.update('leaves', id, { status: ok ? 'approved' : 'declined', by_id: ctx.user!.id });
    const u = (await ctx.db.get('users', l.user_id))!, hit = ok && u.role === 'doctor' ? await booked(ctx, l) : [];
    if (ok) for (const s of await ctx.db.find('shifts', { user_id: u.id }, { since: ['day', l.from_day] })) if (s.day <= l.to_day && s.shift !== 'off') await ctx.db.update('shifts', s.id, { shift: 'off' });
    if (hit.length) await ctx.db.insert('tasks', { id: newId(), kind: 'rebook', note: `${u.name} is away from ${l.from_day} to ${l.to_day}. ${hit.length} booked ${hit.length > 1 ? 'patients need' : 'patient needs'} another day`, place: 'Front desk', role: 'reception', status: 'open', limit_min: 240, by_id: ctx.user!.id, created_at: ctx.now });
    await audit(ctx, ok ? 'leave_approved' : 'leave_declined', null, `${u.name}: ${l.from_day} to ${l.to_day}`);
    return {};
  }),

  'rota.week': action(['admin', 'nurse', 'chairman'], z.object({ from: zDay }), async (ctx, { from }) => {
    const to = nextDay(from, 6), staff = (await ctx.db.find('users', { role: ROLES, active: true }, { order: 'name' })).filter(u => !['board', 'chairman'].includes(u.role));
    const shifts = (await ctx.db.find('shifts', {}, { since: ['day', from] })).filter(s => s.day <= to), away = (await ctx.db.find('leaves', { status: 'approved' }, { since: ['to_day', from] })).filter(l => l.from_day <= to), on = new Set((await ctx.db.find('duty', { out_at: null })).map(d => d.user_id));
    return { days: Array.from({ length: 7 }, (_, n) => nextDay(from, n)), people: staff.map(u => ({ id: u.id as string, name: u.name as string, role: u.role as string, onDuty: on.has(u.id), shifts: shifts.filter(s => s.user_id === u.id).map(s => ({ day: s.day as string, shift: s.shift as string, area: s.area as string | null })), away: away.filter(l => l.user_id === u.id).map(l => ({ from: l.from_day as string, to: l.to_day as string })) })) };
  }),
  'rota.set': action(['admin'], z.object({ userId: zId, days: z.array(zDay).min(1).max(31), shift: z.enum(['morning', 'evening', 'night', 'off']), area: z.string().trim().max(60).optional() }), async (ctx, i) => {
    const u = await must(ctx, 'users', i.userId);
    if (!u.role) fail('This person is not on the staff');
    const away = await ctx.db.find('leaves', { user_id: u.id, status: 'approved' });
    for (const day of i.days) {
      if (i.shift !== 'off' && away.some(l => l.from_day <= day && l.to_day >= day)) fail(`${u.name} is on leave on ${day}`);
      const [old] = await ctx.db.find('shifts', { user_id: u.id, day }), row = { shift: i.shift, area: i.area || null };
      old ? await ctx.db.update('shifts', old.id, row) : await ctx.db.insert('shifts', { id: newId(), user_id: u.id, day, ...row });
    }
    return {};
  }),

  'theatre.day': action(THEATRE, z.object({ day: zDay }), async (ctx, { day }) => {
    await needs(ctx, 'theatre');
    const h = await hospitalOf(ctx), rows = (await ctx.db.find('operations', {}, { since: ['start_at', atTime(day, '00:00')], order: 'start_at' })).filter(o => o.start_at < atTime(day, '00:00') + DAY && o.status !== 'cancelled'), named = ctx.user!.role !== 'admin';
    return { now: ctx.now, theatres: h.theatres as string[], list: await Promise.all(rows.map(async (o): Promise<Row> => { const p = (await ctx.db.get('patients', o.patient_id))!, b = await ctx.db.get('beds', (await ctx.db.get('visits', o.visit_id))!.bed_id); return { ...o, doctor: (await ctx.db.get('users', o.doctor_id))?.name, patient: named ? { name: p.name, uhid: p.uhid, allergies: p.allergies } : null, bed: b?.number ?? null }; })) };
  }),
  'theatre.book': action(['doctor'], z.object({ visitId: zId, theatre: zText(40), code: zId, day: zDay, time: zTime, minutes: z.number().int().min(10).max(1440) }), async (ctx, i) => {
    await needs(ctx, 'theatre');
    const { visit, patient } = await visitFor(ctx, i.visitId, 'medical'), t = await must(ctx, 'tariff', i.code), start = atTime(i.day, i.time), end = start + i.minutes * MIN;
    if (visit.kind !== 'ipd' || visit.status !== 'admitted') fail('Only patients in a ward can be booked');
    if (!(await hospitalOf(ctx)).theatres.includes(i.theatre)) fail('Choose a theatre');
    if (t.category !== 'procedure' || !t.active) fail('Choose an operation');
    if (start < ctx.now - 30 * MIN || start > ctx.now + 90 * DAY) fail('Choose a time in the next 90 days');
    const near = (await ctx.db.find('operations', { status: ['planned', 'running'] }, { since: ['start_at', start - DAY] })).filter(o => o.start_at < end && o.start_at + o.minutes * MIN > start);
    if (near.some(o => o.theatre === i.theatre)) fail('This theatre is already booked at that time');
    if (near.some(o => o.doctor_id === ctx.user!.id)) fail('You already have an operation at that time');
    if (near.some(o => o.patient_id === patient.id)) fail('This patient already has an operation at that time');
    await audit(ctx, 'operation_booked', patient.id, t.label);
    return ctx.db.insert('operations', { id: newId(), visit_id: visit.id, patient_id: patient.id, doctor_id: ctx.user!.id, theatre: i.theatre, name: t.label, code: t.id, start_at: start, minutes: i.minutes, status: 'planned', created_at: ctx.now });
  }),
  'theatre.check': action(['doctor', 'nurse'], z.object({ id: zId, check: z.enum(CHECKS), on: z.boolean() }), async (ctx, i) => {
    const o = await opOf(ctx, i.id);
    if (o.status !== 'planned') fail('This operation has already started');
    return ctx.db.update('operations', o.id, { checks: i.on ? [...new Set([...o.checks, i.check])] : o.checks.filter((c: string) => c !== i.check) });
  }),
  'theatre.start': action(['doctor', 'nurse'], z.object({ id: zId }), async (ctx, { id }) => {
    const o = await opOf(ctx, id);
    if (o.status !== 'planned') fail('This operation has already started');
    if (o.checks.length < CHECKS.length) fail('Finish every safety check first');
    if ((await ctx.db.find('operations', { theatre: o.theatre, status: 'running' })).length) fail('Another operation is still going on in this theatre');
    await audit(ctx, 'operation_started', o.patient_id, o.name);
    return ctx.db.update('operations', id, { status: 'running', began_at: ctx.now });
  }),
  'theatre.finish': action(['doctor', 'nurse'], z.object({ id: zId }), async (ctx, { id }) => {
    const o = await opOf(ctx, id);
    if (o.status !== 'running') fail('This operation is not going on');
    await addCharge(ctx, o.visit_id, o.code);
    await audit(ctx, 'operation_finished', o.patient_id, o.name);
    return ctx.db.update('operations', id, { status: 'done', ended_at: ctx.now });
  }),
  'theatre.cancel': action(['doctor'], z.object({ id: zId }), async (ctx, { id }) => {
    const o = await opOf(ctx, id);
    if (o.status !== 'planned') fail('This operation has already started');
    if (o.doctor_id !== ctx.user!.id) fail('Only the surgeon can cancel this', 'forbidden', 403);
    await audit(ctx, 'operation_cancelled', o.patient_id, o.name);
    return ctx.db.update('operations', id, { status: 'cancelled' });
  }),
};
const booked = async (ctx: Ctx, l: Row) => (await ctx.db.find('visits', { doctor_id: l.user_id, kind: 'opd', status: 'booked' }, { since: ['date', l.from_day] })).filter(v => v.date <= l.to_day);
