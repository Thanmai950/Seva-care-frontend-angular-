import { z } from 'zod';
import { action, atTime, audit, dayOf, fail, must, newId, ROLES, zId, zMoney, type Ctx } from '../kernel';
import type { Row } from '../schema';

const zMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Choose a month');
export const monthDays = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).getUTCDate();
export const netPay = (s: { basic: number; unpaid_days: number; extra: number; cut: number }, days: number) => s.basic - Math.round(s.basic * s.unpaid_days / days) + s.extra - s.cut;
const slipsOf = (ctx: Ctx, month: string) => ctx.db.find('payslips', { month });
const money0 = z.number().int().min(0).max(10_000_000_000);

export const pay = {
  /** Everyone with a monthly salary, with the leave and duty recorded for the month beside it. */
  'pay.month': action(['admin', 'chairman'], z.object({ month: zMonth }), async (ctx, { month }) => {
    const days = monthDays(month), first = month + '-01', last = `${month}-${days}`, slips = await slipsOf(ctx, month), staff = await ctx.db.find('users', { role: ROLES }, { order: 'name' });
    const leaves = await ctx.db.find('leaves', { status: 'approved' }, { since: ['to_day', first] }), duty = await ctx.db.find('duty', {}, { since: ['in_at', atTime(first, '00:00')] });
    const list = staff.filter(u => slips.some(s => s.user_id === u.id) || (u.active && u.pay != null)).map((u): Row => {
      const s = slips.find(x => x.user_id === u.id) ?? { basic: u.pay, unpaid_days: 0, extra: 0, cut: 0, note: null, status: 'draft' };
      const away = leaves.filter(l => l.user_id === u.id && l.from_day <= last).reduce((n, l) => n + Math.round((Date.parse(l.to_day < last ? l.to_day : last) - Date.parse(l.from_day > first ? l.from_day : first)) / 86_400_000) + 1, 0);
      return { userId: u.id, name: u.name, role: u.role, basic: s.basic, unpaid_days: s.unpaid_days, extra: s.extra, cut: s.cut, note: s.note, net: netPay(s as any, days), leave: away, duty: new Set(duty.filter(d => d.user_id === u.id && dayOf(d.in_at) <= last).map(d => dayOf(d.in_at))).size };
    });
    return { month, days, status: (slips[0]?.status ?? 'draft') as 'draft' | 'waiting' | 'approved' | 'paid', list, total: list.reduce((n, x) => n + x.net, 0), without: staff.filter(u => u.active && u.pay == null && !['chairman', 'board'].includes(u.role)).map(u => u.name as string), needsChairman: staff.some(u => u.role === 'chairman' && u.active) };
  }),
  'pay.set': action(['admin', 'chairman'], z.object({ userId: zId, pay: zMoney.nullable() }), async (ctx, i) => {
    const u = await must(ctx, 'users', i.userId);
    if (!u.role) fail('This person is not on the staff');
    if (u.id === ctx.user!.id && ctx.user!.role !== 'chairman') fail('Someone else has to change your own salary', 'forbidden', 403);
    await audit(ctx, 'salary_changed', null, u.name);
    await ctx.db.update('users', u.id, { pay: i.pay });
    return {};
  }),
  'pay.edit': action(['admin'], z.object({ month: zMonth, userId: zId, unpaidDays: z.number().min(0).max(31).multipleOf(0.5), extra: money0, cut: money0, note: z.string().trim().max(200).optional() }), async (ctx, i) => {
    const u = await must(ctx, 'users', i.userId), slips = await slipsOf(ctx, i.month), old = slips.find(s => s.user_id === u.id);
    if (slips.some(s => s.status !== 'draft')) fail('This month is already sent for payment');
    if (u.pay == null) fail('Set the monthly salary first');
    if (u.id === ctx.user!.id && i.extra > 0) fail('Someone else has to add to your own salary', 'forbidden', 403);
    const row = { basic: u.pay, unpaid_days: i.unpaidDays, extra: i.extra, cut: i.cut, note: i.note || null };
    if (netPay(row, monthDays(i.month)) < 0) fail('The cuts are more than the salary');
    old ? await ctx.db.update('payslips', old.id, row) : await ctx.db.insert('payslips', { id: newId(), month: i.month, user_id: u.id, ...row, status: 'draft' });
    return {};
  }),
  /** Fixes the month's figures. If the hospital has a chairman, the chairman approves salaries, whatever the amount. */
  'pay.close': action(['admin'], z.object({ month: zMonth }), async (ctx, { month }) => {
    const slips = await slipsOf(ctx, month), staff = (await ctx.db.find('users', { role: ROLES, active: true })).filter(u => u.pay != null), days = monthDays(month);
    if (slips.some(s => s.status !== 'draft')) fail('This month is already sent for payment');
    if (month > dayOf(ctx.now).slice(0, 7)) fail('This month has not started yet');
    if (!staff.length) fail('Set salaries first');
    const chair = (await ctx.db.find('users', { role: 'chairman', active: true }, { limit: 1 })).length > 0, status = chair ? 'waiting' : 'approved';
    let total = 0;
    for (const u of staff) {
      const old = slips.find(s => s.user_id === u.id), row = { basic: u.pay, unpaid_days: old?.unpaid_days ?? 0, extra: old?.extra ?? 0, cut: old?.cut ?? 0 }, net = netPay(row, days);
      if (net < 0) fail(`The cuts for ${u.name} are more than the salary`);
      total += net;
      old ? await ctx.db.update('payslips', old.id, { ...row, net, status }) : await ctx.db.insert('payslips', { id: newId(), month, user_id: u.id, ...row, net, status });
    }
    if (chair) await ctx.db.insert('requests', { id: newId(), kind: 'salaries', amount: Math.max(1, total), reason: `Salaries for ${month}, ${staff.length} people`, ref: month, status: 'open', by_id: ctx.user!.id, created_at: ctx.now });
    await audit(ctx, 'salaries_closed', null, month);
    return { waiting: chair };
  }),
  'pay.paid': action(['admin'], z.object({ month: zMonth }), async (ctx, { month }) => {
    const slips = await slipsOf(ctx, month);
    if (!slips.length || slips.some(s => s.status !== 'approved')) fail('These salaries are not approved yet');
    for (const s of slips) await ctx.db.update('payslips', s.id, { status: 'paid', paid_at: ctx.now });
    await ctx.db.insert('expenses', { id: newId(), day: dayOf(ctx.now), category: 'salaries', payee: `Salaries for ${month}`, amount: slips.reduce((n, s) => n + s.net, 0), status: 'recorded', by_id: ctx.user!.id, created_at: ctx.now });
    await audit(ctx, 'salaries_paid', null, month);
    return {};
  }),
  'pay.mine': action(ROLES, z.object({}), async ctx => (await ctx.db.find('payslips', { user_id: ctx.user!.id, status: 'paid' }, { order: 'month', desc: true, limit: 12 })).map((s): Row => ({ ...s, days: monthDays(s.month) }))),
};
/** Called when the chairman decides. A decline opens the month again so the figures can be corrected. */
export async function decideSalaries(ctx: Ctx, month: string, ok: boolean) {
  for (const s of await slipsOf(ctx, month)) await ctx.db.update('payslips', s.id, { status: ok ? 'approved' : 'draft' });
}
