import { z } from 'zod';
import { action, audit, dayOf, fail, HOUR, hospitalOf, must, newId, patientFor, sha, zId, zText, type Ctx } from '../kernel';
import type { Row } from '../schema';
import { SAMPLE_CODE } from '../others';

export const LIFE_KINDS = ['birth', 'vaccine', 'visit', 'stay', 'operation', 'test', 'medicine', 'paper'] as const;
export interface LifeItem { id: string; day: string; kind: typeof LIFE_KINDS[number]; title: string; detail: string | null; place: string; here: boolean; doctor: string | null; visitId: string | null; photoId: string | null; flagged: boolean; mine: boolean; sentBy: string | null; scan?: boolean }

/** One person's health from birth to today: what this hospital did, and what they added from anywhere else. */
export async function lifeOf(ctx: Ctx, p: Row): Promise<LifeItem[]> {
  const here = (await hospitalOf(ctx)).name as string, out: LifeItem[] = [], names = new Map<string, string>();
  const doctor = async (id: string) => { if (!names.has(id)) names.set(id, (await ctx.db.get('users', id))?.name ?? ''); return names.get(id) || null; };
  const none = { photoId: null, flagged: false, mine: false, sentBy: null };
  for (const r of await ctx.db.find('records', { patient_id: p.id, active: true })) out.push({ id: r.id, day: r.day, kind: r.kind, title: r.title, detail: r.detail, place: r.place, here: false, doctor: r.doctor, visitId: null, photoId: r.document_id, flagged: r.flagged, sentBy: r.sent_by, mine: !!ctx.user && r.by_id === ctx.user.id });
  const visits = (await ctx.db.find('visits', { patient_id: p.id })).filter(v => v.status !== 'cancelled' && v.arrived_at), ids = visits.map(v => v.id);
  for (const v of visits) out.push({ ...none, id: v.id, day: dayOf(v.arrived_at), kind: v.kind === 'ipd' ? 'stay' : 'visit', title: v.reason ?? (v.kind === 'ipd' ? 'Hospital stay' : 'Doctor visit'), detail: v.summary?.diagnosis ?? null, place: here, here: true, doctor: await doctor(v.doctor_id), visitId: v.id });
  if (ids.length) {
    for (const o of await ctx.db.find('orders', { visit_id: ids, status: 'done' })) if (o.kind !== 'medicine' && o.result) out.push({ ...none, id: o.id, day: dayOf(o.done_at), kind: 'test', title: o.name, detail: o.plain || o.result, place: here, here: true, doctor: await doctor(o.ordered_by), visitId: o.visit_id, flagged: o.flagged, scan: o.kind === 'scan' });
    for (const o of await ctx.db.find('operations', { visit_id: ids, status: 'done' })) out.push({ ...none, id: o.id, day: dayOf(o.began_at ?? o.start_at), kind: 'operation', title: o.name, detail: null, place: here, here: true, doctor: await doctor(o.doctor_id), visitId: o.visit_id });
  }
  const rank = (k: string) => (k === 'birth' ? 0 : k === 'visit' || k === 'stay' ? 2 : 1);
  return out.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : rank(b.kind) - rank(a.kind)));
}
const placesIn = (items: LifeItem[]) => new Set(items.map(i => i.place.trim().toLowerCase())).size;
const sheet = (p: Row, items: LifeItem[]) => ({ patient: { name: p.name as string, dob: p.dob as string | null, sex: p.sex as string | null, blood: p.blood as string | null, allergies: p.allergies as string[] }, items, places: placesIn(items) });
const tidy = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** What another hospital may send. Their server is not ours, so everything is checked. */
const zSheet = z.object({
  patient: z.object({ name: z.string().max(120), dob: z.string().nullable(), allergies: z.array(z.string().trim().min(1).max(60)).max(30) }).nullable(),
  items: z.array(z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), kind: z.enum(LIFE_KINDS), title: zText(300).transform(s => s.slice(0, 120)), detail: z.string().max(4000).nullable().transform(s => s?.slice(0, 1000) ?? null), place: zText(120), doctor: z.string().max(80).nullable(), flagged: z.boolean() })).max(3000),
});

export const life = {
  'life.list': action('user', z.object({ patientId: zId }), async (ctx, { patientId }) => {
    const { patient: p, access } = await patientFor(ctx, patientId, 'medical');
    if (!access.family) await audit(ctx, 'life_opened', patientId);
    return { ...sheet(p, await lifeOf(ctx, p)), canAdd: access.family || ctx.user!.role === 'doctor', canShare: access.manage, canBring: (access.family || ctx.user!.role === 'doctor') && !!ctx.services.others?.list.length };
  }),
  'life.add': action('user', z.object({
    patientId: zId, day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter the date as YYYY-MM-DD').refine(d => !Number.isNaN(Date.parse(d)), 'This date does not exist'), kind: z.enum(LIFE_KINDS), title: zText(120), detail: z.string().trim().max(1000).optional(), place: zText(120), doctor: z.string().trim().max(80).optional(),
    photo: z.object({ mime: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().max(4_000_000, 'This photo is too large').regex(/^[A-Za-z0-9+/=]+$/) }).optional(),
  }), async (ctx, i) => {
    const { patient: p, access } = await patientFor(ctx, i.patientId, 'medical');
    if (!access.family && ctx.user!.role !== 'doctor') fail('You do not have permission to do this', 'forbidden', 403);
    if (i.day > dayOf(ctx.now)) fail('The date cannot be in the future');
    if (p.dob && i.day < p.dob) fail('The date is before the date of birth');
    if ((await ctx.db.find('records', { patient_id: p.id, active: true })).length >= 500) fail('There are already 500 records. Remove one first');
    let photo: string | null = null;
    if (i.photo) {
      if ((await ctx.db.find('documents', { patient_id: p.id }, { limit: 40 })).length >= 40) fail('There are already 40 photos for this patient');
      photo = (await ctx.db.insert('documents', { id: newId(), patient_id: p.id, kind: 'old_report', ...i.photo, by_id: ctx.user!.id, created_at: ctx.now })).id;
    }
    const r = await ctx.db.insert('records', { id: newId(), patient_id: p.id, day: i.day, kind: i.kind, title: i.title, detail: i.detail || null, place: i.place, doctor: i.doctor || null, document_id: photo, by_id: ctx.user!.id, created_at: ctx.now });
    await audit(ctx, 'life_added', p.id, i.kind);
    return { id: r.id };
  }),
  'life.remove': action('user', z.object({ id: zId }), async (ctx, { id }) => {
    const r = await must(ctx, 'records', id), { access } = await patientFor(ctx, r.patient_id, 'medical');
    if (r.by_id !== ctx.user!.id && !access.manage) fail('Only the patient or the person who added this can remove it', 'forbidden', 403);
    await ctx.db.update('records', id, { active: false });
    await audit(ctx, 'life_removed', r.patient_id, r.kind);
    return {};
  }),

  'life.others': action('user', z.object({}), async ctx => ({ hospitals: ctx.services.others?.list.map(({ id, name }) => ({ id, name })) ?? [], sampleCode: ctx.services.demo ? SAMPLE_CODE : null })),
  /** Copies what another hospital holds, with the code the patient got there. Doing it again adds only what is new. */
  'life.bring': action('user', z.object({ patientId: zId, hospitalId: zId, code: z.string().max(20) }), async (ctx, i) => {
    const { patient: p, access } = await patientFor(ctx, i.patientId, 'medical'), others = ctx.services.others, from = others?.list.find(h => h.id === i.hospitalId);
    if (!access.family && ctx.user!.role !== 'doctor') fail('You do not have permission to do this', 'forbidden', 403);
    if (!others || !from) return fail('This hospital is not connected', 'not_found', 404);
    if (tidy(i.code).length !== 10) fail('The code has 10 letters and numbers');
    const own = (await hospitalOf(ctx)).name as string, answer = zSheet.safeParse(await others.open(from.id, tidy(i.code), `${ctx.user!.name}, ${own}`.slice(0, 80)));
    if (!answer.success) return fail(`${from.name} sent a record that could not be read`, 'other', 502);
    const { patient: q, items } = answer.data, same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
    // Two people's records must never be mixed: the date of birth has to match, or the full name when a date is missing.
    if (q && !(q.dob && p.dob ? q.dob === p.dob : same(q.name, p.name))) fail(`This code is for a different person. The name and date of birth at ${from.name} do not match`, 'other_person', 409);
    const key = (r: { day: string; kind: string; title: string; place: string }) => [r.day, r.kind, r.title, r.place].join('|').toLowerCase();
    const have = await ctx.db.find('records', { patient_id: p.id }), seen = new Set(have.map(r => key(r as any)));
    const fresh = items.filter(r => !same(r.place, own) && r.day <= dayOf(ctx.now) && (!p.dob || r.day >= p.dob) && !seen.has(key(r)) && !!seen.add(key(r)));
    if (have.filter(r => r.active).length + fresh.length > 500) fail('There are already 500 records. Remove some first');
    for (const r of fresh) await ctx.db.insert('records', { id: newId(), patient_id: p.id, day: r.day, kind: r.kind, title: r.title, detail: r.detail, place: r.place, doctor: r.doctor, flagged: r.flagged, sent_by: from.name, by_id: ctx.user!.id, created_at: ctx.now });
    // An allergy known anywhere must stop the wrong medicine here too.
    const known = p.allergies as string[], allergies = (q?.allergies ?? []).filter((a, n, all) => !known.some(k => same(k, a)) && all.findIndex(b => same(a, b)) === n);
    if (allergies.length) await ctx.db.update('patients', p.id, { allergies: [...known, ...allergies].slice(0, 30) });
    await audit(ctx, 'life_brought', p.id, `${from.name}, ${fresh.length}`);
    return { added: fresh.length, allergies, from: from.name };
  }),

  /** Consent, held by the patient: a code that opens the record at any other hospital, for a time they choose. */
  'life.share': action('user', z.object({ patientId: zId, hours: z.union([z.literal(1), z.literal(24), z.literal(168)]), for: zText(80) }), async (ctx, i) => {
    await patientFor(ctx, i.patientId, 'manage');
    if ((await ctx.db.find('consents', { patient_id: i.patientId, stopped_at: null }, { since: ['until', ctx.now] })).length >= 5) fail('Five hospitals can already see this record. Stop one first');
    const code = newId(10).toUpperCase();
    const c = await ctx.db.insert('consents', { id: newId(), patient_id: i.patientId, code_hash: await sha256(code), given_to: i.for, until: ctx.now + i.hours * HOUR, created_at: ctx.now });
    await audit(ctx, 'life_shared', i.patientId, `${i.for}, ${i.hours} h`);
    return { id: c.id, code: `${code.slice(0, 5)}-${code.slice(5)}`, until: c.until as number };
  }),
  'life.shares': action('user', z.object({ patientId: zId }), async (ctx, { patientId }) => {
    await patientFor(ctx, patientId, 'manage');
    return (await ctx.db.find('consents', { patient_id: patientId }, { order: 'created_at', desc: true, limit: 20 })).map(c => ({ id: c.id as string, to: c.given_to as string, until: c.until as number, on: !c.stopped_at && c.until > ctx.now, opens: c.opens as { by: string; at: number }[] }));
  }),
  'life.stop': action('user', z.object({ id: zId }), async (ctx, { id }) => {
    const c = await must(ctx, 'consents', id);
    await patientFor(ctx, c.patient_id, 'manage');
    await ctx.db.update('consents', id, { stopped_at: c.stopped_at ?? ctx.now });
    await audit(ctx, 'life_share_stopped', c.patient_id, c.given_to);
    return {};
  }),
  /** For a doctor anywhere, without an account here. The patient sees who opened it and when. */
  'life.open': action('public', z.object({ code: z.string().max(20), by: zText(80) }), async (ctx, { code, by }) => {
    const [c] = await ctx.db.find('consents', { code_hash: await sha256(tidy(code)) });
    if (!c || c.stopped_at || c.until <= ctx.now) fail('This code does not work. It may have ended or been stopped. Ask the patient for a new one', 'not_found', 404);
    const p = await must(ctx, 'patients', c.patient_id), items = await lifeOf({ ...ctx, user: null }, p);
    await ctx.db.update('consents', c.id, { opens: [...c.opens, { by, at: ctx.now }].slice(-50) });
    await audit(ctx, 'life_opened_outside', p.id, by);
    return { ...sheet(p, items.map(i => ({ ...i, visitId: null, photoId: null }))), until: c.until as number, hospital: (await hospitalOf(ctx)).name as string };
  }),
};
const sha256 = (s: string) => sha('life' + s);
