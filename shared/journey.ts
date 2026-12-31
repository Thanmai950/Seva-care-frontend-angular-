import { computeBill } from './bill';
import { fail, hospitalOf, must, newCode, newId, type Ctx } from './kernel';
import type { Row } from './schema';

/**
 * A visit is a line of steps. Every open step names who is holding it and since when, so the family,
 * the staff and the management all see the same answer to "who are we waiting for?".
 */
type Spec = [key: string, holder: string, limitMin: number | null];
const OPD: Spec[] = [['arrive', 'reception', null], ['consult', 'doctor', 45], ['tests', 'lab', 60], ['medicines', 'pharmacy', 15], ['pay', 'family', null]];
const IPD: Spec[] = [
  ['admit', 'reception', 30], ['preauth', 'insurance', 30], ['care', 'doctor', null], ['fit', 'doctor', null],
  ['handover', 'nurse', 45], ['medicines', 'pharmacy', 30], ['final_bill', 'billing', 45], ['insurer', 'insurance', 30], ['pay', 'family', null], ['leave', 'nurse', 30],
];
export const PREAUTH_LIMIT = 60, FINAL_LIMIT = 180;

export async function createSteps(ctx: Ctx, visit: Row, insured: boolean) {
  const specs = visit.kind === 'opd' ? OPD.filter(s => s[0] !== 'tests' && s[0] !== 'medicines') : IPD.filter(s => insured || (s[0] !== 'preauth' && s[0] !== 'insurer'));
  const pharmacy = (await hospitalOf(ctx)).parts.includes('pharmacy');
  const all = visit.kind === 'opd' ? OPD : IPD;
  for (const [key, holder, limit] of specs) if (key !== 'medicines' || pharmacy) await ctx.db.insert('steps', { id: newId(), visit_id: visit.id, key, holder, status: 'waiting', pos: all.findIndex(s => s[0] === key), limit_min: limit, started_at: null, done_at: null });
}
/** A hospital without its own X-ray and scan staff has the lab do both. */
export const scanRole = async (ctx: Pick<Ctx, 'db'>) => ((await ctx.db.find('users', { role: 'imaging', active: true }, { limit: 1 })).length ? 'imaging' as const : 'lab' as const);
export const stepsOf = (ctx: Ctx, visitId: string) => ctx.db.find('steps', { visit_id: visitId }, { order: 'pos' });
export async function stepOf(ctx: Ctx, visitId: string, key: string) { return (await ctx.db.find('steps', { visit_id: visitId, key }))[0] ?? null; }

export async function start(ctx: Ctx, visitId: string, key: string, over: Row = {}) {
  const s = await stepOf(ctx, visitId, key);
  if (s && s.status !== 'done') await ctx.db.update('steps', s.id, { status: 'active', started_at: ctx.now, ...over });
}
export async function finish(ctx: Ctx, visitId: string, key: string) {
  const s = await stepOf(ctx, visitId, key);
  if (s && s.status !== 'done') await ctx.db.update('steps', s.id, { status: 'done', started_at: s.started_at ?? ctx.now, done_at: ctx.now });
}
const isDone = (steps: Row[], key: string) => { const s = steps.find(x => x.key === key); return !s || s.status === 'done'; };

export async function billFor(ctx: Ctx, visit: Row) {
  const [charges, stays, claims, payments, policy] = [
    await ctx.db.find('charges', { visit_id: visit.id }, { order: 'created_at' }), await ctx.db.find('stays', { visit_id: visit.id }),
    await ctx.db.find('claims', { visit_id: visit.id }), await ctx.db.find('payments', { visit_id: visit.id }, { order: 'created_at' }),
    await ctx.db.get('policies', visit.policy_id),
  ];
  const claim = claims[0] ?? null;
  return { bill: computeBill({ charges, stays, policy, claim, payments, now: visit.locked_at ?? ctx.now }), claim, policy, payments, charges, stays };
}

/** Moves the line forward after anything that could have unblocked it. Safe to call at any time. */
export async function advance(ctx: Ctx, visitId: string) {
  let visit = await must(ctx, 'visits', visitId);
  if (visit.ended_at) return;
  const steps = () => stepsOf(ctx, visitId);

  if (visit.kind === 'opd') {
    let s = await steps();
    if (!isDone(s, 'consult')) return;
    // Someone does not have to wait in the hospital while a doctor reads the report. It reaches their phone.
    for (const [key, kinds] of [['tests', ['lab', 'scan']], ['medicines', ['medicine']]] as const) {
      const orders = await ctx.db.find('orders', { visit_id: visitId, kind: [...kinds] });
      if (orders.length && orders.every(o => ['check', 'done', 'cancelled'].includes(o.status))) await finish(ctx, visitId, key);
    }
    s = await steps();
    if (!isDone(s, 'tests') || !isDone(s, 'medicines')) return;
    if (!visit.locked_at) await ctx.db.update('visits', visitId, { locked_at: ctx.now });
  } else {
    let s = await steps();
    if (!isDone(s, 'fit')) return;
    if (isDone(s, 'medicines') && s.find(x => x.key === 'final_bill')!.status === 'waiting') await start(ctx, visitId, 'final_bill');
    s = await steps();
    if (!isDone(s, 'final_bill')) return;
    const ins = s.find(x => x.key === 'insurer');
    if (ins?.status === 'waiting') await start(ctx, visitId, 'insurer');
    if (ins && ins.status !== 'done') return;
  }

  visit = await must(ctx, 'visits', visitId);
  const pay = (await stepOf(ctx, visitId, 'pay'))!;
  if (pay.status !== 'done') {
    const { bill } = await billFor(ctx, visit);
    if (bill.due === 0) await finish(ctx, visitId, 'pay');
    else {
      const holder = bill.due > 0 ? 'family' : 'billing';
      if (pay.status !== 'active' || pay.holder !== holder) await start(ctx, visitId, 'pay', { holder });
      return;
    }
  }
  if (visit.kind === 'opd') { await ctx.db.update('visits', visitId, { status: 'ended', ended_at: ctx.now }); return; }
  if (isDone(await steps(), 'handover') && visit.status !== 'cleared') {
    await ctx.db.update('visits', visitId, { status: 'cleared', gate_code: newCode(4) });
    await start(ctx, visitId, 'leave');
  }
}

export async function addCharge(ctx: Ctx, visitId: string, code: string, qty = 1, at = ctx.now, price?: number | null) {
  const t = await must(ctx, 'tariff', code);
  return ctx.db.insert('charges', { id: newId(), visit_id: visitId, label: t.label, category: t.category, qty, amount: (price ?? t.price) * qty, payable: t.payable, by_id: ctx.user?.id ?? null, created_at: at });
}
