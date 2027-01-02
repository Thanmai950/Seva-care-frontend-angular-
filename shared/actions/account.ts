import { z } from 'zod';
import { DEMO_CODE, DEMO_PASSWORD } from '../brand';
import { newPassword, passwordOk } from '../secret';
import { action, audit, DAY, dayOf, fail, MIN, newCode, newId, patientFor, sha, hospitalOf, zId, zPhone, zText, type Ctx, zDate } from '../kernel';
import type { Row } from '../schema';

const openSession = async (ctx: Ctx, user: Row, by: 'code' | 'password' = 'code') => {
  const token = newId(40), device = ctx.device?.slice(0, 60) || null;
  // Someone else's phone or computer is the first sign that an account was taken over, so its owner hears about it.
  if (!ctx.services.demo && device) {
    const before = await ctx.db.find('sessions', { user_id: user.id }, { order: 'created_at', desc: true, limit: 100 });
    if (before.length && !before.some(s => s.device === device || !s.device)) await ctx.db.insert('notices', { id: newId(), user_id: user.id, word: 'n_signin', vars: { x: device }, path: 'home', urgent: true, created_at: ctx.now });
  }
  await ctx.db.insert('sessions', { id: await sha(token), user_id: user.id, by, device, created_at: ctx.now, seen_at: ctx.now, expires_at: ctx.now + (user.role ? 0.5 : 30) * DAY });
  await audit({ ...ctx, user }, 'signed_in');
  return { token };
};

/** Who was it aimed at, so an administrator can see an attack in Activity. */
const failed = async (ctx: Ctx, user: Row | undefined, name: string, detail: string) => { if (user) await audit({ ...ctx, user }, name, null, detail); };
/** Passwords that people try first: runs of a key or of numbers, famous ones, and the person's own phone number or name. */
const EASY = /^(0?123456|1234|9876|abcd|qwert|asdf|password|passw0rd|welcome|admin|hospital|doctor|letmein|iloveyou|india|sevacare|seva@)/i;
const easy = (p: string, u: Row) => p === DEMO_PASSWORD || /^(.{1,4})\1+$/.test(p) || (p.length < 13 && EASY.test(p)) || /^\d{1,9}$/.test(p) || p.includes(u.phone) || (u.name as string).toLowerCase().split(/\s+/).some(w => w.length > 3 && p.toLowerCase().startsWith(w) && p.length < w.length + 6);

/** One phone number can be staff, a patient and someone's attender at once. Each is a separate way into the app. */
export async function hatsOf(ctx: Ctx) {
  const u = ctx.user!, hats: Row[] = [];
  if (u.role) hats.push({ key: 'staff', type: 'staff', role: u.role, name: u.name, ...(u.insurer_id ? { company: (await ctx.db.get('insurers', u.insurer_id))?.name } : {}), ...(u.signs?.length ? { signs: u.signs } : {}) });
  for (const p of await ctx.db.find('patients', { user_id: u.id })) hats.push({ key: p.id, type: 'patient', patientId: p.id, name: p.name });
  for (const a of await ctx.db.find('attenders', { phone: u.phone, active: true })) {
    const p = await ctx.db.get('patients', a.patient_id);
    if (p && p.user_id !== u.id) hats.push({ key: p.id, type: 'attender', patientId: p.id, name: p.name, relation: a.relation, canMedical: a.can_medical, canPay: a.can_pay });
  }
  return hats;
}

export const account = {
  'public.info': action('public', z.object({}), async ctx => { const h = await hospitalOf(ctx); const usual = (await ctx.db.get('tariff', 'consult'))?.price ?? 0;
    return {
    hospital: h.name as string, kind: h.kind as string, phone: h.phone as string | null, address: h.address as string | null, parts: h.parts as string[], ready: !!h.done_at, demo: ctx.services.demo, payments: ctx.services.payments?.mode ?? null,
    doctors: (await ctx.db.find('users', { role: 'doctor', active: true }, { order: 'name' })).filter(d => d.days?.length !== 0).map(d => ({ id: d.id, name: d.name, title: d.title, dept: d.dept, fee: (d.fee ?? usual) as number, days: d.days as number[] | null, from: d.from_time, to: d.to_time })),
    rooms: !h.parts.includes('wards') ? [] : Object.values((await ctx.db.find('beds', { status: ['free', 'occupied', 'cleaning'] })).reduce<Record<string, Row>>((m, b) => {
      const r = (m[b.category] ??= { category: b.category, rate: b.rate, total: 0, free: 0 }); r.total++; if (b.status === 'free') r.free++; return m;
    }, {})),
  }; }),

  'auth.request': action('public', z.object({ phone: zPhone }), async (ctx, { phone }) => {
    const { demo } = ctx.services;
    const recent = demo ? [] : await ctx.db.find('otps', { phone }, { order: 'created_at', desc: true, limit: 5 });
    if (recent[0] && ctx.now - recent[0].created_at < 30_000) fail('A code was just sent. Wait 30 seconds before asking again', 'slow_down', 429);
    if (recent.length === 5 && ctx.now - recent[4].created_at < 60 * MIN) fail('Too many codes requested. Try again in an hour', 'slow_down', 429);
    const code = demo ? DEMO_CODE : newCode(6);
    await ctx.db.insert('otps', { id: newId(), phone, code_hash: await sha(phone + code), expires_at: ctx.now + 5 * MIN, created_at: ctx.now });
    const answer = { sent: true, demoCode: demo ? code : null };
    if (!demo) ctx.after!(async () => { try { await ctx.services.sendCode(phone, code); } catch (e) { console.error('SMS failed:', (e as Error).message); fail('We could not send the code. Try again in a minute', 'sms', 502); } return answer; });
    return answer;
  }),

  'auth.verify': action('public', z.object({ phone: zPhone, code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'), name: z.string().trim().max(80).optional() }), async (ctx, { phone, code, name }) => {
    const [otp] = await ctx.db.find('otps', { phone }, { order: 'created_at', desc: true, limit: 1 });
    if (!otp || otp.expires_at < ctx.now || otp.attempts >= 5) return { error: 'This code has expired. Ask for a new one' };
    if (otp.code_hash !== await sha(phone + code)) {
      // Returned, not thrown, so the attempt is saved with the transaction.
      await ctx.db.update('otps', otp.id, { attempts: otp.attempts + 1 });
      if (otp.attempts === 4) await failed(ctx, (await ctx.db.find('users', { phone }))[0], 'sign_in_locked', 'Five wrong OTPs');
      return { error: 'That code is not right. Check it and try again' };
    }
    await ctx.db.update('otps', otp.id, { expires_at: 0 });
    let [user] = await ctx.db.find('users', { phone });
    if (user && !user.active) return { error: 'This account is switched off. Ask the hospital admin' };
    user ??= await ctx.db.insert('users', { id: newId(), phone, name: name || 'Guest', role: null, created_at: ctx.now });
    // A patient registered at the desk is linked to the login the first time their own number signs in.
    for (const p of await ctx.db.find('patients', { phone, user_id: null })) await ctx.db.update('patients', p.id, { user_id: user.id });
    return openSession(ctx, user);
  }),

  /** Phone and password, for people who have chosen one. The code by SMS always works as well, so a forgotten password locks nobody out. */
  'auth.password': action('public', z.object({ phone: zPhone, password: z.string().min(1, 'Enter your password').max(200) }), async (ctx, { phone, password }) => {
    const [user] = await ctx.db.find('users', { phone }), shut = user?.pass_wait > ctx.now;
    // One answer for a wrong number, a wrong password and a locked account, so nobody can find out who has an account here.
    const wrong = { error: 'The number or the password is not right. After 5 wrong tries, wait 15 minutes or sign in with a code' };
    const ok = (ctx.services.demo && !user?.pass_hash && password === DEMO_PASSWORD) || await passwordOk(password, user?.pass_hash);
    if (!user || !ok || shut) {
      if (user && !shut) { const tries = user.pass_tries + 1; await ctx.db.update('users', user.id, tries >= 5 ? { pass_tries: 0, pass_wait: ctx.now + 15 * MIN } : { pass_tries: tries }); await failed(ctx, user, tries >= 5 ? 'sign_in_locked' : 'sign_in_failed', tries >= 5 ? 'Five wrong passwords' : 'Wrong password'); }
      return wrong;
    }
    if (!user.active) return { error: 'This account is switched off. Ask the hospital admin' };
    await ctx.db.update('users', user.id, { pass_tries: 0, pass_wait: null });
    return openSession(ctx, user, 'password');
  }),
  'me.password': action('user', z.object({ password: z.string().min(8, 'Use at least 8 characters').max(200), old: z.string().max(200).optional() }), async (ctx, { password, old }) => {
    const u = ctx.user!, s = await ctx.db.get('sessions', ctx.token);
    if (easy(password, u)) fail('This password is easy to guess. Choose another one');
    // Someone who has just typed the code from their phone has proved who they are, so a forgotten password can be replaced.
    const fresh = s?.by === 'code' && ctx.now - s.created_at < 15 * MIN;
    if (u.pass_hash && !fresh && !await passwordOk(old ?? '', u.pass_hash)) fail('The old password is not right. If you forgot it, sign out and sign in with a code first', 'old_password');
    await ctx.db.update('users', u.id, { pass_hash: await newPassword(password), pass_tries: 0, pass_wait: null });
    for (const x of await ctx.db.find('sessions', { user_id: u.id })) if (x.id !== ctx.token && x.expires_at > ctx.now) await ctx.db.update('sessions', x.id, { expires_at: 0 });
    await audit(ctx, 'password_changed');
    return {};
  }),

  'demo.people': action('public', z.object({}), async ctx => {
    if (!ctx.services.demo) fail('Not available', 'not_found', 404);
    const people = [];
    for (const u of await ctx.db.find('users', { active: true }, { order: 'created_at' })) {
      const hats = await hatsOf({ ...ctx, user: u });
      if (hats.length) people.push({ id: u.id, name: u.name, phone: u.phone as string, title: u.title as string | null, hats });
    }
    return people;
  }),
  'demo.enter': action('public', z.object({ userId: zId }), async (ctx, { userId }) => {
    if (!ctx.services.demo) fail('Not available', 'not_found', 404);
    return openSession(ctx, (await ctx.db.get('users', userId)) ?? fail('Not found', 'not_found', 404));
  }),

  'me': action('user', z.object({}), async ctx => ({ id: ctx.user!.id, name: ctx.user!.name, phone: ctx.user!.phone, lang: ctx.user!.lang, password: !!ctx.user!.pass_hash, hats: await hatsOf(ctx) })),
  'me.lang': action('user', z.object({ lang: z.enum(['en', 'hi', 'kn', 'te']) }), async (ctx, { lang }) => { await ctx.db.update('users', ctx.user!.id, { lang }); return { lang }; }),
  /** Every phone and computer that is signed in to this account. */
  'me.devices': action('user', z.object({}), async ctx => (await ctx.db.find('sessions', { user_id: ctx.user!.id }, { since: ['expires_at', ctx.now + 1], order: 'created_at', desc: true, limit: 30 })).map(s => ({ id: s.id as string, device: s.device as string | null, at: s.created_at as number, seen: (s.seen_at ?? s.created_at) as number, here: s.id === ctx.token })).sort((a, b) => Number(b.here) - Number(a.here) || b.seen - a.seen)),
  /** Signs out one device, or every device except this one. */
  'me.signOut': action('user', z.object({ id: z.string().max(64).optional() }), async (ctx, { id }) => {
    const mine = (await ctx.db.find('sessions', { user_id: ctx.user!.id }, { since: ['expires_at', ctx.now + 1] })).filter(s => id ? s.id === id : s.id !== ctx.token);
    if (id && !mine.length) fail('This device is already signed out');
    for (const s of mine) await ctx.db.update('sessions', s.id, { expires_at: 0 });
    if (mine.length) await audit(ctx, 'devices_signed_out', null, String(mine.length));
    return { count: mine.length };
  }),
  'auth.logout': action('user', z.object({}), async ctx => { await ctx.db.update('sessions', ctx.token!, { expires_at: 0 }); return {}; }),

  'patient.registerSelf': action('user', z.object({ name: zText(80), dob: zDate('Enter the date of birth as YYYY-MM-DD'), sex: z.enum(['female', 'male', 'other']) }), async (ctx, i) => {
    if ((await ctx.db.find('patients', { user_id: ctx.user!.id })).length) fail('You are already registered');
    await ctx.db.update('users', ctx.user!.id, { name: i.name });
    return createPatient(ctx, { ...i, phone: ctx.user!.phone, user_id: ctx.user!.id });
  }),

  'family.list': action('user', z.object({ patientId: zId }), async (ctx, { patientId }) => {
    const { access } = await patientFor(ctx, patientId, 'journey');
    const rows = await ctx.db.find('attenders', { patient_id: patientId, active: true }, { order: 'created_at' });
    return rows.map((a): Row => ({ ...a, mine: a.phone === ctx.user!.phone, pass_code: access.manage || a.phone === ctx.user!.phone ? a.pass_code : null, phone: access.manage || a.phone === ctx.user!.phone ? a.phone : null }));
  }),
  'family.save': action('user', z.object({ patientId: zId, id: zId.optional(), name: zText(60), phone: zPhone, relation: zText(30), canMedical: z.boolean(), canPay: z.boolean() }), async (ctx, i) => {
    await patientFor(ctx, i.patientId, 'manage');
    const row = { name: i.name, phone: i.phone, relation: i.relation, can_medical: i.canMedical, can_pay: i.canPay };
    await audit(ctx, 'attender_saved', i.patientId, `${i.name}: health ${i.canMedical ? 'on' : 'off'}, bills ${i.canPay ? 'on' : 'off'}`);
    if (i.id) {
      const a = await ctx.db.get('attenders', i.id);
      if (a?.patient_id !== i.patientId) fail('Not found', 'not_found', 404);
      // A new number means a new person, so the old pass stops working.
      return ctx.db.update('attenders', i.id, a!.phone === i.phone ? row : { ...row, pass_code: newId(8).toUpperCase() });
    }
    const current = await ctx.db.find('attenders', { patient_id: i.patientId, active: true });
    if (current.some(a => a.phone === i.phone)) fail('This number is already added');
    if (current.length >= 8) fail('You can add up to 8 people');
    return ctx.db.insert('attenders', { id: newId(), patient_id: i.patientId, ...row, pass_code: newId(8).toUpperCase(), created_at: ctx.now });
  }),
  'family.remove': action('user', z.object({ patientId: zId, id: zId }), async (ctx, i) => {
    await patientFor(ctx, i.patientId, 'manage');
    const a = await ctx.db.get('attenders', i.id);
    if (a?.patient_id !== i.patientId) fail('Not found', 'not_found', 404);
    await audit(ctx, 'attender_removed', i.patientId, a!.name);
    await ctx.db.update('attenders', i.id, { active: false });
    return {};
  }),
  'pass.check': action(['reception', 'nurse', 'support'], z.object({ code: zText(12) }), async (ctx, { code }) => {
    const [a] = await ctx.db.find('attenders', { pass_code: code.toUpperCase(), active: true });
    if (!a) return { ok: false };
    const [visit] = await ctx.db.find('visits', { patient_id: a.patient_id, kind: 'ipd', ended_at: null });
    const bed = await ctx.db.get('beds', visit?.bed_id);
    return visit ? { ok: true, name: a.name, relation: a.relation, bed: bed && `${bed.ward}, ${bed.number}` } : { ok: false };
  }),
};

export const checkBirth = (ctx: Ctx, dob: string | null | undefined) => { if (dob && (dob > dayOf(ctx.now) || dob < '1890-01-01')) fail('Check the date of birth'); };
export async function createPatient(ctx: Ctx, i: Row) {
  checkBirth(ctx, i.dob);
  // Five digits a month can come up twice, so a number that is taken is drawn again.
  let uhid: string; do uhid = 'H' + monthCode(ctx.now) + newCode(5); while ((await ctx.db.find('patients', { uhid }, { limit: 1 })).length);
  return ctx.db.insert('patients', { id: newId(), uhid, name: i.name, phone: i.phone, dob: i.dob ?? null, sex: i.sex ?? null, blood: i.blood ?? null, allergies: i.allergies ?? [], abha: i.abha ?? null, user_id: i.user_id ?? null, created_at: ctx.now });
}
const monthCode = (ms: number) => new Date(ms).toISOString().slice(2, 7).replace('-', '');
