import { z } from 'zod';
import { action, audit, dayOf, DAY, fail, hospitalOf, must, newCode, zId, zMoney, zText, type Ctx, type Role } from '../kernel';
import { billFor } from '../journey';
import type { Row } from '../schema';
import { approve, askAbout, payRest, reject, settle, type OpenClaim } from './desk';

/**
 * The insurance company's side of a claim, for showing the whole path from the hospital to the money. It exists only in the
 * sample hospital and moves no real money. A real company is reached through NHCX, which needs the hospital's registration.
 */
const WHO: Role[] = ['insurer'];
async function company(ctx: Ctx): Promise<Row> {
  if (!ctx.services.demo) fail('Not available', 'not_found', 404);
  const c = await ctx.db.get('insurers', ctx.user!.insurer_id);
  return c?.connected ? c : fail('Your account does not have access to this', 'forbidden', 403);
}
const was = (c: Row, event: string) => (c.log as Row[]).findLast(e => e.event === event);
/** A claim of this company, once the hospital has sent it. Anything else is as good as not there. */
async function mine(ctx: Ctx, id: string): Promise<OpenClaim & { firm: Row }> {
  const firm = await company(ctx), claim = await ctx.db.get('claims', id), policy = await ctx.db.get('policies', claim?.policy_id);
  if (!claim || policy?.insurer_id !== firm.id || !was(claim, 'pre_sent')) fail('This claim was not found', 'not_found', 404);
  const visit = await must(ctx, 'visits', claim!.visit_id);
  return { firm, claim: claim!, visit, patient: await must(ctx, 'patients', visit.patient_id) };
}
/** The company sees the papers it asks every hospital for, and only while the claim is open. */
const shown = (firm: Row, claim: Row, kind: string) => (firm.papers as string[]).includes(kind) && !['settled', 'rejected'].includes(claim.stage);

export const insurer = {
  'insurer.claims': action(WHO, z.object({}), async ctx => {
    const firm = await company(ctx), ids = (await ctx.db.find('policies', { insurer_id: firm.id })).map(p => p.id as string), all = ids.length ? await ctx.db.find('claims', { policy_id: ids }, { order: 'created_at' }) : [];
    const claims = all.filter(c => was(c, 'pre_sent') && (!['settled', 'rejected'].includes(c.stage) || c.short_state === 'open' || c.log.at(-1).at > ctx.now - 30 * DAY));
    return { now: ctx.now, company: firm.name as string, hospital: (await hospitalOf(ctx)).name as string, claims: await Promise.all(claims.map(async (c): Promise<Row> => {
      const v = (await ctx.db.get('visits', c.visit_id))!, p = (await ctx.db.get('patients', v.patient_id))!, { bill, policy } = await billFor(ctx, v), docs = await ctx.db.find('documents', { patient_id: p.id }, { order: 'created_at', desc: true }), paid = was(c, 'settled');
      return {
        id: c.id, stage: c.stage, asked: c.asked, pre_ok: c.pre_ok, final_asked: c.final_asked, final_ok: c.final_ok, clock_at: c.clock_at, clock_min: c.clock_min, query: c.query,
        // What the desk asks the family is between them.
        log: c.log.filter((e: Row) => !['opened', 'asked_family', 'family_replied'].includes(e.event)), reply: c.query ? null : was(c, 'reply')?.note ?? null,
        patient: { name: p.name, dob: p.dob, sex: p.sex, uhid: p.uhid }, reason: v.reason, doctor: (await ctx.db.get('users', v.doctor_id))?.name, from: v.arrived_at ?? v.created_at, to: v.locked_at ?? null, room: (await ctx.db.get('beds', v.bed_id))?.category ?? null,
        policyNo: policy!.policy_no, sumLeft: policy!.sum_left, copay: policy!.copay_pct, roomCap: policy!.room_cap, total: bill.total, expected: bill.expected, lines: bill.lines.map(l => ({ id: l.id, label: l.label, category: l.category, qty: l.qty, amount: l.amount, insurer: l.insurer })),
        wanted: firm.papers, docs: docs.filter(d => shown(firm, c, d.kind)).map(d => ({ id: d.id, kind: d.kind })), paid: paid ? { at: paid.at, note: paid.note, amount: c.received } : null, short: c.short_state === 'open' ? c.short : null, reminded: c.stage === 'final_ok' || c.short_state === 'open' ? c.reminded_at : null,
      };
    })) };
  }),
  'insurer.paper': action(WHO, z.object({ claimId: zId, id: zId }), async (ctx, i) => {
    const { firm, claim, patient } = await mine(ctx, i.claimId), d = await ctx.db.get('documents', i.id);
    if (d?.patient_id !== patient.id || !shown(firm, claim, d!.kind)) fail('This paper was not found', 'not_found', 404);
    await audit(ctx, 'document_opened', patient.id, d!.kind);
    return { mime: d!.mime as string, data: d!.data as string };
  }),
  'insurer.ask': action(WHO, z.object({ id: zId, text: zText(500) }), async (ctx, { id, text }) => { const c = await mine(ctx, id); if (c.claim.query) fail('Wait for the hospital’s reply first'); await askAbout(ctx, c, text); return {}; }),
  'insurer.approve': action(WHO, z.object({ id: zId, amount: zMoney, note: z.string().trim().max(300).optional() }), async (ctx, { id, amount, note }) => {
    const c = await mine(ctx, id), asked = c.claim.stage === 'final_sent' ? c.claim.final_asked : c.claim.asked, reference = 'AP-' + newCode(6);
    if (c.claim.query) fail('Wait for the hospital’s reply first');
    if (amount < asked && !note) fail('Say why the amount is lower. The hospital and the family will see it');
    await approve(ctx, c, amount, reference, note ? `${reference}. ${note}` : reference);
    return { reference };
  }),
  'insurer.reject': action(WHO, z.object({ id: zId, reason: zText(300) }), async (ctx, { id, reason }) => reject(ctx, await mine(ctx, id), reason)),
  /** One bank transfer for one or many claims. Each claim at the hospital is marked as paid with the same reference, so nobody has to match them. */
  'insurer.pay': action(WHO, z.object({ ids: z.array(zId).min(1).max(100), /** Tax taken at source, in percent. */ tds: z.number().int().min(0).max(20), /** Pays less than approved. Only for one claim at a time, with the reason. */ less: z.object({ amount: zMoney, note: zText(300) }).optional() }), async (ctx, { ids, tds, less }) => {
    if (less && new Set(ids).size > 1) fail('Pay one claim at a time when you pay less');
    const reference = `SAMPLE-${dayOf(ctx.now).replace(/-/g, '')}-${newCode(6)}`; let total = 0;
    for (const id of new Set(ids)) { const c = await mine(ctx, id), pay = less?.amount ?? c.claim.final_ok, tax = Math.round(pay * tds / 10000) * 100; await settle(ctx, c, reference, { received: pay - tax, tds: tax, note: less?.note }); total += pay - tax; }
    return { reference, total };
  }),
  /** Pays what was missing from an earlier payment. */
  'insurer.rest': action(WHO, z.object({ id: zId }), async (ctx, { id }) => {
    const c = await mine(ctx, id), reference = `SAMPLE-${dayOf(ctx.now).replace(/-/g, '')}-${newCode(6)}`;
    await payRest(ctx, c, 'paid', reference);
    return { reference };
  }),
};
