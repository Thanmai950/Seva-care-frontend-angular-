import { z } from 'zod';
import { roomDays } from '../bill';
import { action, atTime, audit, DAY, dayOf, fail, hospitalOf, must, newId, uses, visitFor, zId, zMoney, zText, type Ctx, type Role } from '../kernel';
import { advance, billFor } from '../journey';
import type { Row } from '../schema';
import { decideSalaries } from './pay';

const TOP: Role[] = ['chairman', 'board', 'admin'];
export const SPENDING = ['salaries', 'medicines', 'equipment', 'supplies', 'rent', 'power_water', 'repairs', 'food', 'other'] as const;
const monthsBack = (day: string, n: number) => { const [y, m] = day.split('-').map(Number), d = new Date(Date.UTC(y, m - 1 - n, 1)); return d.toISOString().slice(0, 10); };
const start = (day: string) => atTime(day, '00:00');
const sum = <T>(rows: T[], f: (r: T) => number) => rows.reduce((n, r) => n + f(r), 0);
const byKey = (rows: { key: string; amount: number }[]) => Object.entries(rows.reduce<Record<string, number>>((m, r) => { m[r.key] = (m[r.key] ?? 0) + r.amount; return m; }, {})).map(([key, amount]) => ({ key, amount })).filter(r => r.amount).sort((a, b) => b.amount - a.amount);

/** The two stretches of time a report compares: the one asked for, and the same length one period earlier. */
export function periods(kind: 'month' | 'last' | 'year', now: number): [[number, number], [number, number]] {
  const today = dayOf(now), m0 = monthsBack(today, 0), m1 = monthsBack(today, 1);
  if (kind === 'last') return [[start(m1), start(m0)], [start(monthsBack(today, 2)), start(m1)]];
  const from = kind === 'month' ? m0 : `${Number(today.slice(5, 7)) >= 4 ? today.slice(0, 4) : Number(today.slice(0, 4)) - 1}-04-01`, prev = kind === 'month' ? m1 : `${Number(from.slice(0, 4)) - 1}-04-01`;
  return [[start(from), now], [start(prev), Math.min(start(prev) + (now - start(from)), start(from))]];
}
async function figures(ctx: Ctx, from: number, to: number) {
  const { db } = ctx, inside = (t: number | null) => t != null && t >= from && t < to;
  const charges = (await db.find('charges', {}, { since: ['created_at', from] })).filter(x => inside(x.created_at) && !x.void_reason);
  const touched = [...await db.find('stays', { to_at: null }), ...await db.find('stays', {}, { since: ['to_at', from] })], ids = [...new Set(touched.map(x => x.visit_id as string))];
  const stays = ids.length ? await db.find('stays', { visit_id: ids }) : [];
  const room = ids.flatMap(id => roomDays(stays.filter(x => x.visit_id === id), ctx.now)).filter(d => inside(d.at));
  const paid = (await db.find('payments', { status: 'paid' }, { since: ['paid_at', from] })).filter(p => inside(p.paid_at));
  const spent = (await db.find('expenses', { status: 'recorded' }, { since: ['day', dayOf(from)] })).filter(e => e.day <= dayOf(to - 1));
  const visits = (await db.find('visits', {}, { since: ['arrived_at', from] })).filter(v => inside(v.arrived_at)), left = (await db.find('visits', { kind: 'ipd', status: 'ended' }, { since: ['ended_at', from] })).filter(v => inside(v.ended_at));
  const settled = (await db.find('claims', { stage: 'settled' }, { since: ['created_at', from - 120 * DAY] })).filter(x => inside(x.log.findLast((l: Row) => l.event === 'settled')?.at));
  // Fares that are on a hospital bill are already counted with it.
  const trips = (await db.find('trips', { status: 'done', away_id: null }, { since: ['done_at', from] })).filter(t => inside(t.done_at)), fares = trips.filter(t => !t.visit_id && t.fare), fees = (await db.find('trips', { status: 'done' }, { since: ['paid_at', from] })).filter(t => inside(t.paid_at)), quick = trips.filter(t => t.urgent && t.there_at);
  return {
    ambulance: { trips: trips.length, urgent: trips.filter(t => t.urgent).length, minutes: quick.length ? Math.round(sum(quick, t => t.there_at - t.created_at) / 60_000 / quick.length) : null },
    totals: { billed: sum(fares, t => t.fare) + sum(charges, x => x.amount) + sum(room, d => d.stay.rate), fromPatients: sum(paid, p => p.amount) + sum(fees, t => t.fare), fromInsurers: sum(settled, x => x.received ?? x.final_ok), spent: sum(spent, e => e.amount), outpatients: visits.filter(v => v.kind === 'opd').length, admitted: visits.filter(v => v.kind === 'ipd').length, wentHome: left.length, stayDays: left.length ? Math.round(10 * sum(left, v => v.ended_at - v.arrived_at) / DAY / left.length) / 10 : null },
    billedBy: byKey([...fares.map(t => ({ key: 'ambulance', amount: t.fare })), ...charges.map(x => ({ key: x.category, amount: x.amount })), { key: 'room', amount: sum(room, d => d.stay.rate) }]), paidBy: byKey([...paid.map(p => ({ key: p.method, amount: p.amount })), ...fees.map(t => ({ key: t.method, amount: t.fare }))]), spentBy: byKey(spent.map(e => ({ key: e.category, amount: e.amount }))), visits,
  };
}

/** Above the hospital's limit only the chairman decides. Below it, an administrator may too. Nobody decides on their own request. */
const mayDecide = async (ctx: Ctx, r: Row) => {
  if (r.by_id === ctx.user!.id) return false;
  if (r.kind === 'salaries') return ctx.user!.role === 'chairman';
  const limit = (await hospitalOf(ctx)).approve_above;
  return ctx.user!.role === 'chairman' || (ctx.user!.role === 'admin' && (limit == null || r.amount <= limit));
};
const boardOf = (ctx: Ctx) => ctx.db.find('users', { role: ['chairman', 'board'], active: true }, { order: 'name' });

export const lead = {
  /** Totals by department and doctor. No patient is named here. */
  'reports.get': action(TOP, z.object({ period: z.enum(['month', 'last', 'year']) }), async (ctx, { period }) => {
    const [[from, to], [pf, pt]] = periods(period, ctx.now), now = await figures(ctx, from, to), before = (await figures(ctx, pf, pt)).totals;
    const doctors = await ctx.db.find('users', { role: 'doctor' }, { order: 'name' }), claims = (await ctx.db.find('claims', {}, { since: ['created_at', from] })).filter(x => x.created_at < to), owed = [...await ctx.db.find('claims', { stage: 'final_ok' }), ...await ctx.db.find('claims', { short_state: 'open' })];
    const names = new Map((await ctx.db.find('policies', { id: [...new Set([...claims, ...owed].map(x => x.policy_id as string))] })).map(p => [p.id, p.insurer as string])), insurers = new Map<string, { name: string; claims: number; rejected: number; owed: number }>();
    const row = (x: Row) => { const n = names.get(x.policy_id) ?? 'Other', r = insurers.get(n) ?? { name: n, claims: 0, rejected: 0, owed: 0 }; insurers.set(n, r); return r; };
    for (const x of claims) { const r = row(x); r.claims++; if (x.stage === 'rejected') r.rejected++; } for (const x of owed) row(x).owed += x.short_state === 'open' ? x.short : x.final_ok;
    return {
      from, to, ambulance: await uses(ctx, 'ambulance') ? now.ambulance : null, totals: now.totals, before, billedBy: now.billedBy, paidBy: now.paidBy, spentBy: now.spentBy, insurers: [...insurers.values()].sort((a, b) => b.owed - a.owed || b.claims - a.claims),
      doctors: doctors.map(d => ({ id: d.id as string, name: d.name as string, dept: d.dept as string | null, opd: now.visits.filter(v => v.doctor_id === d.id && v.kind === 'opd').length, ipd: now.visits.filter(v => v.doctor_id === d.id && v.kind === 'ipd').length })).filter(d => d.opd || d.ipd).sort((a, b) => b.opd + b.ipd - a.opd - a.ipd),
    };
  }),

  'expenses.list': action(['admin', 'chairman'], z.object({}), async ctx => ({ limit: (await hospitalOf(ctx)).approve_above as number | null, list: (await ctx.db.find('expenses', {}, { order: 'created_at', desc: true, limit: 100 })) })),
  'expense.add': action(['admin'], z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), category: z.enum(SPENDING), payee: zText(100), amount: zMoney }), async (ctx, i) => {
    if (i.day > dayOf(ctx.now)) fail('The date cannot be in the future');
    const limit = (await hospitalOf(ctx)).approve_above, wait = limit != null && i.amount > limit;
    const e = await ctx.db.insert('expenses', { id: newId(), ...i, status: wait ? 'waiting' : 'recorded', by_id: ctx.user!.id, created_at: ctx.now });
    if (wait) await ctx.db.insert('requests', { id: newId(), kind: 'expense', amount: i.amount, reason: `${i.payee}, ${i.category.replace('_', ' and ')}`, expense_id: e.id, status: 'open', by_id: ctx.user!.id, created_at: ctx.now });
    await audit(ctx, 'expense_added', null, `${i.payee}: ${i.amount / 100}`);
    return { waiting: wait };
  }),
  'discount.ask': action(['billing'], z.object({ visitId: zId, amount: zMoney, reason: zText(300) }), async (ctx, i) => {
    const { visit } = await visitFor(ctx, i.visitId, 'bill'), { bill } = await billFor(ctx, visit);
    if (visit.ended_at) fail('This visit has ended');
    if (i.amount > bill.due) fail('This is more than the amount left to pay');
    if ((await ctx.db.find('requests', { visit_id: visit.id, status: 'open' })).length) fail('A request for this bill is already waiting');
    await audit(ctx, 'discount_asked', visit.patient_id, String(i.amount / 100));
    return ctx.db.insert('requests', { id: newId(), kind: 'discount', amount: i.amount, reason: i.reason, visit_id: visit.id, status: 'open', by_id: ctx.user!.id, created_at: ctx.now });
  }),
  'requests.list': action(['chairman', 'admin'], z.object({}), async ctx => ({ limit: (await hospitalOf(ctx)).approve_above as number | null, list: await Promise.all([...await ctx.db.find('requests', { status: 'open' }, { order: 'created_at' }), ...await ctx.db.find('requests', { status: ['approved', 'declined'] }, { order: 'decided_at', desc: true, limit: 20 })].map(async (r): Promise<Row> => {
    const v = await ctx.db.get('visits', r.visit_id), p = await ctx.db.get('patients', v?.patient_id);
    return { ...r, by: (await ctx.db.get('users', r.by_id))?.name, decider: (await ctx.db.get('users', r.decided_by))?.name ?? null, uhid: p?.uhid ?? null, bill: v && r.status === 'open' ? (({ total, due }) => ({ total, due }))((await billFor(ctx, v)).bill) : null, mine: await mayDecide(ctx, r) };
  })) })),
  'request.decide': action(['chairman', 'admin'], z.object({ id: zId, ok: z.boolean(), note: z.string().trim().max(300).optional() }), async (ctx, i) => {
    const r = await must(ctx, 'requests', i.id);
    if (r.status !== 'open') fail('This was already decided');
    if (!await mayDecide(ctx, r)) fail(r.by_id === ctx.user!.id ? 'Someone else has to decide on your own request' : 'This amount needs the chairman', 'forbidden', 403);
    await ctx.db.update('requests', r.id, { status: i.ok ? 'approved' : 'declined', decided_by: ctx.user!.id, decided_at: ctx.now, note: i.note || null });
    if (r.expense_id) await ctx.db.update('expenses', r.expense_id, { status: i.ok ? 'recorded' : 'declined' });
    if (r.kind === 'salaries') await decideSalaries(ctx, r.ref, i.ok);
    if (r.kind === 'discount' && i.ok) {
      const v = await must(ctx, 'visits', r.visit_id), { bill } = await billFor(ctx, v);
      if (v.ended_at || bill.due < r.amount) fail('The bill has changed since this was asked. Decline it and ask billing for a new request');
      // Not payable by the insurer, so the whole discount comes off what the family pays.
      await ctx.db.insert('charges', { id: newId(), visit_id: v.id, label: 'Discount', category: 'discount', qty: 1, amount: -r.amount, payable: false, by_id: ctx.user!.id, created_at: ctx.now });
      for (const s of await ctx.db.find('shares', { visit_id: v.id, status: 'open' })) await ctx.db.update('shares', s.id, { status: 'replaced' });
      await advance(ctx, v.id);
    }
    await audit(ctx, i.ok ? 'request_approved' : 'request_declined', null, `${r.kind} ${r.amount / 100}`);
    return {};
  }),

  /** Null means an administrator may decide on any amount. */
  'limit.set': action(['chairman'], z.object({ amount: zMoney.nullable() }), async (ctx, { amount }) => {
    const h = await hospitalOf(ctx);
    if (!h.id) fail('An administrator has to save the hospital details first');
    await audit(ctx, 'approval_limit_changed', null, amount == null ? 'none' : String(amount / 100));
    await ctx.db.update('settings', h.id, { approve_above: amount });
    return {};
  }),

  'motions.list': action(['chairman', 'board'], z.object({}), async ctx => {
    const people = await boardOf(ctx);
    return { seats: people.map(p => ({ id: p.id as string, name: p.name as string, role: p.role as string })), list: await Promise.all((await ctx.db.find('motions', {}, { order: 'created_at', desc: true, limit: 50 })).map(async (m): Promise<Row> => {
      const votes = await ctx.db.find('votes', { motion_id: m.id }), mine = votes.find(v => v.user_id === ctx.user!.id)?.choice ?? null, count = (c: string) => votes.filter(v => v.choice === c).length;
      // The count stays hidden until you have voted, so early votes do not sway later ones.
      return { ...m, by: (await ctx.db.get('users', m.by_id))?.name, mine, voted: votes.length, result: mine || m.status !== 'open' ? { yes: count('yes'), no: count('no'), abstain: count('abstain') } : null };
    })) };
  }),
  'motion.add': action(['chairman', 'board'], z.object({ title: zText(120), text: zText(3000) }), async (ctx, i) => {
    await audit(ctx, 'proposal_added', null, i.title);
    return ctx.db.insert('motions', { id: newId(), ...i, status: 'open', by_id: ctx.user!.id, created_at: ctx.now });
  }),
  'motion.vote': action(['chairman', 'board'], z.object({ id: zId, choice: z.enum(['yes', 'no', 'abstain']) }), async (ctx, { id, choice }) => {
    if ((await must(ctx, 'motions', id)).status !== 'open') fail('Voting has closed');
    if ((await ctx.db.find('votes', { motion_id: id, user_id: ctx.user!.id })).length) fail('You have already voted');
    await ctx.db.insert('votes', { id: newId(), motion_id: id, user_id: ctx.user!.id, choice, created_at: ctx.now });
    return {};
  }),
  'motion.close': action(['chairman'], z.object({ id: zId }), async (ctx, { id }) => {
    const m = await must(ctx, 'motions', id), votes = await ctx.db.find('votes', { motion_id: id }), n = (c: string) => votes.filter(v => v.choice === c).length;
    if (m.status !== 'open') fail('Voting has already closed');
    if (votes.length * 2 <= (await boardOf(ctx)).length) fail('More than half of the board has to vote first');
    // On a tie the chairman's own vote decides.
    const own = votes.find(v => v.user_id === ctx.user!.id)?.choice, passed = n('yes') > n('no') || (n('yes') === n('no') && own === 'yes');
    await audit(ctx, passed ? 'proposal_passed' : 'proposal_not_passed', null, m.title);
    return ctx.db.update('motions', id, { status: passed ? 'passed' : 'not_passed', closed_at: ctx.now });
  }),
};
