import { LATER } from './later';
import { tell, watch } from './notify';
import { z } from 'zod';
import type { Row, Table } from './schema';
import type { Database, Store } from './store';

export type Role = 'chairman' | 'board' | 'admin' | 'doctor' | 'nurse' | 'reception' | 'billing' | 'insurance' | 'pharmacy' | 'lab' | 'imaging' | 'driver' | 'support' | /** Someone at an insurance company, not on the hospital's staff. */ 'insurer';
export const ROLES: Role[] = ['chairman', 'board', 'admin', 'doctor', 'nurse', 'reception', 'billing', 'insurance', 'pharmacy', 'lab', 'imaging', 'driver', 'support'];

/** Things that differ between the server, the tests and the browser preview. */
export interface Services {
  hospital: string;
  demo: boolean;
  now(): number;
  sendCode(phone: string, code: string): Promise<void>;
  /** Null means online payments are not connected. */
  payments: null | { mode: 'test' | 'live'; createLink(p: { id: string; amount: number; name: string; phone: string; about: string }): Promise<{ gatewayId: string; url: string | null }> };
  /** The hospital's own Firebase project, as the apps need it. Missing means notifications stay inside the app. */
  push?: PushConfig | null;
  /** Other hospitals a patient can bring their record from, with a code that they get there. */
  others?: Others | null;
  /** Kept by every connected hospital. It lets them send each other emergency requests. */
  linkKey?: string | null;
}
export interface Others {
  list: { id: string; name: string }[]; open(id: string, code: string, by: string): Promise<unknown>;
  /** Emergencies: who has an ambulance free, and a request sent there. Missing when the hospitals share no key. */
  near?(): Promise<OtherNow[]>; send?(id: string, ask: Record<string, unknown>, now: number): Promise<{ ref: string }>; follow?(id: string, ref: string, now: number): Promise<Record<string, any>>; cancel?(id: string, ref: string): Promise<unknown>;
}
export interface OtherNow { id: string; name: string; phone?: string | null; address?: string | null; lat?: number | null; lng?: number | null; free?: number; icu?: number; quiet?: boolean }
export interface PushConfig { apiKey: string; projectId: string; messagingSenderId: string; webAppId: string | null; androidAppId: string | null; vapidKey: string | null }
export interface Ctx {
  db: Store; now: number; user: Row | null; token: string | null; services: Services;
  /** What the person is using, such as "Chrome on Windows". Only for the list of signed-in devices. */
  device?: string | null;
  /** Work with another company's server. It runs once, after the transaction is saved, so a retry never sends it twice and no database connection waits for it. What it returns is the answer. */
  after?(work: (database: Database) => Promise<unknown>): void;
}

export class AppError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); }
}
export const fail = (message: string, code = 'invalid', status = 400): never => { throw new AppError(code, message, status); };

type Who = 'public' | 'user' | Role[];
export interface Action<I extends z.ZodType = any, O = any> { who: Who; input: I; run(ctx: Ctx, input: z.infer<I>): Promise<O> }
export const action = <I extends z.ZodType, O>(who: Who, input: I, run: (ctx: Ctx, input: z.infer<I>) => Promise<O>): Action<I, O> => ({ who, input, run });

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
export const newId = (n = 16) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => ALPHABET[b % 32]).join('');
export const newCode = (digits = 6) => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10 ** digits).padStart(digits, '0');
export const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

const IST = 5.5 * 3_600_000;
export const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** Calendar day in India, whatever timezone the server runs in. */
export const dayOf = (ms: number) => new Date(ms + IST).toISOString().slice(0, 10);
export const atTime = (day: string, hhmm: string) => Date.parse(`${day}T${hhmm}:00Z`) - IST;

export const zId = z.string().min(1).max(40);
export const zPhone = z.string().transform(s => s.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '')).pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number'));
/** A day that exists, as YYYY-MM-DD. The 30th of February is refused. */
export const zDate = (message = 'Choose a date') => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, message).refine(d => { const t = Date.parse(d + 'T00:00:00Z'); return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d; }, 'This date does not exist');
/** A photo as base64. Its first bytes must be those of the picture type it claims to be, so no other kind of file can be stored. */
const PICTURE = { 'image/jpeg': /^\/9j\//, 'image/png': /^iVBORw0KGgo/, 'image/webp': /^UklGR.{7}RUJQ/ };
export const photo = { mime: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().max(4_000_000, 'This photo is too large').regex(/^[A-Za-z0-9+/]+={0,2}$/) };
export const realPhoto = (p: { mime: keyof typeof PICTURE; data: string }) => { if (!PICTURE[p.mime].test(p.data)) fail('This file is not a photo. Choose a JPEG, PNG or WebP picture'); };
export const zText = (max = 300) => z.string().trim().min(1).max(max);
export const zMoney = z.number().int().positive().max(10_000_000_000); // up to ₹10 crore, in paise

export const must = async (ctx: Ctx, t: Table, id: string | null | undefined): Promise<Row> =>
  (await ctx.db.get(t, id)) ?? fail('This record was not found', 'not_found', 404);

export const audit = (ctx: Ctx, name: string, patientId: string | null = null, detail: string | null = null) =>
  ctx.db.insert('audit', { id: newId(), at: ctx.now, user_id: ctx.user?.id ?? null, action: name, patient_id: patientId, detail });

export interface Access { journey: boolean; medical: boolean; bill: boolean; pay: boolean; manage: boolean; family: boolean }
const STAFF: Partial<Record<Role, Partial<Access>>> = {
  doctor: { journey: true, medical: true }, nurse: { journey: true, medical: true },
  reception: { journey: true, bill: true }, billing: { journey: true, bill: true }, insurance: { journey: true, bill: true },
};
const NONE: Access = { journey: false, medical: false, bill: false, pay: false, manage: false, family: false };

/** What this person may see for one patient, from their job, from being the patient, or from being an attender. */
export async function accessTo(ctx: Ctx, patient: Row): Promise<Access> {
  const u = ctx.user!;
  if (patient.user_id === u.id) return { journey: true, medical: true, bill: true, pay: true, manage: true, family: true };
  const [a] = await ctx.db.find('attenders', { patient_id: patient.id, phone: u.phone, active: true });
  const work = STAFF[u.role as Role] ?? {};
  return {
    ...NONE, ...work, family: !!a, journey: !!a || !!work.journey,
    medical: !!work.medical || !!a?.can_medical, bill: !!work.bill || !!a?.can_pay, pay: !!a?.can_pay,
  };
}
export async function patientFor(ctx: Ctx, patientId: string, need: keyof Access) {
  const patient = await must(ctx, 'patients', patientId);
  const access = await accessTo(ctx, patient);
  if (!access[need]) fail('You do not have permission to see this', 'forbidden', 403);
  return { patient, access };
}
export async function visitFor(ctx: Ctx, visitId: string, need: keyof Access) {
  const visit = await must(ctx, 'visits', visitId);
  return { visit, ...(await patientFor(ctx, visit.patient_id, need)) };
}
export const isStaff = (ctx: Ctx) => !!ctx.user?.role;

export type Actions = Record<string, Action>;

/** The parts of the app a hospital can switch on or off, so a clinic is not shown wards it does not have. */
export const PARTS = ['wards', 'insurance', 'pharmacy', 'lab', 'theatre', 'blood', 'ambulance'] as const;
export type Part = typeof PARTS[number];
export async function hospitalOf(ctx: Ctx): Promise<Row> {
  const [s] = await ctx.db.find('settings');
  return s ?? { id: null, name: ctx.services.hospital, kind: 'hospital', phone: null, address: null, parts: [...PARTS], departments: [], theatres: [], approve_above: null, done_at: null, pay_rules: null, lat: null, lng: null, amb_km: 10 };
}
export const uses = async (ctx: Ctx, part: Part) => ((await hospitalOf(ctx)).parts as string[]).includes(part);
export const needs = async (ctx: Ctx, part: Part) => { if (!await uses(ctx, part)) fail('This part is switched off for your hospital. An administrator can switch it on in Setup', 'part_off'); };

/** `key` makes a repeated send count once. `at` is when it really happened, at most a day ago. */
export interface Later { key: string; at: number }

/** The single entry point for every request: identify, authorise, validate, then run in one transaction. */
export async function dispatch(database: Database, services: Services, actions: Actions, name: string, input: unknown, token: string | null, later?: Later, device: string | null = null) {
  const a = Object.hasOwn(actions, name) ? actions[name] : fail('Unknown request', 'not_found', 404);
  const parsed = a.input.safeParse(input ?? {});
  if (!parsed.success) fail(parsed.error.issues[0].message.startsWith('Invalid') ? `Check the ${parsed.error.issues[0].path.join(' ') || 'details'} and try again` : parsed.error.issues[0].message);
  const tokenHash = token ? await sha(token) : null;
  let after: ((database: Database) => Promise<unknown>) | null = null;
  const out = await database.tx(async db => {
    after = null;
    let now = services.now();
    const session = await db.get('sessions', tokenHash);
    let user = session && session.expires_at > now ? await db.get('users', session.user_id) : null;
    if (user && !user.active) user = null;
    if (a.who !== 'public' && !user) fail('Please sign in again', 'signed_out', 401);
    if (Array.isArray(a.who) && !a.who.includes(user!.role)) fail('Your account does not have access to this', 'forbidden', 403);
    // Everything an action writes is noted, so the right people are told in the same transaction.
    const run = async () => { const { store, writes } = watch(db), ctx: Ctx = { db: store, now, user, token: tokenHash, services, device, after: work => { after = work; } }, out = await a.run(ctx, parsed.data); await tell({ ...ctx, db }, writes); return out; };
    // Noted now and then, not at every request, for the list of signed-in devices.
    if (user && session && now - (session.seen_at ?? session.created_at) > 15 * MIN) await db.update('sessions', session.id, { seen_at: now });
    if (!later || !LATER.includes(name) || !user) return run();
    const key = await sha(user.id + later.key), seen = await db.get('once', key);
    if (seen) return seen.result ?? {};
    if (later.at < now - DAY) fail('This was saved more than a day ago, so it was not sent. Enter it again if it is still needed', 'too_late');
    const sent = now; now = Math.min(now, later.at);
    const out = await run();
    await db.insert('once', { id: key, user_id: user.id, result: out ?? {}, created_at: sent });
    return out;
  });
  const work = after as ((database: Database) => Promise<unknown>) | null;
  return work ? work(database) : out;
}
