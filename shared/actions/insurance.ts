import { z } from 'zod';
import { action, audit, fail, isStaff, must, newId, patientFor, zId, zMoney, zText, type Ctx } from '../kernel';
import type { Row } from '../schema';

export const PAPER_KINDS = ['insurance_card', 'id_proof', 'doctor_letter', 'old_report', 'employee_card', 'other'] as const;
export const zPolicy = z.object({
  id: zId.optional(), insurerId: zId.nullable().optional(), insurer: zText(80), tpa: z.string().trim().max(80).optional(), number: zText(40), sumLeft: zMoney, roomCap: zMoney.nullable(),
  proportionate: z.boolean(), copay: z.number().int().min(0).max(100), validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter the end date as YYYY-MM-DD').nullable().optional(),
});

/** Keeps a policy on the patient's file, so it is typed once and picked with a tap at every later visit. */
export async function savePolicy(ctx: Ctx, patientId: string, i: z.infer<typeof zPolicy>): Promise<Row> {
  const company = i.insurerId ? await must(ctx, 'insurers', i.insurerId) : null;
  const row = { insurer: company?.name ?? i.insurer, tpa: company?.tpa ?? (i.tpa || null), insurer_id: company?.id ?? null, policy_no: i.number, sum_left: i.sumLeft, room_cap: i.roomCap, proportionate: i.proportionate, copay_pct: i.copay, valid_to: i.validTo || null };
  const mine = await ctx.db.find('policies', { patient_id: patientId, on_file: true });
  const old = i.id ? mine.find(p => p.id === i.id) ?? fail('This policy was not found', 'not_found', 404) : mine.find(p => p.policy_no === i.number);
  await audit(ctx, 'policy_saved', patientId, row.insurer);
  if (old) return ctx.db.update('policies', old.id, row);
  if (mine.length >= 6) fail('There are already 6 policies on file. Remove an old one first');
  return ctx.db.insert('policies', { id: newId(), patient_id: patientId, ...row, on_file: true, created_at: ctx.now });
}

/** When the family adds what the insurance desk asked for, the request ticks itself off and the desk is told. */
export async function answerAsk(ctx: Ctx, patientId: string, kind: string | null) {
  for (const v of await ctx.db.find('visits', { patient_id: patientId, kind: 'ipd', ended_at: null })) for (const cl of await ctx.db.find('claims', { visit_id: v.id })) {
    if (!cl.ask) continue;
    if (kind) {
      if (!cl.ask_kinds.length) continue;
      const left = (cl.ask_kinds as string[]).filter(k => k !== kind);
      if (left.length) { await ctx.db.update('claims', cl.id, { ask_kinds: left }); continue; }
    }
    await ctx.db.update('claims', cl.id, { ask: null, ask_kinds: [], log: [...cl.log, { at: ctx.now, event: 'family_replied', amount: null, note: null }] });
    await ctx.db.insert('tasks', { id: newId(), patient_id: patientId, visit_id: v.id, kind: 'papers_added', place: 'Insurance desk', role: 'insurance', status: 'open', limit_min: 15, by_id: ctx.user!.id, created_at: ctx.now });
  }
}

/** Policies are part of the money side: the patient, attenders who may see bills, and the desks that handle bills. */
const policyAccess = async (ctx: Ctx, patientId: string, change: boolean) => {
  const { access } = await patientFor(ctx, patientId, 'bill');
  if (change && !access.pay && !['reception', 'insurance'].includes(ctx.user!.role)) fail('You do not have permission to do this', 'forbidden', 403);
};

export const insurance = {
  'insurers.list': action('user', z.object({}), async ctx => (await ctx.db.find('insurers', { active: true }, { order: 'name' })).map(x => ({ id: x.id as string, name: x.name as string, tpa: x.tpa as string | null, papers: x.papers as string[], connected: (x.connected ?? null) as string | null, ...(isStaff(ctx) ? { portal: x.portal as string | null, phone: x.phone as string | null } : { portal: null, phone: null }) }))),
  'insurers.save': action(['admin', 'insurance'], z.object({ id: zId.optional(), name: zText(80), tpa: z.string().trim().max(80).optional(), portal: z.string().trim().max(200).refine(v => !v || /^https:\/\/\S+$/.test(v), 'The portal address must start with https://').optional(), phone: z.string().trim().max(20).optional(), papers: z.array(z.enum(PAPER_KINDS)).max(8), active: z.boolean().optional() }), async (ctx, i) => {
    const row = { name: i.name, tpa: i.tpa || null, portal: i.portal || null, phone: i.phone || null, papers: i.papers, active: i.active ?? true };
    const [same] = await ctx.db.find('insurers', { name: i.name });
    if (same && same.id !== i.id && same.active) fail('This insurer is already in the list');
    await audit(ctx, 'insurer_saved', null, i.name);
    const id = i.id ?? same?.id;
    return id ? ctx.db.update('insurers', id, row) : ctx.db.insert('insurers', { id: newId(), ...row });
  }),
  'policy.list': action('user', z.object({ patientId: zId }), async (ctx, { patientId }) => {
    await policyAccess(ctx, patientId, false);
    return ctx.db.find('policies', { patient_id: patientId, on_file: true }, { order: 'created_at', desc: true });
  }),
  'policy.save': action('user', zPolicy.extend({ patientId: zId }), async (ctx, { patientId, ...i }) => { await policyAccess(ctx, patientId, true); return savePolicy(ctx, patientId, i); }),
  'policy.remove': action('user', z.object({ patientId: zId, id: zId }), async (ctx, { patientId, id }) => {
    await policyAccess(ctx, patientId, true);
    const p = await must(ctx, 'policies', id);
    if (p.patient_id !== patientId || !p.on_file) fail('This policy was not found', 'not_found', 404);
    await audit(ctx, 'policy_removed', patientId, p.insurer);
    await ctx.db.update('policies', id, { on_file: false });
    return {};
  }),
  /** For requests that a photo does not answer, such as "please come to the desk". */
  'claim.answered': action('user', z.object({ patientId: zId }), async (ctx, { patientId }) => {
    const { access } = await patientFor(ctx, patientId, 'family');
    if (!access.pay) fail('You do not have permission to do this', 'forbidden', 403);
    await answerAsk(ctx, patientId, null);
    return {};
  }),
};
