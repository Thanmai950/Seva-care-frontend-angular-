import { z } from 'zod';
import { action, audit, DAY, dayOf, fail, MIN, must, newId, ROLES, uses, zId, zPhone, zText, type Ctx } from '../kernel';
import { billFor } from '../journey';
import type { Row } from '../schema';

/** Once there is a chairman, only the chairman decides who sits on the board. */
const guardTop = async (ctx: Ctx, target: Row | undefined, role: string) => {
  if (ctx.user!.role === 'chairman' || !['chairman', 'board'].some(r => r === role || r === target?.role)) return;
  if ((await ctx.db.find('users', { role: 'chairman', active: true })).length) fail('Only the chairman can change who is on the board', 'forbidden', 403);
};

export const manage = {
  /** Totals only. The board never sees a patient's name or records here. */
  'board.overview': action(['chairman', 'board', 'admin'], z.object({}), async ctx => {
    const { now, db } = ctx, today = dayOf(now);
    const beds = await db.find('beds', { status: ['free', 'occupied', 'cleaning'] }), open = await db.find('visits', { kind: 'ipd', ended_at: null }), opd = await db.find('visits', { kind: 'opd', date: today });
    const paid = await db.find('payments', { status: 'paid' }, { since: ['paid_at', now - 8 * DAY] }), claims = await db.find('claims', { stage: ['pre_sent', 'final_sent', 'final_ok'] }), steps = await db.find('steps', { status: 'active' });
    const fares = (await db.find('trips', { status: 'done' }, { since: ['paid_at', now - 8 * DAY] })), out = await db.find('trips', { status: ['sent', 'going', 'there', 'moving'], away_id: null }), asked = await db.find('trips', { status: 'asked', away_id: null });
    const tasks = await db.find('tasks', {}, { order: 'created_at', desc: true, limit: 300 });
    const done = (await db.find('visits', { kind: 'ipd', status: 'ended' }, { order: 'ended_at', desc: true, limit: 30 }));
    const live = new Set([...open, ...opd.filter(v => !v.ended_at)].map(v => v.id));
    let running = 0, owed = 0; for (const v of open) { const { bill } = await billFor(ctx, v); running += bill.total; owed += Math.max(0, bill.due); }
    const group = <T extends Row>(rows: T[], key: string) => rows.reduce<Record<string, T[]>>((m, r) => { (m[r[key]] ??= []).push(r); return m; }, {});
    const exits: number[] = [];
    for (const v of done) { const [f] = await db.find('steps', { visit_id: v.id, key: 'fit' }); if (f?.done_at) exits.push((v.ended_at - f.done_at) / MIN); }
    const waits = steps.filter(s => live.has(s.visit_id) && s.holder !== 'family' && s.limit_min);
    const finished = tasks.filter(t => t.status === 'done');
    return {
      now,
      wards: Object.entries(group(beds, 'ward')).map(([ward, b]) => ({ ward, total: b.length, occupied: b.filter(x => x.status === 'occupied').length, cleaning: b.filter(x => x.status === 'cleaning').length })),
      days: Array.from({ length: 7 }, (_, i) => { const day = dayOf(now - (6 - i) * DAY); return { day, amount: paid.filter(p => dayOf(p.paid_at) === day).reduce((n, p) => n + p.amount, 0) + fares.filter(t => dayOf(t.paid_at) === day).reduce((n, t) => n + t.fare, 0) }; }),
      ambulances: (await uses(ctx, 'ambulance')) ? { total: (await db.find('vehicles', { active: true })).length, out: new Set(out.filter(t => t.status !== 'sent' || !t.when_at || t.when_at < now + 60 * MIN).map(t => t.vehicle_id)).size, waiting: asked.filter(t => t.urgent).length } : null,
      money: { running, owed, atInsurers: claims.filter(c => c.stage === 'final_ok').reduce((n, c) => n + c.final_ok, 0) },
      opd: { total: opd.filter(v => v.status !== 'cancelled').length, seen: opd.filter(v => ['after_doctor', 'ended'].includes(v.status)).length },
      waits: Object.entries(group(waits, 'holder')).map(([holder, s]) => ({ holder, count: s.length, late: s.filter(x => now - x.started_at > x.limit_min * MIN).length, longest: Math.round(Math.max(...s.map(x => now - x.started_at)) / MIN) })).sort((a, b) => b.late - a.late || b.longest - a.longest),
      claims: { withInsurer: claims.filter(c => ['pre_sent', 'final_sent'].includes(c.stage)).length, late: claims.filter(c => c.clock_at && now - c.clock_at > c.clock_min * MIN).length, questions: claims.filter(c => c.query).length },
      exitMinutes: exits.length ? Math.round(exits.reduce((a, b) => a + b, 0) / exits.length) : null, exitCount: exits.length,
      help: { open: tasks.filter(t => t.status !== 'done').length, late: tasks.filter(t => t.status !== 'done' && now - t.created_at > t.limit_min * MIN).length, avgMinutes: finished.length ? Math.round(finished.reduce((n, t) => n + (t.done_at - t.created_at), 0) / finished.length / MIN) : null },
    };
  }),
  'staff.list': action(['admin', 'chairman'], z.object({}), async ctx => (await ctx.db.find('users', { role: ROLES }, { order: 'name' })).map(u => ({ id: u.id, name: u.name, phone: u.phone, role: u.role, title: u.title, dept: u.dept, active: u.active, fee: u.fee, days: u.days, from: u.from_time, to: u.to_time, slot: u.slot_min, pay: u.pay, signs: u.signs as string[] }))),
  'staff.save': action(['admin', 'chairman'], z.object({ id: zId.optional(), name: zText(80), phone: zPhone, role: z.enum(ROLES as [string, ...string[]]), title: z.string().trim().max(80).optional(), dept: z.string().trim().max(60).optional(), fee: z.number().int().min(0).max(10_000_000).nullable().optional(), signs: z.array(z.enum(['lab', 'scan'])).max(2).optional() }), async (ctx, i) => {
    const row = { name: i.name, role: i.role, title: i.title || null, dept: i.dept || null, active: true, ...(i.fee !== undefined ? { fee: i.role === 'doctor' ? i.fee : null } : {}) };
    const [same] = await ctx.db.find('users', { phone: i.phone }), u = i.id ? await must(ctx, 'users', i.id) : same;
    if (i.id && same && same.id !== i.id) fail(`This number already belongs to ${same.name}`);
    if (u?.id === ctx.user!.id && i.role !== u!.role) fail('You cannot change your own job');
    await guardTop(ctx, u, i.role);
    // Someone who only signs reports cannot be booked by patients, until they are given outpatient hours.
    const signs = i.role === 'doctor' ? i.signs ?? u?.signs ?? [] : [];
    Object.assign(row, { signs }, signs.length && u?.days == null ? { days: [] } : !signs.length && u?.days?.length === 0 ? { days: null } : {});
    await audit(ctx, 'staff_saved', null, `${i.name}: ${i.role}`);
    // A new job means signing in again, so an old session never carries new access.
    if (u && (u.role !== i.role || u.phone !== i.phone || !u.active)) for (const s of await ctx.db.find('sessions', { user_id: u.id })) await ctx.db.update('sessions', s.id, { expires_at: 0 });
    // The old password belongs to whoever held the old number.
    return u ? ctx.db.update('users', u.id, { ...row, phone: i.phone, ...(u.phone !== i.phone ? { pass_hash: null, pass_tries: 0, pass_wait: null } : {}) }) : ctx.db.insert('users', { id: newId(), phone: i.phone, created_at: ctx.now, ...row });
  }),
  'staff.active': action(['admin', 'chairman'], z.object({ id: zId, active: z.boolean() }), async (ctx, { id, active }) => {
    const u = await must(ctx, 'users', id);
    if (u.id === ctx.user!.id) fail('You cannot switch off your own account');
    await guardTop(ctx, u, u.role);
    await audit(ctx, active ? 'staff_on' : 'staff_off', null, u.name);
    await ctx.db.update('users', id, { active });
    if (!active) for (const s of await ctx.db.find('sessions', { user_id: id })) if (s.expires_at > ctx.now) await ctx.db.update('sessions', s.id, { expires_at: 0 });
    return {};
  }),
  'tariff.list': action(['admin'], z.object({}), async ctx => ctx.db.find('tariff', {}, { order: 'label' })),
  'tariff.price': action(['admin'], z.object({ id: zId, price: z.number().int().min(0).max(100_000_000), payable: z.boolean(), active: z.boolean().optional(), tags: z.array(z.string().trim().toLowerCase().min(2).max(40)).max(10).optional() }), async (ctx, i) => {
    const t = await must(ctx, 'tariff', i.id);
    await audit(ctx, 'price_changed', null, `${t.label}: ${t.price / 100} to ${i.price / 100}`);
    return ctx.db.update('tariff', t.id, { price: i.price, payable: i.payable, ...(i.active != null ? { active: i.active } : {}), ...(i.tags ? { tags: i.tags } : {}) });
  }),
  'audit.list': action(['admin', 'chairman'], z.object({ signins: z.boolean().optional() }), async (ctx, { signins }) => {
    const rows = (await ctx.db.find('audit', {}, { order: 'at', desc: true, limit: 600 })).filter(r => signins || !['signed_in', 'sign_in_failed'].includes(r.action)).slice(0, 150), out: Row[] = [];
    for (const r of rows) out.push({ ...r, by: (await ctx.db.get('users', r.user_id))?.name ?? null, uhid: (await ctx.db.get('patients', r.patient_id))?.uhid ?? null });
    return out;
  }),
};
