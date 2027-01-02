import { z } from 'zod';
import { monthName, roleName } from '../format';
import { action, audit, fail, hospitalOf, must, visitFor, zId, type Ctx } from '../kernel';
import { build, payslip } from '../pages';
import { monthDays } from './pay';
import { billFor } from '../journey';
import { latestVitals } from '../vitals';
import type { Row } from '../schema';

const zPaper = z.object({ visitId: zId, kind: z.enum(['bill', 'doctor', 'reports']) });
async function paper(ctx: Ctx, { visitId, kind }: z.infer<typeof zPaper>) {
  const { visit: v, patient: p, access } = await visitFor(ctx, visitId, kind === 'bill' ? 'bill' : 'medical'), h = await hospitalOf(ctx), d = await ctx.db.get('users', v.doctor_id), bed = await ctx.db.get('beds', v.bed_id);
  if (v.status === 'cancelled') fail('This visit was cancelled');
  const base = {
    kind, now: ctx.now, hospital: { name: h.name as string, address: h.address as string | null, phone: h.phone as string | null },
    patient: { name: p.name, uhid: p.uhid, dob: p.dob, sex: p.sex, blood: p.blood, allergies: p.allergies } as Row, stay: v.kind === 'ipd', leaving: v.status !== 'admitted',
    from: (v.arrived_at ?? v.created_at) as number, to: (v.ended_at ?? null) as number | null, bed: bed ? `${bed.ward}, ${bed.number}` : null, doctor: { name: d?.name, title: d?.title, dept: d?.dept } as Row, reason: v.reason as string | null,
  };
  await audit(ctx, 'paper_opened', p.id, kind);
  if (kind === 'bill') {
    const { bill, payments, policy } = await billFor(ctx, v), hide = access.family && !access.medical;
    return { ...base, reason: hide ? null : base.reason, patient: hide ? { name: p.name, uhid: p.uhid, allergies: [] } : base.patient, final: !!v.locked_at, bill: { ...bill, lines: bill.lines.map((l: Row) => (hide ? { ...l, label: hidden[l.category] ?? l.label } : l)) }, payments: payments.filter(x => x.status === 'paid').map(x => ({ at: x.paid_at, payer: x.payer, method: x.method, receipt: x.receipt, amount: x.amount })), policy: policy && { insurer: policy.insurer, number: policy.policy_no } };
  }
  const orders = (await ctx.db.find('orders', { visit_id: v.id }, { order: 'created_at' })).filter(o => o.status !== 'cancelled');
  const tests = orders.filter(o => o.kind !== 'medicine' && o.result && o.status === 'done').map((o): Row => ({ name: o.name, result: o.result, plain: o.plain, flagged: o.flagged, at: o.done_at }));
  if (kind === 'reports') return { ...base, tests };
  return {
    ...base, tests, summary: (v.summary ?? null) as Row | null, medicines: orders.filter(o => o.kind === 'medicine').map((o): Row => ({ name: o.name, ...o.details })), toDo: orders.filter(o => o.kind !== 'medicine' && o.details.outside).map(o => o.name as string),
    operations: (await ctx.db.find('operations', { visit_id: v.id, status: 'done' }, { order: 'began_at' })).map((o): Row => ({ name: o.name, at: o.began_at })), advice: (await ctx.db.find('notes', { visit_id: v.id, shared: true }, { order: 'created_at', desc: true, limit: 1 }))[0]?.text as string | undefined,
    vitals: latestVitals(await ctx.db.find('vitals', { visit_id: v.id }, { order: 'created_at', desc: true, limit: 12 })),
  };
}

/** Papers people carry away: the bill, a doctor's paper for medicines and advice, and test reports. One source, so print and screen agree. */
export const papers = {
  'paper.get': action('user', zPaper, paper),
  'paper.page': action('user', zPaper, async (ctx, i) => { const [title, html] = build(await paper(ctx, i)); return { title, html }; }),
  'payslip.page': action('user', z.object({ id: zId }), async (ctx, { id }) => {
    const s = await must(ctx, 'payslips', id), h = await hospitalOf(ctx);
    if (s.user_id !== ctx.user!.id || s.status !== 'paid') fail('This payslip is not yours to see', 'forbidden', 403);
    return { title: `Payslip, ${monthName(s.month)}`, html: payslip({ hospital: h.name, address: h.address, phone: h.phone }, ctx.user!.name, roleName[ctx.user!.role!] ?? '', { ...s, days: monthDays(s.month) }, monthName(s.month)) };
  }),
};
const hidden: Record<string, string> = { lab: 'Lab test', scan: 'Scan', medicine: 'Medicine', procedure: 'Procedure', blood: 'Blood' };
