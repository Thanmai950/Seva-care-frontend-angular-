import { z } from 'zod';
import { action, audit, fail, hospitalOf, must, newId, PARTS, ROLES, zId, zMoney, zPhone, zText } from '../kernel';
import { FARES } from './ambulance';
import type { Row } from '../schema';

export const ROOM_KINDS = ['general', 'twin', 'private', 'deluxe', 'icu', 'nicu', 'maternity', 'emergency', 'daycare'] as const;
export const PRICE_KINDS = ['doctor', 'nursing', 'procedure', 'lab', 'scan', 'medicine', 'supplies', 'blood'] as const;

/** Allergy families, so "penicillin" on a chart also stops amoxicillin. Checked again by the hospital's own pharmacist. */
const FAMILIES: [RegExp, string][] = [[/cillin|augmentin/i, 'penicillin'], [/^cef|\bcef/i, 'cephalosporin'], [/ibuprofen|diclofenac|aceclofenac|naproxen|aspirin|ketorolac|mefenamic|etoricoxib/i, 'nsaid'], [/sulfa|trimoxazole/i, 'sulfa']];
export const allergyWords = (label: string) => [...new Set([...label.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 3 && !['tablet', 'syrup', 'injection', 'capsule', 'drops', 'cream'].includes(w)), ...FAMILIES.filter(([r]) => r.test(label)).map(f => f[1])])];

export const setup = {
  'setup.get': action(['admin', 'chairman'], z.object({}), async ctx => {
    const h = await hospitalOf(ctx), beds = await ctx.db.find('beds', { status: ['free', 'occupied', 'cleaning'] }, { order: 'number' }), tariff = await ctx.db.find('tariff', { active: true }), staff = await ctx.db.find('users', { role: ROLES, active: true });
    const wards = new Map<string, Row>();
    for (const b of beds) { const w = wards.get(b.ward) ?? { ward: b.ward, category: b.category, rate: b.rate, beds: [] }; w.beds.push({ id: b.id, number: b.number, status: b.status }); wards.set(b.ward, w); }
    return {
      name: h.name as string, kind: h.kind as string, phone: h.phone as string | null, address: h.address as string | null, parts: h.parts as string[], departments: h.departments as string[], theatres: h.theatres as string[], approveAbove: h.approve_above as number | null, saved: !!h.id, ready: !!h.done_at,
      consultFee: (tariff.find(t => t.id === 'consult')?.price ?? null) as number | null, wards: [...wards.values()], insurers: (await ctx.db.find('insurers', { active: true })).length,
      counts: { beds: beds.length, services: tariff.filter(t => !['medicine', 'blood', 'ambulance'].includes(t.category) && t.id !== 'consult').length, medicines: tariff.filter(t => t.category === 'medicine').length, ambulances: (await ctx.db.find('vehicles', { active: true })).length, doctors: staff.filter(s => s.role === 'doctor').length, staff: staff.length },
      jobs: ROLES.filter(r => staff.some(s => s.role === r)) as string[],
    };
  }),
  'setup.save': action(['admin', 'chairman'], z.object({
    name: zText(80), kind: z.enum(['clinic', 'hospital', 'large']), phone: z.string().trim().max(20).optional(), address: z.string().trim().max(200).optional(), parts: z.array(z.enum(PARTS)),
    departments: z.array(zText(60)).max(60), theatres: z.array(zText(40)).max(20), consultFee: z.number().int().min(0).max(10_000_000), approveAbove: zMoney.nullable(),
  }), async (ctx, i) => {
    const h = await hospitalOf(ctx);
    if (i.approveAbove !== h.approve_above && ctx.user!.role !== 'chairman' && (await ctx.db.find('users', { role: 'chairman', active: true })).length) fail('Only the chairman can change the approval limit', 'forbidden', 403);
    if (!i.parts.includes('wards') && h.parts.includes('wards') && (await ctx.db.find('visits', { kind: 'ipd', ended_at: null }, { limit: 1 })).length) fail('Patients are still admitted, so wards cannot be switched off yet');
    const row = { name: i.name, kind: i.kind, phone: i.phone || null, address: i.address || null, parts: i.parts.filter(p => p !== 'theatre' || i.parts.includes('wards')), departments: [...new Set(i.departments)], theatres: [...new Set(i.theatres)], approve_above: i.approveAbove };
    h.id ? await ctx.db.update('settings', h.id, row) : await ctx.db.insert('settings', { id: 'hospital', ...row });
    const fee = await ctx.db.get('tariff', 'consult');
    fee ? await ctx.db.update('tariff', 'consult', { price: i.consultFee }) : await ctx.db.insert('tariff', { id: 'consult', label: 'Doctor consultation', category: 'doctor', price: i.consultFee });
    if (row.parts.includes('blood')) for (const [part, label] of [['red', 'Blood, red cells, one bag'], ['whole', 'Whole blood, one bag'], ['plasma', 'Plasma, one bag'], ['platelets', 'Platelets, one bag']]) if (!await ctx.db.get('tariff', 'blood_' + part)) await ctx.db.insert('tariff', { id: 'blood_' + part, label, category: 'blood', price: 0 });
    if (row.parts.includes('ambulance')) for (const [id, label] of FARES) if (!await ctx.db.get('tariff', id)) await ctx.db.insert('tariff', { id, label, category: 'ambulance', price: 0 });
    await audit(ctx, 'setup_saved', null, i.name);
    return {};
  }),
  'setup.finish': action(['admin', 'chairman'], z.object({}), async ctx => {
    const h = await hospitalOf(ctx);
    if (!h.id) fail('Save the hospital details first');
    if (!(await ctx.db.find('users', { role: 'doctor', active: true }, { limit: 1 })).length) fail('Add at least one doctor first');
    await ctx.db.update('settings', h.id, { done_at: h.done_at ?? ctx.now });
    await audit(ctx, 'hospital_opened');
    return {};
  }),

  'beds.add': action(['admin'], z.object({ ward: zText(60), category: z.enum(ROOM_KINDS), rate: z.number().int().min(0).max(100_000_000), prefix: z.string().trim().max(6), from: z.number().int().min(1).max(9999), count: z.number().int().min(1).max(200) }), async (ctx, i) => {
    const all = await ctx.db.find('beds'), taken = new Set(all.filter(b => b.status !== 'closed').map(b => b.number));
    const numbers = Array.from({ length: i.count }, (_, n) => i.prefix.toUpperCase() + String(i.from + n).padStart(2, '0')), clash = numbers.find(n => taken.has(n));
    if (clash) fail(`Bed ${clash} already exists. Use another letter or start number`);
    if (all.some(b => b.status !== 'closed' && b.ward === i.ward && (b.category !== i.category || b.rate !== i.rate))) fail('This ward already has another room type or rate. Change the ward first');
    for (const number of numbers) await ctx.db.insert('beds', { id: newId(), ward: i.ward, number, category: i.category, rate: i.rate, status: 'free' });
    await audit(ctx, 'beds_added', null, `${i.ward}: ${numbers[0]} to ${numbers[numbers.length - 1]}`);
    return { added: numbers.length };
  }),
  /** New rates apply to patients admitted or moved from now on. People already in a bed keep the rate they were told. */
  'ward.save': action(['admin'], z.object({ ward: zText(60), name: zText(60), category: z.enum(ROOM_KINDS), rate: z.number().int().min(0).max(100_000_000) }), async (ctx, i) => {
    const beds = await ctx.db.find('beds', { ward: i.ward });
    if (!beds.length) fail('This ward was not found', 'not_found', 404);
    if (i.name !== i.ward && (await ctx.db.find('beds', { ward: i.name }, { limit: 1 })).length) fail('Another ward already has this name');
    for (const b of beds) await ctx.db.update('beds', b.id, { ward: i.name, category: i.category, rate: i.rate });
    await audit(ctx, 'ward_changed', null, `${i.name}: ${i.rate / 100} a day`);
    return {};
  }),
  'bed.close': action(['admin'], z.object({ id: zId }), async (ctx, { id }) => {
    const b = await must(ctx, 'beds', id);
    if (b.status === 'occupied') fail('Someone is in this bed. Move them first');
    await audit(ctx, 'bed_closed', null, `${b.ward}, ${b.number}`);
    await ctx.db.update('beds', id, { status: 'closed' });
    return {};
  }),

  /** Adds many services or medicines at once, for example pasted from a spreadsheet. */
  'tariff.add': action(['admin'], z.object({ items: z.array(z.object({ label: zText(100), category: z.enum(PRICE_KINDS), price: z.number().int().min(0).max(100_000_000), payable: z.boolean().optional() })).min(1).max(500) }), async (ctx, { items }) => {
    const have = new Map((await ctx.db.find('tariff')).map(t => [t.label.toLowerCase(), t]));
    let added = 0, updated = 0;
    for (const x of items) {
      const old = have.get(x.label.toLowerCase());
      if (old) { await ctx.db.update('tariff', old.id, { price: x.price, active: true }); updated++; continue; }
      const med = x.category === 'medicine';
      have.set(x.label.toLowerCase(), await ctx.db.insert('tariff', { id: newId(), label: x.label, category: x.category, price: x.price, payable: x.payable ?? x.category !== 'supplies', tags: med ? allergyWords(x.label) : [], ...(med ? { stock: 0, reorder: 0 } : {}) })); added++;
    }
    await audit(ctx, 'prices_added', null, `${added} new, ${updated} changed`);
    return { added, updated };
  }),
  'staff.add': action(['admin'], z.object({ people: z.array(z.object({ name: zText(80), phone: zPhone, role: z.enum(ROLES as [string, ...string[]]), dept: z.string().trim().max(60).optional() })).min(1).max(300) }), async (ctx, { people }) => {
    let added = 0; const skipped: string[] = [];
    for (const p of people) {
      const [u] = await ctx.db.find('users', { phone: p.phone });
      // The board is chosen one by one, never through a pasted list. Someone who already has a job keeps it.
      if (['chairman', 'board'].includes(p.role) || u?.role) { skipped.push(p.name); continue; }
      const row = { name: p.name, role: p.role, dept: p.dept || null, active: true };
      if (u) { for (const s of await ctx.db.find('sessions', { user_id: u.id })) await ctx.db.update('sessions', s.id, { expires_at: 0 }); await ctx.db.update('users', u.id, row); }
      else await ctx.db.insert('users', { id: newId(), phone: p.phone, created_at: ctx.now, ...row });
      added++;
    }
    await audit(ctx, 'staff_added', null, `${added} people`);
    return { added, skipped };
  }),
};
