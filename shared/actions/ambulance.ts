import { z } from 'zod';
import { accessTo, action, audit, DAY, dayOf, fail, hospitalOf, MIN, must, needs, newCode, newId, sha, uses, zId, zPhone, zText, type Ctx } from '../kernel';
import { placeOf, roadKm, roadMinutes, SAMPLE_CALLER, type Place } from '../places';
import type { Row } from '../schema';
import { currentVisit } from './patient';

/**
 * Ambulances and emergency help. A request goes to the nearest connected hospital with a free ambulance, this one or another.
 * It never goes to the government's 108 service: that is a phone call, and every screen says so.
 */
export const NEEDS = ['chest', 'breath', 'faint', 'accident', 'stroke', 'burn', 'snake', 'birth', 'other'] as const;
export const KINDS = ['transport', 'basic', 'icu'] as const;
export const OPEN = ['asked', 'sent', 'going', 'there', 'moving'];
const NEXT: Record<string, string> = { sent: 'going', going: 'there', there: 'moving', moving: 'done' };
/** What the front desk has to answer an emergency in. */
export const ANSWER_MIN = 3;

const zLat = z.number().min(-90).max(90), zLng = z.number().min(-180).max(180), zMinutes = z.number().int().min(1).max(600);
const zAsk = { need: z.enum(NEEDS).optional(), name: zText(80), phone: zPhone, address: z.string().trim().max(300).optional(), lat: zLat.optional(), lng: zLng.optional(), note: z.string().trim().max(300).optional(), move: z.enum(['walk', 'wheelchair', 'stretcher']).optional(), oxygen: z.boolean().optional() };

const busyVehicles = async (ctx: Ctx) => new Map((await ctx.db.find('trips', { status: ['sent', 'going', 'there', 'moving'] })).filter(t => t.vehicle_id && (t.status !== 'sent' || !t.when_at || t.when_at < ctx.now + 60 * MIN)).map(t => [t.vehicle_id as string, t]));
export const vehiclesOf = (ctx: Ctx) => ctx.db.find('vehicles', { active: true }, { order: 'number' });
const freeCount = async (ctx: Ctx) => { const busy = await busyVehicles(ctx); return (await vehiclesOf(ctx)).filter(v => !busy.has(v.id)).length; };
const icuFree = async (ctx: Ctx) => (await ctx.db.find('beds', { status: 'free', category: ['icu', 'emergency'] })).length;
export async function faresOf(ctx: Ctx) {
  const h = await hospitalOf(ctx), price = async (id: string) => ((await ctx.db.get('tariff', id))?.price ?? 0) as number;
  return { transport: await price('amb_transport'), basic: await price('amb_basic'), icu: await price('amb_icu'), km: await price('amb_km'), freeKm: (h.amb_km ?? 10) as number };
}
/** The sample hospital is in Bengaluru, wherever in the world it is opened. */
const callerAt = (ctx: Ctx, p: Place | null) => (ctx.services.demo && p ? SAMPLE_CALLER : p);

interface Nearby { id: string; name: string; phone: string | null; address: string | null; km: number | null; minutes: number | null; free: number; icu: number; own: boolean; quiet: boolean }
/** This hospital and the connected ones, the nearest first. One that does not answer is still listed, because it may have a phone. */
async function nearby(ctx: Ctx, here: Place | null): Promise<Nearby[]> {
  const h = await hospitalOf(ctx), far = (p: Place | null) => { const km = here && p ? roadKm(here, p) : null; return { km, minutes: km == null ? null : roadMinutes(km) }; };
  const own: Nearby = { id: 'own', name: h.name, phone: h.phone, address: h.address, ...far(placeOf(h as any)), free: h.parts.includes('ambulance') ? await freeCount(ctx) : 0, icu: await icuFree(ctx), own: true, quiet: false };
  const others = (await ctx.services.others?.near?.() ?? []).map((o): Nearby => ({ id: o.id, name: o.name, phone: o.phone ?? null, address: o.address ?? null, ...far(placeOf(o)), free: o.free ?? 0, icu: o.icu ?? 0, own: false, quiet: !!o.quiet }));
  return [own, ...others].sort((a, b) => (a.km ?? 1e6) - (b.km ?? 1e6) || Number(b.own) - Number(a.own));
}

/** One trip as the person who asked sees it, whichever hospital sends the ambulance. */
async function seen(ctx: Ctx, t: Row) {
  const v = await ctx.db.get('vehicles', t.vehicle_id), d = await ctx.db.get('users', t.driver_id), h = await hospitalOf(ctx), a = t.away_state ?? {}, away = !!t.away_id;
  return {
    id: t.id as string, code: t.code as string, status: t.status as string, urgent: t.urgent as boolean, way: t.way as string, whenAt: t.when_at as number | null, name: t.name as string, address: t.address as string | null, need: t.need as string | null,
    hospital: (away ? t.away_name : h.name) as string, hospitalPhone: (away ? t.away_phone : h.phone) as string | null, away,
    vehicle: (away ? a.vehicle : v?.number) as string | null ?? null, kind: (away ? a.kind : v?.kind) as string | null ?? null, driver: (away ? a.driver : d?.name) as string | null ?? null, driverPhone: (away ? a.driverPhone : d?.phone) as string | null ?? null,
    etaAt: t.eta_at as number | null, ready: t.ready_place as string | null, reason: t.reason as string | null, fare: t.fare as number | null, onBill: !!t.visit_id, paid: !!t.paid_at,
    createdAt: t.created_at as number, sentAt: t.sent_at as number | null, goingAt: t.going_at as number | null, thereAt: t.there_at as number | null, movingAt: t.moving_at as number | null, doneAt: t.done_at as number | null,
    /** An emergency that nobody has answered in time. The screen then puts 108 first. */
    slow: t.urgent && t.status === 'asked' && ctx.now - t.created_at > ANSWER_MIN * MIN,
  };
}
/** Asks the other hospital how its ambulance is doing. If it does not answer, the last known state stays. */
async function refresh(ctx: Ctx, t: Row): Promise<Row> {
  if (!t.away_id || !OPEN.includes(t.status) || ctx.now - (t.away_at ?? 0) < 8000) return t;
  const s = await ctx.services.others?.follow?.(t.away_id, t.away_ref, ctx.now).catch(() => null);
  if (!s || ![...OPEN, 'done', 'cancelled'].includes(s.status)) return ctx.db.update('trips', t.id, { away_at: ctx.now });
  const text = (x: unknown, n = 80) => (typeof x === 'string' && x ? x.slice(0, n) : null), time = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x) : null), phone = zPhone.safeParse(s.driverPhone);
  return ctx.db.update('trips', t.id, { ...(s.status === t.status ? {} : { status: s.status }), away_at: ctx.now, eta_at: time(s.etaAt), ready_place: text(s.ready), reason: text(s.reason, 200), going_at: time(s.goingAt), there_at: time(s.thereAt), moving_at: time(s.movingAt), done_at: time(s.doneAt), away_state: { vehicle: text(s.vehicle, 20), kind: text(s.kind, 20), driver: text(s.driver), driverPhone: phone.success ? phone.data : null } });
}
/** Runs from a request made here and from one sent by a connected hospital. */
const newTrip = (ctx: Ctx, x: Row) => ctx.db.insert('trips', { id: newId(), code: 'A' + newCode(4), status: 'asked', way: 'in', urgent: false, ...x, created_at: ctx.now });
const canSee = async (ctx: Ctx, t: Row) => { if (t.by_id === ctx.user!.id) return true; const p = await ctx.db.get('patients', t.patient_id); return !!p && (await accessTo(ctx, p)).family; };
/** Another hospital's request is let in only with the key that both hospitals keep in their settings. */
const linked = async (ctx: Ctx, key: string) => { const mine = ctx.services.linkKey; if (!mine || await sha(mine) !== await sha(key)) fail('This hospital is not connected', 'forbidden', 403); };
const byRef = async (ctx: Ctx, ref: string) => (await ctx.db.find('trips', { ref_hash: await sha(ref) }))[0] ?? fail('Not found', 'not_found', 404);

async function stop(ctx: Ctx, t: Row, reason: string | null) {
  if (!OPEN.includes(t.status)) fail('This trip has already ended');
  if (t.status === 'moving') fail('The patient is already in the ambulance');
  await audit(ctx, 'ambulance_cancelled', t.patient_id, t.code);
  return ctx.db.update('trips', t.id, { status: 'cancelled', cancelled_at: ctx.now, cancelled_by: ctx.user?.id ?? null, reason });
}
/** Puts the fare on the open bill of the patient. Without one it waits at the desk. */
async function charge(ctx: Ctx, t: Row) {
  if (!t.fare || t.paid_at || t.visit_id || !t.patient_id) return false;
  const v = await currentVisit(ctx, t.patient_id);
  if (!v?.arrived_at || v.locked_at || v.ended_at) return false;
  await ctx.db.insert('charges', { id: newId(), visit_id: v.id, label: `Ambulance, ${t.km} km`, category: 'ambulance', qty: 1, amount: t.fare, payable: true, by_id: ctx.user!.id, created_at: ctx.now });
  await ctx.db.update('trips', t.id, { visit_id: v.id });
  return true;
}
const closeTask = async (ctx: Ctx, t: Row) => { for (const x of await ctx.db.find('tasks', { order_id: t.id, status: ['open', 'taken'] })) await ctx.db.update('tasks', x.id, { status: 'done', taken_by: x.taken_by ?? ctx.user!.id, taken_at: x.taken_at ?? ctx.now, done_at: ctx.now }); };
const mineToDrive = async (ctx: Ctx, id: string) => { const t = await must(ctx, 'trips', id); if (t.driver_id !== ctx.user!.id) fail('This trip belongs to another driver', 'forbidden', 403); return t; };
/** Where the ambulance is heading right now, if that place is known. */
const heading = async (ctx: Ctx, t: Row): Promise<Place | null> => { const h = placeOf(await hospitalOf(ctx) as any), home = placeOf(t as any); return t.status === 'moving' ? (t.way === 'in' ? h : home) : (t.way === 'in' ? home : h); };

export const ambulance = {
  /** Open to everyone, signed in or not: who is near, whether an ambulance is free, and the number to call. */
  'emergency.near': action('public', z.object({ lat: zLat.optional(), lng: zLng.optional() }), async (ctx, i) => {
    const list = await nearby(ctx, callerAt(ctx, placeOf(i)));
    return { now: ctx.now, hospitals: list, best: (list.find(x => x.free > 0)?.id ?? null) as string | null, fares: await uses(ctx, 'ambulance') ? await faresOf(ctx) : null, demo: ctx.services.demo };
  }),

  /** One press. With no hospital chosen it goes to the nearest one with a free ambulance, and on to the next if that one does not answer. */
  'ambulance.ask': action('user', z.object({ ...zAsk, patientId: zId.optional(), hospital: zId.optional(), urgent: z.boolean(), way: z.enum(['in', 'home']).optional(), at: z.number().int().optional(), kind: z.enum(KINDS).optional() }), async (ctx, i) => {
    const u = ctx.user!, desk = u.role === 'reception', here = callerAt(ctx, placeOf(i)), way = i.way ?? 'in';
    if (i.patientId) { const p = await must(ctx, 'patients', i.patientId); if (!desk && !(await accessTo(ctx, p)).family) fail('You do not have permission to do this', 'forbidden', 403); }
    if (way === 'home' && !i.address) fail('Write the address to go to');
    if (!i.address && !here) fail('Say where the ambulance should come, or share your location');
    if (!i.urgent && (!i.at || i.at < ctx.now - 5 * MIN || i.at > ctx.now + 30 * DAY)) fail('Choose a time in the next 30 days');
    const mine = (await ctx.db.find('trips', { by_id: u.id, status: OPEN }));
    if (!desk) {
      // Pressing twice in a panic must not send two ambulances.
      const twice = i.urgent && mine.find(t => t.urgent); if (twice) return { id: twice.id as string, hospital: null as string | null, away: !!twice.away_id };
      if (mine.length >= 5) fail('You already have five ambulances booked. Cancel one first');
    }
    const row = { patient_id: i.patientId ?? null, by_id: u.id, name: i.name, phone: i.phone, way, address: i.address || null, lat: here?.lat ?? null, lng: here?.lng ?? null, when_at: i.urgent ? null : i.at, urgent: i.urgent, need: i.need ?? null, note: i.note || null, move: i.move ?? (i.urgent ? 'stretcher' : null), oxygen: !!i.oxygen, kind: i.kind ?? null };
    const own = await uses(ctx, 'ambulance'), others = ctx.services.others;
    if (i.urgent && !desk && i.hospital !== 'own' && others?.send) {
      const near = await nearby(ctx, here), tries = i.hospital ? near.filter(x => x.id === i.hospital) : near.filter(x => x.free > 0);
      if (i.hospital && !tries.length) fail('This hospital is not connected', 'not_found', 404);
      for (const x of tries) {
        if (x.own) break;
        const sent = await others.send(x.id, { from: (await hospitalOf(ctx)).name, name: i.name, phone: i.phone, address: i.address, lat: here?.lat, lng: here?.lng, need: i.need, note: i.note, move: i.move, oxygen: i.oxygen }, ctx.now).catch(() => null);
        if (!sent?.ref) { if (i.hospital) fail(`${x.name} did not answer. Call them, choose another hospital, or call 108`, 'other', 502); continue; }
        const t = await newTrip(ctx, { ...row, away_id: x.id, away_ref: sent.ref, away_name: x.name, away_phone: x.phone });
        await audit(ctx, 'ambulance_asked', row.patient_id, x.name);
        return { id: t.id as string, hospital: x.name as string | null, away: true };
      }
    }
    if (!own) fail('No connected hospital has a free ambulance now. Call 108', 'none_free');
    const t = await newTrip(ctx, row);
    await audit(ctx, 'ambulance_asked', row.patient_id, t.code);
    return { id: t.id as string, hospital: (await hospitalOf(ctx)).name as string | null, away: false };
  }),
  'ambulance.mine': action('user', z.object({}), async ctx => {
    const u = ctx.user!, patients = [...(await ctx.db.find('patients', { user_id: u.id })).map(p => p.id as string), ...(await ctx.db.find('attenders', { phone: u.phone, active: true })).map(a => a.patient_id as string)];
    const recent = { order: 'created_at', desc: true, limit: 20 } as const, all = new Map([...(await ctx.db.find('trips', { by_id: u.id }, recent)), ...(patients.length ? await ctx.db.find('trips', { patient_id: patients }, recent) : [])].map(t => [t.id, t]));
    const list = await Promise.all([...all.values()].filter(t => OPEN.includes(t.status) || (t.done_at ?? t.cancelled_at ?? 0) > ctx.now - 7 * DAY).sort((a, b) => Number(b.urgent) - Number(a.urgent) || (a.when_at ?? 0) - (b.when_at ?? 0) || b.created_at - a.created_at).map(async t => seen(ctx, await refresh(ctx, t))));
    return { now: ctx.now, open: list.filter(t => OPEN.includes(t.status)), past: list.filter(t => !OPEN.includes(t.status)) };
  }),
  'ambulance.cancel': action('user', z.object({ id: zId, reason: z.string().trim().max(200).optional() }), async (ctx, { id, reason }) => {
    const t = await must(ctx, 'trips', id), desk = ctx.user!.role === 'reception';
    if (!desk && !await canSee(ctx, t)) fail('You do not have permission to do this', 'forbidden', 403);
    if (desk && t.by_id !== ctx.user!.id && !reason) fail('Write a short reason. The family sees it');
    if (t.away_id && OPEN.includes(t.status) && t.status !== 'moving') await ctx.services.others?.cancel?.(t.away_id, t.away_ref).catch(() => fail(`${t.away_name} did not answer. Call them to cancel`, 'other', 502));
    await stop(ctx, t, reason || null);
    return {};
  }),

  /** For the front desk that sends ambulances, and for the nurses and doctors who get ready for them. */
  'ambulance.board': action(['reception', 'nurse', 'doctor'], z.object({}), async ctx => {
    await needs(ctx, 'ambulance');
    const desk = ctx.user!.role === 'reception', busy = await busyVehicles(ctx), h = await hospitalOf(ctx), here = placeOf(h as any), on = new Set((await ctx.db.find('duty', { out_at: null })).map(d => d.user_id));
    const full = async (t: Row): Promise<Row> => { const p = await ctx.db.get('patients', t.patient_id), v = await ctx.db.get('vehicles', t.vehicle_id), d = await ctx.db.get('users', t.driver_id), km = here && placeOf(t as any) ? roadKm(here, placeOf(t as any)!) : null;
      return { id: t.id, code: t.code, status: t.status, urgent: t.urgent, way: t.way, whenAt: t.when_at, name: p?.name ?? t.name, phone: t.phone, address: t.address, lat: t.lat, lng: t.lng, need: t.need, note: t.note, move: t.move, oxygen: t.oxygen, wanted: t.kind, from: t.from_hospital, km, minutes: km == null ? null : roadMinutes(km), patient: p && { id: p.id, name: p.name, uhid: p.uhid, blood: p.blood, allergies: p.allergies }, vehicle: v?.number ?? null, kind: v?.kind ?? null, driver: d?.name ?? null, driverPhone: d?.phone ?? null, etaAt: t.eta_at, state: t.state, ready: t.ready_place, createdAt: t.created_at, doneAt: t.done_at, fare: t.fare, tripKm: t.km }; };
    const open = (await ctx.db.find('trips', { status: OPEN, away_id: null }, { order: 'created_at' })).filter(t => desk || (t.way === 'in' && t.status !== 'asked')).sort((a, b) => Number(b.urgent) - Number(a.urgent) || (a.when_at ?? a.created_at) - (b.when_at ?? b.created_at));
    const done = desk ? await ctx.db.find('trips', { status: 'done', away_id: null }, { order: 'done_at', desc: true, limit: 60 }) : [], drivers = desk ? await ctx.db.find('users', { role: 'driver', active: true }, { order: 'name' }) : [], driving = new Map([...busy.values()].map(t => [t.driver_id, t.code]));
    return {
      now: ctx.now, limit: ANSWER_MIN, trips: await Promise.all(open.map(full)), icu: await icuFree(ctx),
      vehicles: (desk ? await vehiclesOf(ctx) : []).map(v => ({ id: v.id as string, number: v.number as string, kind: v.kind as string, trip: (busy.get(v.id)?.code ?? null) as string | null })),
      drivers: drivers.map(d => ({ id: d.id as string, name: d.name as string, phone: d.phone as string, on: on.has(d.id), trip: (driving.get(d.id) ?? null) as string | null })).sort((a, b) => Number(!!a.trip) - Number(!!b.trip) || Number(b.on) - Number(a.on)),
      today: await Promise.all(done.filter(t => dayOf(t.done_at) === dayOf(ctx.now)).map(full)), unpaid: await Promise.all(done.filter(t => t.fare > 0 && !t.paid_at && !t.visit_id).map(full)),
    };
  }),
  'ambulance.send': action(['reception'], z.object({ id: zId, vehicleId: zId, driverId: zId, minutes: zMinutes.optional() }), async (ctx, i) => {
    await needs(ctx, 'ambulance');
    const t = await must(ctx, 'trips', i.id), v = await must(ctx, 'vehicles', i.vehicleId), d = await must(ctx, 'users', i.driverId), soon = !t.when_at || t.when_at < ctx.now + 60 * MIN, busy = [...(await busyVehicles(ctx)).values()].filter(x => x.id !== t.id);
    if (t.away_id || !['asked', 'sent'].includes(t.status)) fail('This ambulance has already left');
    if (!v.active) fail('Choose an ambulance'); if (d.role !== 'driver' || !d.active) fail('Choose a driver');
    if (soon && busy.some(x => x.vehicle_id === v.id)) fail(`${v.number} is already on a trip. Choose another`);
    if (soon && busy.some(x => x.driver_id === d.id)) fail(`${d.name} is already on a trip. Choose another driver`);
    const h = placeOf(await hospitalOf(ctx) as any), p = placeOf(t as any), min = i.minutes ?? (t.way === 'in' && h && p ? roadMinutes(roadKm(h, p)) : null);
    await audit(ctx, 'ambulance_sent', t.patient_id, `${t.code}: ${v.number}`);
    await ctx.db.update('trips', t.id, { status: 'sent', vehicle_id: v.id, driver_id: d.id, sent_at: ctx.now, eta_at: t.when_at ?? (min ? ctx.now + min * MIN : null) });
    return {};
  }),
  /** Joins a trip to a patient's file once it is known who came, so that the fare can go on the bill. */
  'ambulance.link': action(['reception'], z.object({ id: zId, patientId: zId }), async (ctx, i) => {
    const t = await must(ctx, 'trips', i.id); await must(ctx, 'patients', i.patientId);
    if (t.visit_id || t.away_id) fail('This trip is already on a bill');
    return { billed: await charge(ctx, await ctx.db.update('trips', t.id, { patient_id: i.patientId })) };
  }),
  'ambulance.paid': action(['reception', 'billing'], z.object({ id: zId, method: z.enum(['cash', 'upi', 'card']) }), async (ctx, i) => {
    const t = await must(ctx, 'trips', i.id);
    if (t.status !== 'done' || !t.fare || t.visit_id) fail('There is nothing to collect for this trip'); if (t.paid_at) fail('This fare is already paid');
    await audit(ctx, 'ambulance_paid', t.patient_id, `${t.code}: ${t.fare / 100}`);
    await ctx.db.update('trips', t.id, { paid_at: ctx.now, method: i.method });
    return {};
  }),
  /** The emergency room says where to bring the patient. The driver and the family see it. */
  'ambulance.ready': action(['nurse', 'doctor', 'reception'], z.object({ id: zId, place: zText(80) }), async (ctx, i) => {
    const t = await must(ctx, 'trips', i.id);
    if (!OPEN.includes(t.status) || t.way !== 'in') fail('This trip has already ended');
    await closeTask(ctx, t);
    await ctx.db.update('trips', t.id, { ready_place: i.place, ready_by: ctx.user!.id, ready_at: ctx.now });
    return {};
  }),

  // The driver
  'trips.mine': action(['driver'], z.object({}), async ctx => {
    const list = await ctx.db.find('trips', { driver_id: ctx.user!.id }, { order: 'created_at', desc: true, limit: 60 });
    const show = async (t: Row): Promise<Row> => { const v = await ctx.db.get('vehicles', t.vehicle_id); return { id: t.id, code: t.code, status: t.status, urgent: t.urgent, way: t.way, whenAt: t.when_at, name: t.name, phone: t.phone, address: t.address, lat: t.lat, lng: t.lng, need: t.need, note: t.note, move: t.move, oxygen: t.oxygen, vehicle: v?.number, kind: v?.kind, etaAt: t.eta_at, state: t.state, ready: t.ready_place, doneAt: t.done_at, km: t.km }; };
    const h = await hospitalOf(ctx);
    return { now: ctx.now, hospital: { name: h.name as string, phone: h.phone as string | null, address: h.address as string | null, lat: h.lat as number | null, lng: h.lng as number | null }, open: await Promise.all(list.filter(t => OPEN.includes(t.status)).sort((a, b) => Number(b.status !== 'sent') - Number(a.status !== 'sent') || Number(b.urgent) - Number(a.urgent) || (a.when_at ?? 0) - (b.when_at ?? 0)).map(show)), today: await Promise.all(list.filter(t => t.status === 'done' && dayOf(t.done_at) === dayOf(ctx.now)).map(show)) };
  }),
  /** Each press is one step on: started, reached the patient, patient inside, arrived. */
  'trip.step': action(['driver'], z.object({ id: zId, to: z.enum(['going', 'there', 'moving', 'done']), lat: zLat.optional(), lng: zLng.optional(), km: z.number().min(0).max(3000).optional() }), async (ctx, i) => {
    const t = await mineToDrive(ctx, i.id);
    if (NEXT[t.status] !== i.to) fail('This step is already done. Look at the trip again');
    if (i.to === 'going' && (await ctx.db.find('trips', { driver_id: ctx.user!.id, status: ['going', 'there', 'moving'] })).length) fail('Finish the trip you are on first');
    const h = placeOf(await hospitalOf(ctx) as any), at = ctx.services.demo ? null : placeOf(i), home = placeOf(t as any), patch: Row = { status: i.to, [i.to + '_at']: ctx.now, ...(at ? { at_lat: at.lat, at_lng: at.lng, at_at: ctx.now } : {}) };
    if (i.to === 'going') { const a = at ?? h, to = t.way === 'in' ? home : null; if (a && to) patch.eta_at = ctx.now + roadMinutes(roadKm(a, to)) * MIN; }
    if (i.to === 'there') patch.eta_at = null;
    if (i.to === 'moving') patch.eta_at = h && home ? ctx.now + roadMinutes(roadKm(at ?? (t.way === 'in' ? home : h), t.way === 'in' ? h : home)) * MIN : null;
    if (i.to === 'done') {
      const f = await faresOf(ctx), v = (await ctx.db.get('vehicles', t.vehicle_id))!, km = Math.ceil(i.km ?? (h && home ? roadKm(h, home) : 0));
      Object.assign(patch, { km, fare: f[v.kind as 'basic'] + Math.max(0, km - f.freeKm) * f.km, eta_at: null });
    }
    const now = await ctx.db.update('trips', t.id, patch);
    if (i.to === 'moving' && t.way === 'in' && !t.ready_place) {
      const min = patch.eta_at ? Math.round((patch.eta_at - ctx.now) / MIN) : null, role = (await ctx.db.find('users', { role: 'nurse', active: true }, { limit: 1 })).length ? 'nurse' : 'reception';
      await ctx.db.insert('tasks', { id: newId(), patient_id: t.patient_id, order_id: t.id, kind: 'ambulance_in', place: min ? `${t.code}, about ${min} min` : t.code, urgent: t.urgent, role, status: 'open', limit_min: Math.max(3, Math.min(20, min ?? 10)), by_id: ctx.user!.id, created_at: ctx.now });
    }
    if (i.to === 'done') { await closeTask(ctx, t); await audit(ctx, 'ambulance_done', t.patient_id, `${t.code}: ${now.km} km`); await charge(ctx, now); }
    return {};
  }),
  /** The driver's phone sends where it is while a trip is open, so the family sees a time that is true. */
  'trip.place': action(['driver'], z.object({ id: zId, lat: zLat, lng: zLng }), async (ctx, i) => {
    const t = await mineToDrive(ctx, i.id);
    if (!['going', 'moving'].includes(t.status) || ctx.services.demo) return {};
    const to = await heading(ctx, t);
    await ctx.db.update('trips', t.id, { at_lat: i.lat, at_lng: i.lng, at_at: ctx.now, ...(to ? { eta_at: ctx.now + roadMinutes(roadKm(i, to)) * MIN } : {}) });
    return {};
  }),
  /** How the patient is, sent ahead to the emergency room. */
  'trip.state': action(['driver'], z.object({ id: zId, awake: z.enum(['yes', 'drowsy', 'no']), breathing: z.enum(['well', 'hard', 'no']), bleeding: z.boolean(), pulse: z.number().int().min(0).max(300).nullish(), spo2: z.number().int().min(0).max(100).nullish(), note: z.string().trim().max(200).optional() }), async (ctx, { id, ...x }) => {
    const t = await mineToDrive(ctx, id);
    if (!['there', 'moving'].includes(t.status)) fail('Send this once you are with the patient');
    await audit(ctx, 'ambulance_state', t.patient_id, t.code);
    await ctx.db.update('trips', t.id, { state: { ...x, note: x.note || null, at: ctx.now }, bad: x.awake !== 'yes' || x.breathing !== 'well' || x.bleeding });
    return {};
  }),

  // Between connected hospitals. None of these is of any use without the key.
  'emergency.status': action('public', z.object({ key: z.string().max(200) }), async (ctx, { key }) => {
    await linked(ctx, key);
    const h = await hospitalOf(ctx), on = h.parts.includes('ambulance');
    return { name: h.name as string, phone: h.phone as string | null, address: h.address as string | null, lat: h.lat as number | null, lng: h.lng as number | null, free: on ? await freeCount(ctx) : 0, icu: await icuFree(ctx) };
  }),
  'emergency.receive': action('public', z.object({ ...zAsk, key: z.string().max(200), from: zText(80) }), async (ctx, { key, from, lat, lng, ...i }) => {
    await linked(ctx, key); await needs(ctx, 'ambulance');
    if (!i.address && lat == null) fail('No place was given');
    if (!await freeCount(ctx)) fail('No ambulance is free here now', 'none_free', 409);
    const ref = newId(32);
    await newTrip(ctx, { ...i, need: i.need ?? null, note: i.note || null, address: i.address || null, move: i.move ?? 'stretcher', oxygen: !!i.oxygen, lat: lat ?? null, lng: lng ?? null, urgent: true, from_hospital: from, ref_hash: await sha(ref) });
    await audit(ctx, 'ambulance_asked', null, from);
    return { ref };
  }),
  'emergency.follow': action('public', z.object({ key: z.string().max(200), ref: z.string().min(16).max(64) }), async (ctx, { key, ref }) => { await linked(ctx, key); const { status, vehicle, kind, driver, driverPhone, etaAt, ready, reason, goingAt, thereAt, movingAt, doneAt } = await seen(ctx, await byRef(ctx, ref)); return { status, vehicle, kind, driver, driverPhone, etaAt, ready, reason, goingAt, thereAt, movingAt, doneAt }; }),
  'emergency.cancel': action('public', z.object({ key: z.string().max(200), ref: z.string().min(16).max(64) }), async (ctx, { key, ref }) => { await linked(ctx, key); await stop(ctx, await byRef(ctx, ref), 'The caller cancelled'); return {}; }),

  // Setup
  'fleet.get': action(['admin', 'chairman'], z.object({}), async ctx => { const h = await hospitalOf(ctx), busy = await busyVehicles(ctx); return { vehicles: (await vehiclesOf(ctx)).map(v => ({ id: v.id as string, number: v.number as string, kind: v.kind as string, busy: busy.has(v.id) })), fares: await faresOf(ctx), lat: h.lat as number | null, lng: h.lng as number | null, drivers: (await ctx.db.find('users', { role: 'driver', active: true })).length }; }),
  'vehicle.save': action(['admin'], z.object({ id: zId.optional(), number: z.string().trim().toUpperCase().regex(/^[A-Z0-9 -]{6,14}$/, 'Enter the number on the plate, for example KA 05 AB 1108'), kind: z.enum(KINDS) }), async (ctx, i) => {
    await needs(ctx, 'ambulance');
    const plain = (x: string) => x.replace(/[ -]/g, ''), same = (await ctx.db.find('vehicles')).find(v => plain(v.number) === plain(i.number) && v.id !== i.id);
    if (same?.active) fail('This number is already added');
    await audit(ctx, 'vehicle_saved', null, i.number);
    if (i.id) await ctx.db.update('vehicles', i.id, { number: i.number, kind: i.kind }); else if (same) await ctx.db.update('vehicles', same.id, { kind: i.kind, active: true }); else await ctx.db.insert('vehicles', { id: newId(), number: i.number, kind: i.kind, created_at: ctx.now });
    return {};
  }),
  'vehicle.remove': action(['admin'], z.object({ id: zId }), async (ctx, { id }) => {
    const v = await must(ctx, 'vehicles', id);
    if ((await ctx.db.find('trips', { vehicle_id: id, status: OPEN })).length) fail('This ambulance still has a trip. Choose another for it first');
    await audit(ctx, 'vehicle_removed', null, v.number);
    await ctx.db.update('vehicles', id, { active: false });
    return {};
  }),
  'fleet.save': action(['admin'], z.object({ transport: z.number().int().min(0).max(10_000_000), basic: z.number().int().min(0).max(10_000_000), icu: z.number().int().min(0).max(10_000_000), km: z.number().int().min(0).max(1_000_000), freeKm: z.number().int().min(0).max(500), lat: zLat.nullable(), lng: zLng.nullable() }), async (ctx, i) => {
    await needs(ctx, 'ambulance');
    for (const [id, label] of FARES) { const price = i[id.slice(4) as 'km'], old = await ctx.db.get('tariff', id); old ? await ctx.db.update('tariff', id, { price }) : await ctx.db.insert('tariff', { id, label, category: 'ambulance', price }); }
    const h = await hospitalOf(ctx); if (!h.id) fail('Save the hospital details first');
    await ctx.db.update('settings', h.id, { amb_km: i.freeKm, lat: i.lat, lng: i.lat == null ? null : i.lng });
    await audit(ctx, 'fares_saved');
    return {};
  }),
};
export const FARES = [['amb_transport', 'Ambulance, patient transport'], ['amb_basic', 'Ambulance with oxygen and first aid'], ['amb_icu', 'Ambulance with intensive care'], ['amb_km', 'Ambulance, each further km']] as const;
