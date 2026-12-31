import { z } from 'zod';
import { action, atTime, audit, dayOf, fail, hospitalOf, must, newId, ROLES, zId, zMoney, type Ctx } from '../kernel';
import { rupees } from '../format';
import { NO_RULES, PAY_RULES, workOut, type PayInput, type PayRules } from '../salary';
import type { Row } from '../schema';

const zMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Choose a month');
export const monthDays = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).getUTCDate();
const slipsOf = (ctx: Ctx, month: string) => ctx.db.find('payslips', { month });
const rulesOf = async (ctx: Ctx): Promise<PayRules> => ({ ...NO_RULES, ...((await hospitalOf(ctx)).pay_rules ?? {}) });
/** Money kept back from people and added by the hospital, owed to the PF office, ESI, the state and the tax department. */
const duesOf = (list: Row[]) => { const sum = (...k: string[]) => list.reduce((n, x) => n + k.reduce((m, key) => m + (x[key] ?? 0), 0), 0), pf = sum('pf', 'er_pf'), esi = sum('esi', 'er_esi'), pt = sum('pt'), tax = sum('tax'); return { pf, esi, pt, tax, total: pf + esi + pt + tax }; };
const inputOf = (s: Row): PayInput => ({ basic: s.basic, unpaid_days: s.unpaid_days ?? 0, extra: s.extra ?? 0, cut: s.cut ?? 0, tax_set: s.tax_set ?? null });
const zSlip = z.object({ month: zMonth, userId: zId, unpaidDays: z.number().min(0).max(31).multipleOf(0.5), extra: z.number().int().min(0).max(10_000_000_000), cut: z.number().int().min(0).max(10_000_000_000), /** Income tax from the accountant. Left out, the app's estimate is used. */ tax: z.number().int().min(0).max(10_000_000_000).nullable().optional() });
const money0 = z.number().int().min(0).max(10_000_000_000);

export const pay = {
  /** Everyone with a monthly salary, with the leave and duty recorded for the month beside it. */
  'pay.month': action(['admin', 'chairman'], z.object({ month: zMonth }), async (ctx, { month }) => {
    const rules = await rulesOf(ctx), days = monthDays(month), first = month + '-01', last = `${month}-${days}`, slips = await slipsOf(ctx, month), staff = await ctx.db.find('users', { role: ROLES }, { order: 'name' });
    const leaves = await ctx.db.find('leaves', { status: 'approved' }, { since: ['to_day', first] }), duty = await ctx.db.find('duty', {}, { since: ['in_at', atTime(first, '00:00')] });
    const list = staff.filter(u => slips.some(s => s.user_id === u.id) || (u.active && u.pay != null)).map((u): Row => {
      const s = slips.find(x => x.user_id === u.id) ?? { basic: u.pay, unpaid_days: 0, extra: 0, cut: 0, tax_set: null, note: null, status: 'draft' }, w = s.status === 'draft' ? workOut(rules, month, days, inputOf(s)) : { pf: s.pf, esi: s.esi, pt: s.pt, tax: s.tax, er_pf: s.er_pf, er_esi: s.er_esi, net: s.net };
      const away = leaves.filter(l => l.user_id === u.id && l.from_day <= last).reduce((n, l) => n + Math.round((Date.parse(l.to_day < last ? l.to_day : last) - Date.parse(l.from_day > first ? l.from_day : first)) / 86_400_000) + 1, 0);
      return { userId: u.id, name: u.name, role: u.role, basic: s.basic, unpaid_days: s.unpaid_days, extra: s.extra, cut: s.cut, note: s.note, tax_set: s.tax_set, pf: w.pf, esi: w.esi, pt: w.pt, tax: w.tax, er_pf: w.er_pf, er_esi: w.er_esi, net: w.net, leave: away, duty: new Set(duty.filter(d => d.user_id === u.id && dayOf(d.in_at) <= last).map(d => dayOf(d.in_at))).size };
    });
    return { month, days, status: (slips[0]?.status ?? 'draft') as 'draft' | 'waiting' | 'approved' | 'paid', list, total: list.reduce((n, x) => n + x.net, 0), rules, dues: duesOf(list), duesPaid: (slips.find(s => s.dues_at)?.dues_at ?? null) as number | null, without: staff.filter(u => u.active && u.pay == null && !['chairman', 'board'].includes(u.role)).map(u => u.name as string), needsChairman: staff.some(u => u.role === 'chairman' && u.active) };
  }),
  'pay.set': action(['admin', 'chairman'], z.object({ userId: zId, pay: zMoney.nullable() }), async (ctx, i) => {
    const u = await must(ctx, 'users', i.userId);
    if (!u.role) fail('This person is not on the staff');
    if (u.id === ctx.user!.id && ctx.user!.role !== 'chairman') fail('Someone else has to change your own salary', 'forbidden', 403);
    await audit(ctx, 'salary_changed', null, u.name);
    await ctx.db.update('users', u.id, { pay: i.pay });
    return {};
  }),
  /** The figures while an administrator is still typing, worked out by the same rules that will be saved. */
  'pay.try': action(['admin'], zSlip, async (ctx, i) => { const u = await must(ctx, 'users', i.userId); return workOut(await rulesOf(ctx), i.month, monthDays(i.month), { basic: u.pay ?? 0, unpaid_days: i.unpaidDays, extra: i.extra, cut: i.cut, tax_set: i.tax ?? null }); }),
  /** What comes off salaries by law. `usual` are India's figures of December 2026, to start from. */
  'pay.rules': action(['admin', 'chairman'], z.object({}), async ctx => ({ rules: await rulesOf(ctx), usual: PAY_RULES })),
  'pay.rules.save': action(['admin'], z.object({ pf: z.boolean(), esi: z.boolean(), pt: z.boolean(), tax: z.boolean(), wages: z.number().int().min(50, 'By law at least 50% counts as wages').max(100), pf_max: money0, esi_max: money0, pt_from: money0, pt_month: money0, pt_feb: money0 }), async (ctx, i) => {
    await must(ctx, 'settings', 'hospital');
    await audit(ctx, 'salary_rules_changed', null, (['pf', 'esi', 'pt', 'tax'] as const).filter(k => i[k]).join(', ') || 'none');
    await ctx.db.update('settings', 'hospital', { pay_rules: i });
    return {};
  }),
  'pay.edit': action(['admin'], zSlip.extend({ note: z.string().trim().max(200).optional() }), async (ctx, i) => {
    const u = await must(ctx, 'users', i.userId), slips = await slipsOf(ctx, i.month), old = slips.find(s => s.user_id === u.id);
    if (slips.some(s => s.status !== 'draft')) fail('This month is already sent for payment');
    if (u.pay == null) fail('Set the monthly salary first');
    if (u.id === ctx.user!.id && i.extra > 0) fail('Someone else has to add to your own salary', 'forbidden', 403);
    const row = { basic: u.pay, unpaid_days: i.unpaidDays, extra: i.extra, cut: i.cut, tax_set: i.tax ?? null, note: i.note || null };
    if (workOut(await rulesOf(ctx), i.month, monthDays(i.month), row).net < 0) fail('The cuts are more than the salary');
    old ? await ctx.db.update('payslips', old.id, row) : await ctx.db.insert('payslips', { id: newId(), month: i.month, user_id: u.id, ...row, status: 'draft' });
    return {};
  }),
  /** Fixes the month's figures. If the hospital has a chairman, the chairman approves salaries, whatever the amount. */
  'pay.close': action(['admin'], z.object({ month: zMonth }), async (ctx, { month }) => {
    const slips = await slipsOf(ctx, month), staff = (await ctx.db.find('users', { role: ROLES, active: true })).filter(u => u.pay != null), days = monthDays(month), rules = await rulesOf(ctx);
    if (slips.some(s => s.status !== 'draft')) fail('This month is already sent for payment');
    if (month > dayOf(ctx.now).slice(0, 7)) fail('This month has not started yet');
    if (!staff.length) fail('Set salaries first');
    const chair = (await ctx.db.find('users', { role: 'chairman', active: true }, { limit: 1 })).length > 0, status = chair ? 'waiting' : 'approved';
    let total = 0; const rows: Row[] = [];
    for (const u of staff) {
      const old = slips.find(s => s.user_id === u.id), row = { basic: u.pay, unpaid_days: old?.unpaid_days ?? 0, extra: old?.extra ?? 0, cut: old?.cut ?? 0, tax_set: old?.tax_set ?? null }, { net, pf, esi, pt, tax, er_pf, er_esi } = workOut(rules, month, days, row), full = { ...row, net, pf, esi, pt, tax, er_pf, er_esi, status };
      if (net < 0) fail(`The cuts for ${u.name} are more than the salary`);
      total += net; rows.push(full);
      old ? await ctx.db.update('payslips', old.id, full) : await ctx.db.insert('payslips', { id: newId(), month, user_id: u.id, ...full });
    }
    const dues = duesOf(rows).total;
    if (chair) await ctx.db.insert('requests', { id: newId(), kind: 'salaries', amount: Math.max(1, total), reason: `Salaries for ${month}, ${staff.length} people${dues ? `. PF, ESI and tax to pay as well: ${rupees(dues)}` : ''}`, ref: month, status: 'open', by_id: ctx.user!.id, created_at: ctx.now });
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
  /** The hospital has paid PF, ESI and tax for the month at their own offices. */
  'pay.dues': action(['admin'], z.object({ month: zMonth }), async (ctx, { month }) => {
    const slips = await slipsOf(ctx, month), { total } = duesOf(slips);
    if (!slips.length || slips.some(s => s.status !== 'paid')) fail('Pay the salaries first');
    if (!total) fail('Nothing is owed for this month');
    if (slips.some(s => s.dues_at)) fail('This is already marked as paid');
    for (const s of slips) await ctx.db.update('payslips', s.id, { dues_at: ctx.now });
    await ctx.db.insert('expenses', { id: newId(), day: dayOf(ctx.now), category: 'salaries', payee: `PF, ESI and tax for ${month}`, amount: total, status: 'recorded', by_id: ctx.user!.id, created_at: ctx.now });
    await audit(ctx, 'salary_dues_paid', null, month);
    return {};
  }),
  'pay.mine': action(ROLES, z.object({}), async ctx => (await ctx.db.find('payslips', { user_id: ctx.user!.id, status: 'paid' }, { order: 'month', desc: true, limit: 12 })).map((s): Row => ({ ...s, days: monthDays(s.month) }))),
};
/** Called when the chairman decides. A decline opens the month again so the figures can be corrected. */
export async function decideSalaries(ctx: Ctx, month: string, ok: boolean) {
  for (const s of await slipsOf(ctx, month)) await ctx.db.update('payslips', s.id, { status: ok ? 'approved' : 'draft' });
}
