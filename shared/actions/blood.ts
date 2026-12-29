import { z } from 'zod';
import { action, audit, dayOf, fail, must, needs, newId, visitFor, zId } from '../kernel';
import { addCharge } from '../journey';
import { BLOOD_PARTS, compatible, GROUPS } from '../groups';
import type { Row } from '../schema';

const zGroup = z.enum(GROUPS), zPart = z.enum(BLOOD_PARTS);

export const blood = {
  'blood.stock': action(['lab', 'admin', 'doctor', 'nurse'], z.object({}), async ctx => {
    await needs(ctx, 'blood');
    const today = dayOf(ctx.now), bags = await ctx.db.find('blood_bags', { status: 'in' }, { order: 'expiry' }), lab = ctx.user!.role === 'lab';
    const open = lab ? await ctx.db.find('blood_requests', { status: 'open' }, { order: 'created_at' }) : [], recent = lab ? await ctx.db.find('blood_requests', { status: ['issued', 'cancelled'] }, { order: 'done_at', desc: true, limit: 15 }) : [];
    const full = async (r: Row): Promise<Row> => { const p = (await ctx.db.get('patients', r.patient_id))!, v = (await ctx.db.get('visits', r.visit_id))!, b = await ctx.db.get('beds', v.bed_id); return { ...r, patient: { name: p.name, uhid: p.uhid, blood: p.blood }, bed: b && `${b.ward}, ${b.number}`, by: (await ctx.db.get('users', r.by_id))?.name }; };
    return { today, bags: bags.map((b): Row => ({ ...b, old: b.expiry < today })), requests: await Promise.all(open.map(full)), recent: await Promise.all(recent.map(full)) };
  }),
  'blood.add': action(['lab'], z.object({ group: zGroup, part: zPart, bag: z.string().trim().toUpperCase().min(3).max(30), expiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the expiry date') }), async (ctx, i) => {
    await needs(ctx, 'blood');
    if (i.expiry < dayOf(ctx.now)) fail('This bag has already expired');
    if ((await ctx.db.find('blood_bags', { bag_no: i.bag })).length) fail('A bag with this number is already recorded');
    await audit(ctx, 'blood_added', null, `${i.group} ${i.part} ${i.bag}`);
    return ctx.db.insert('blood_bags', { id: newId(), grp: i.group, part: i.part, bag_no: i.bag, expiry: i.expiry, status: 'in', created_at: ctx.now });
  }),
  'blood.discard': action(['lab'], z.object({ id: zId, reason: z.string().trim().min(3, 'Write a short reason').max(200) }), async (ctx, { id, reason }) => {
    const b = await must(ctx, 'blood_bags', id);
    if (b.status !== 'in') fail('This bag is not in stock');
    await audit(ctx, 'blood_discarded', null, `${b.bag_no}: ${reason}`);
    return ctx.db.update('blood_bags', id, { status: 'discarded' });
  }),
  'blood.ask': action(['doctor'], z.object({ visitId: zId, part: zPart, units: z.number().int().min(1).max(20), urgent: z.boolean(), reason: z.string().trim().min(3, 'Write why it is needed').max(200) }), async (ctx, i) => {
    await needs(ctx, 'blood');
    const { visit, patient } = await visitFor(ctx, i.visitId, 'medical');
    if (visit.ended_at || visit.locked_at || !visit.arrived_at) fail('Blood can only be asked for during a visit');
    await audit(ctx, 'blood_asked', patient.id, `${i.units} ${i.part}`);
    if (i.urgent) await ctx.db.insert('tasks', { id: newId(), patient_id: patient.id, visit_id: visit.id, kind: 'blood_urgent', place: (await ctx.db.get('beds', visit.bed_id))?.number ?? `Token ${visit.token_no}`, note: `${i.units} ${i.units > 1 ? 'bags' : 'bag'}. ${i.reason}`, urgent: true, role: 'lab', status: 'open', limit_min: 10, by_id: ctx.user!.id, created_at: ctx.now });
    return ctx.db.insert('blood_requests', { id: newId(), visit_id: visit.id, patient_id: patient.id, part: i.part, units: i.units, urgent: i.urgent, reason: i.reason, status: 'open', by_id: ctx.user!.id, created_at: ctx.now });
  }),
  'blood.cancel': action(['doctor', 'lab'], z.object({ id: zId }), async (ctx, { id }) => {
    const r = await must(ctx, 'blood_requests', id);
    if (r.status !== 'open') fail('This request is already closed');
    await audit(ctx, 'blood_cancelled', r.patient_id);
    return ctx.db.update('blood_requests', id, { status: 'cancelled', done_at: ctx.now });
  }),
  /** Every bag is checked against the group tested now, not only the one written on the file. */
  'blood.issue': action(['lab'], z.object({ id: zId, group: zGroup, bags: z.array(zId).min(1, 'Choose the bags').max(20), crossmatch: z.literal(true, 'Do the crossmatch first') }), async (ctx, i) => {
    const r = await must(ctx, 'blood_requests', i.id), p = await must(ctx, 'patients', r.patient_id), v = await must(ctx, 'visits', r.visit_id), today = dayOf(ctx.now), ids = [...new Set(i.bags)];
    if (r.status !== 'open') fail('This request is already closed');
    if (v.ended_at) fail('This visit has ended');
    if (p.blood && p.blood !== i.group) fail(`The file says ${p.blood} but the sample tested ${i.group}. Take a new sample, and ask the doctor to correct the file if it is wrong`);
    if (ids.length > r.units) fail(`Only ${r.units} ${r.units > 1 ? 'bags were' : 'bag was'} asked for`);
    for (const id of ids) {
      const b = await must(ctx, 'blood_bags', id);
      if (b.status !== 'in') fail(`Bag ${b.bag_no} is not in stock any more`);
      if (b.expiry < today) fail(`Bag ${b.bag_no} has expired`);
      if (b.part !== r.part || !compatible(i.group, b.grp, b.part)) fail(`Bag ${b.bag_no} does not suit this patient`);
      await ctx.db.update('blood_bags', id, { status: 'issued', request_id: r.id });
    }
    if (!p.blood) await ctx.db.update('patients', p.id, { blood: i.group });
    // Blood is never held back for a missing price. The desk can add it later.
    const price = await ctx.db.get('tariff', 'blood_' + r.part), billed = !!price?.price && !v.locked_at;
    if (billed) await addCharge(ctx, v.id, price!.id, ids.length);
    await ctx.db.update('blood_requests', r.id, { status: 'issued', done_at: ctx.now, issued: ids.length });
    await audit(ctx, 'blood_issued', p.id, `${ids.length} ${r.part}`);
    return { billed };
  }),
};
