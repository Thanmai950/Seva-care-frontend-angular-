import { z } from 'zod';
import { action, audit, DAY, fail, hospitalOf, must, needs, newCode, newId, patientFor, visitFor, zId, zText, type Ctx, type Role } from '../kernel';
import { addCharge, advance, scanRole } from '../journey';
import type { Row } from '../schema';
import { formOf, isCritical, judge, lineOf, questionsFor, type Value } from '../tests';
import { reportPage } from '../pages';
import { summary } from './clinical';
import { openTask } from './desk';

/**
 * Blood tests, X-rays and scans, from the doctor's order to the patient's phone.
 * open: ordered. taken: the sample is in the lab, or the scan is being done. check: waiting for a doctor to sign. done: the patient can see it.
 */
const ROOMS: Role[] = ['lab', 'imaging'];
const yearsAt = (now: number, dob: string | null) => (dob ? Math.floor((now - Date.parse(dob)) / 31_557_600_000) : null);
export const signersFor = async (ctx: Pick<Ctx, 'db'>, kind: string) => (await ctx.db.find('users', { role: 'doctor', active: true })).filter(u => u.signs?.includes(kind));
const mySide = async (ctx: Ctx, kind: string) => kind === 'lab' ? ctx.user!.role === 'lab' : ctx.user!.role === await scanRole(ctx);

/** An order this person works on, at a stage where the step makes sense. */
async function work(ctx: Ctx, id: string, status: string[], why: string): Promise<Row> {
  await needs(ctx, 'lab');
  const o = await must(ctx, 'orders', id);
  if (o.kind === 'medicine') fail('This is not a test');
  if (!await mySide(ctx, o.kind)) fail(o.kind === 'scan' ? 'The X-ray and scan room does this' : 'The lab does this', 'forbidden', 403);
  if (!status.includes(o.status)) fail(o.status === 'cancelled' ? 'The doctor cancelled this' : why);
  return o;
}
async function signing(ctx: Ctx, id: string, status: string, why: string): Promise<Row> {
  await needs(ctx, 'lab');
  const o = await must(ctx, 'orders', id);
  if (o.kind === 'medicine' || !ctx.user!.signs?.includes(o.kind)) fail('Only a doctor who signs these reports can do this', 'forbidden', 403);
  if (o.status !== status) fail(why);
  return o;
}
const placeOf = async (ctx: Ctx, o: Row) => { const v = await ctx.db.get('visits', o.visit_id), bed = await ctx.db.get('beds', v?.bed_id); return v?.kind === 'ipd' && !v.ended_at && bed ? `${bed.ward}, ${bed.number}` : null; };
/** A label the lab can write on the tube by hand and read out over the phone. */
async function newSample(ctx: Ctx): Promise<string> { for (;;) { const no = 'S' + newCode(5); if (!(await ctx.db.find('orders', { sample_no: no, status: ['taken', 'check'] }, { limit: 1 })).length) return no; } }

/** A dangerous value cannot wait for a signature, so the doctor who asked is told at once. */
async function warn(ctx: Ctx, o: Row) {
  if ((await ctx.db.find('tasks', { order_id: o.id, kind: 'result_alert', status: ['open', 'taken'] })).length) return;
  await openTask(ctx, { patient_id: o.patient_id, visit_id: o.visit_id, order_id: o.id, kind: 'result_alert', note: o.name, place: (await placeOf(ctx, o)) ?? 'Outpatient', role: 'doctor', urgent: true, limit_min: 10 });
}
/** The work is finished: it goes on the bill, then to a doctor who signs, or straight to the patient where nobody does. */
async function submit(ctx: Ctx, o: Row, patch: Row) {
  const check = (await signersFor(ctx, o.kind)).length > 0;
  if (!o.charged) await addCharge(ctx, o.visit_id, o.code);
  const now = await ctx.db.update('orders', o.id, { ...patch, charged: true, back: null, entered_at: ctx.now, entered_by: ctx.user!.id, status: check ? 'check' : 'done', ...(check ? {} : { done_at: ctx.now }) });
  if (now.critical || (!check && now.flagged)) await warn(ctx, now);
  await audit(ctx, check ? 'report_entered' : 'report_ready', o.patient_id, o.name);
  await advance(ctx, o.visit_id);
  return { status: now.status as string };
}

const zValues = z.array(z.object({ key: z.string().max(40), value: z.string().trim().max(40) })).max(40);
async function valuesFor(ctx: Ctx, o: Row, list: z.infer<typeof zValues>): Promise<Value[]> {
  const form = formOf(await ctx.db.get('tariff', o.code)), p = await must(ctx, 'patients', o.patient_id);
  return form.measures.flatMap(m => { const x = list.find(v => v.key === m.key)?.value; return x ? [judge(m, x, p.sex)] : []; });
}
const labPatch = (vals: Value[], comment: string | undefined, plain: string | undefined, text?: string) => ({ vals: vals.length ? vals : null, result: [vals.length ? lineOf(vals) : text, comment].filter(Boolean).join('. '), report: comment ? { comment } : null, plain: plain || null, flagged: vals.some(v => v.flag), critical: vals.some(isCritical) });
const zScan = { findings: zText(4000), conclusion: zText(1000), plain: z.string().trim().max(500).optional(), flagged: z.boolean(), critical: z.boolean().optional() };
const scanPatch = (i: { findings: string; conclusion: string; plain?: string; flagged: boolean; critical?: boolean }) => ({ report: { findings: i.findings, conclusion: i.conclusion }, result: i.conclusion, plain: i.plain || null, flagged: i.flagged || !!i.critical, critical: !!i.critical });
/** What a corrected report said before. It is kept for good. */
const kept = (o: Row, ctx: Ctx, reason: string) => [...o.versions, { at: o.corrected_at ?? o.done_at, by: o.signed_by ?? o.entered_by, result: o.result, plain: o.plain, vals: o.vals, report: o.report, reason, changed_at: ctx.now, changed_by: ctx.user!.id }];

const picturesOf = async (ctx: Ctx, orderId: string) => (await ctx.db.find('pictures', { order_id: orderId, active: true }, { order: 'created_at' })).map(p => ({ id: p.id as string, note: p.note as string | null }));
/** One line in a list of work, with what the person needs to do it. */
async function lineFor(ctx: Ctx, o: Row): Promise<Row> {
  const v = await summary(ctx, await must(ctx, 'visits', o.visit_id)), form = formOf(await ctx.db.get('tariff', o.code)), { vals: _v, versions: _w, ...rest } = o;
  return { ...rest, form, patient: v.patient, bed: v.kind === 'ipd' ? v.bed : null, doctor: (await ctx.db.get('users', o.ordered_by))?.name ?? null, years: yearsAt(ctx.now, v.patient.dob), questions: o.kind === 'scan' ? questionsFor(form.machine, v.patient.sex, yearsAt(ctx.now, v.patient.dob)) : [], pictures: o.kind === 'scan' ? (await picturesOf(ctx, o.id)).length : 0 };
}

/** Who may open a report: people who see this patient's health record, and the room that made it. */
async function open(ctx: Ctx, id: string) {
  const o = await must(ctx, 'orders', id);
  if (o.kind === 'medicine') fail('This is not a test');
  const room = ROOMS.includes(ctx.user!.role as Role) && await mySide(ctx, o.kind);
  const { patient } = room ? { patient: await must(ctx, 'patients', o.patient_id) } : await patientFor(ctx, o.patient_id, 'medical');
  // The family sees a result only once it is signed. Until then they see how far it is.
  const staff = room || (['doctor', 'nurse'].includes(ctx.user!.role) && patient.user_id !== ctx.user!.id);
  return { o, patient, staff, ready: o.status === 'done', shown: staff || o.status === 'done' };
}
async function reportOf(ctx: Ctx, id: string) {
  const { o, patient: p, staff, ready, shown } = await open(ctx, id), h = await hospitalOf(ctx), t = await ctx.db.get('tariff', o.code), form = formOf(t);
  const person = async (x: string | null) => { const u = await ctx.db.get('users', x); return u ? { name: u.name as string, title: u.title as string | null } : null; };
  const before = o.vals && shown ? (await ctx.db.find('orders', { patient_id: p.id, kind: 'lab', status: 'done' }, { order: 'done_at' })).filter(x => x.id !== o.id && x.vals && x.done_at < (o.done_at ?? ctx.now)) : [];
  const vals = (shown ? o.vals ?? [] : []).map((v: Value) => ({ ...v, past: before.flatMap(x => (x.vals as Value[]).filter(y => y.key === v.key && y.num != null && y.unit === v.unit).map(y => ({ at: x.done_at as number, num: y.num! }))).slice(-6) })) as (Value & { past: { at: number; num: number }[] })[];
  if (staff && !(await ctx.db.find('audit', { user_id: ctx.user!.id, patient_id: p.id, action: 'report_opened' }, { since: ['at', ctx.now - 1_800_000], limit: 1 })).length) await audit(ctx, 'report_opened', p.id, o.name);
  return {
    now: ctx.now, id: o.id as string, visitId: o.visit_id as string, kind: o.kind as 'lab' | 'scan', name: o.name as string, status: o.status as string, ready, outside: !!o.details.outside, urgent: o.urgent as boolean, reason: o.reason as string | null, back: staff ? o.back as string | null : null,
    patient: { id: p.id as string, name: p.name as string, uhid: p.uhid as string, dob: p.dob as string | null, sex: p.sex as string | null }, child: (yearsAt(ctx.now, p.dob) ?? 30) < 18, hospital: { name: h.name as string, address: h.address as string | null, phone: h.phone as string | null },
    form, sampleNo: o.sample_no as string | null, planAt: o.plan_at as number | null, planPlace: o.plan_place as string | null, safety: (staff ? o.safety ?? null : null) as Row | null,
    vals, report: (shown ? o.report ?? null : null) as Row | null, result: (shown ? o.result : null) as string | null, plain: (shown ? o.plain : null) as string | null, flagged: shown && !!o.flagged, critical: shown && !!o.critical,
    pictures: shown ? await picturesOf(ctx, o.id) : [], at: { ordered: o.created_at as number, taken: o.taken_at as number | null, entered: o.entered_at as number | null, done: o.done_at as number | null, corrected: o.corrected_at as number | null },
    orderedBy: await person(o.ordered_by), enteredBy: await person(o.entered_by), signedBy: await person(o.signed_by), seenBy: staff ? await person(o.seen_by) : null, seenAt: staff ? o.seen_at as number | null : null,
    versions: shown ? await Promise.all((o.versions as Row[]).map(async v => ({ at: v.at as number, result: v.result as string, reason: v.reason as string, changedAt: v.changed_at as number, by: (await person(v.changed_by))?.name ?? null }))) : [],
    canSign: !!ctx.user!.signs?.includes(o.kind) && o.status === 'check', canCorrect: o.status === 'done' && !o.details.outside && (!!ctx.user!.signs?.includes(o.kind) || (staff && ROOMS.includes(ctx.user!.role as Role) && !(await signersFor(ctx, o.kind)).length)),
    canSee: ctx.user!.role === 'doctor' && staff && !o.seen_at && !!o.entered_at && !(o.status === 'check' && !o.critical),
  };
}
export type Report = Awaited<ReturnType<typeof reportOf>>;
const zPicture = z.object({ orderId: zId, mime: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().max(4_000_000, 'This picture is too large').regex(/^[A-Za-z0-9+/=]+$/), note: z.string().trim().max(80).optional() });

export const reports = {
  /** Everything waiting in the lab, or in the X-ray and scan room. */
  'tests.list': action(ROOMS, z.object({}), async ctx => {
    await needs(ctx, 'lab');
    const kind = ctx.user!.role === 'imaging' ? ['scan'] : await scanRole(ctx) === 'lab' ? ['lab', 'scan'] : ['lab'];
    const live = await ctx.db.find('orders', { kind, status: ['open', 'taken', 'check'] }, { order: 'created_at' }), done = await ctx.db.find('orders', { kind, status: 'done' }, { order: 'done_at', desc: true, limit: 15 });
    return { now: ctx.now, kinds: kind, checked: Object.fromEntries(await Promise.all(kind.map(async k => [k, (await signersFor(ctx, k)).length > 0]))) as Record<string, boolean>, orders: await Promise.all([...live.sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.created_at - b.created_at), ...done.filter(o => !o.details.outside)].map(o => lineFor(ctx, o))) };
  }),
  /** Blood and urine the ward collects at the bedside. */
  'samples.list': action(['nurse'], z.object({}), async ctx => {
    const rows = await ctx.db.find('orders', { kind: 'lab', status: 'open' }, { order: 'created_at' }), out: Row[] = [];
    for (const o of rows) if ((await ctx.db.get('visits', o.visit_id))?.kind === 'ipd') out.push(await lineFor(ctx, o));
    return { now: ctx.now, samples: out.sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.created_at - b.created_at) };
  }),
  'order.take': action(['lab', 'imaging', 'nurse'], z.object({ id: zId }), async (ctx, { id }) => {
    const o = await must(ctx, 'orders', id);
    if (ctx.user!.role === 'nurse') { await needs(ctx, 'lab'); if (o.kind !== 'lab' || (await must(ctx, 'visits', o.visit_id)).kind !== 'ipd') fail('The lab takes this sample'); }
    else if (!await mySide(ctx, o.kind)) fail(o.kind === 'scan' ? 'The X-ray and scan room does this' : 'The lab does this', 'forbidden', 403);
    if (o.kind === 'medicine' || o.status !== 'open') fail(o.status === 'cancelled' ? 'The doctor cancelled this' : 'This test is already in progress');
    // Phones that ask the safety questions use scan.start. An older one must not skip them.
    if (o.kind === 'scan') { const p = await must(ctx, 'patients', o.patient_id); if (questionsFor(formOf(await ctx.db.get('tariff', o.code)).machine, p.sex, yearsAt(ctx.now, p.dob)).length) fail('Update the app first. It asks the safety questions for this scan'); }
    return ctx.db.update('orders', id, { status: 'taken', taken_at: ctx.now, taken_by: ctx.user!.id, back: null, ...(o.kind === 'lab' ? { sample_no: await newSample(ctx) } : {}) });
  }),
  /** The sample cannot be used, so it is taken again. */
  'test.reject': action(['lab'], z.object({ id: zId, reason: zText(200) }), async (ctx, { id, reason }) => {
    const o = await work(ctx, id, ['taken'], 'There is no sample to refuse');
    if (o.kind !== 'lab') fail('This is not a sample');
    await ctx.db.update('orders', id, { status: 'open', back: reason, sample_no: null, taken_at: null, taken_by: null });
    const place = await placeOf(ctx, o);
    if (place) await openTask(ctx, { patient_id: o.patient_id, visit_id: o.visit_id, order_id: o.id, kind: 'sample_again', note: `${o.name}. ${reason}`, place, role: 'nurse', urgent: o.urgent, limit_min: 20 });
    await audit(ctx, 'sample_refused', o.patient_id, `${o.name}: ${reason}`);
    return {};
  }),
  /** Values are judged against the usual range by the server. A dangerous one has to be confirmed, because it may be a slip of the finger. */
  'test.enter': action(['lab'], z.object({ id: zId, values: zValues, text: z.string().trim().max(1500).optional(), comment: z.string().trim().max(500).optional(), plain: z.string().trim().max(500).optional(), flagged: z.boolean().optional(), sure: z.boolean().optional() }), async (ctx, i) => {
    const o = await work(ctx, i.id, ['taken', 'check'], 'Collect the sample first');
    if (o.kind !== 'lab') fail('Add the pictures instead');
    const vals = await valuesFor(ctx, o, i.values);
    if (!vals.length && !i.text) fail('Enter at least one value');
    const danger = vals.filter(isCritical);
    if (danger.length && !i.sure) return { danger: danger.map(v => `${v.name} ${v.value} ${v.unit}`.trim()), status: null };
    const patch = labPatch(vals, i.comment, i.plain, i.text);
    return { danger: null, ...await submit(ctx, o, { ...patch, flagged: patch.flagged || !!i.flagged }) };
  }),
  /** What phones from before values and pictures still send. */
  'order.result': action(ROOMS, z.object({ id: zId, result: zText(1500), plain: z.string().trim().max(500).optional(), flagged: z.boolean() }), async (ctx, i) => {
    const o = await work(ctx, i.id, ['taken'], 'Collect the sample first');
    await submit(ctx, o, { result: i.result, plain: i.plain || null, flagged: i.flagged, ...(o.kind === 'scan' ? { report: { findings: i.result, conclusion: i.result } } : {}) });
    return {};
  }),

  'scan.plan': action(ROOMS, z.object({ id: zId, at: z.number().int(), place: zText(80), bring: z.boolean().optional() }), async (ctx, i) => {
    const o = await work(ctx, i.id, ['open'], 'This scan has already started');
    if (o.kind !== 'scan') fail('Only a scan gets a time');
    if (i.at < ctx.now - 10 * 60_000 || i.at > ctx.now + 60 * DAY) fail('Choose a time in the next 60 days');
    await ctx.db.update('orders', o.id, { plan_at: i.at, plan_place: i.place });
    const from = await placeOf(ctx, o);
    // Ward support brings the patient ten minutes before.
    if (i.bring && from && !(await ctx.db.find('tasks', { order_id: o.id, kind: 'wheelchair', status: ['open', 'taken'] })).length) await openTask(ctx, { patient_id: o.patient_id, visit_id: o.visit_id, order_id: o.id, kind: 'wheelchair', note: `To ${i.place}`, place: from, role: 'support', urgent: o.urgent, limit_min: Math.max(10, Math.round((i.at - ctx.now) / 60_000) - 10) });
    return {};
  }),
  'scan.start': action(ROOMS, z.object({ id: zId, answers: z.record(z.string().max(40), z.enum(['no', 'yes'])).default({}), agreed: z.array(z.string().max(40)).max(10).default([]) }), async (ctx, i) => {
    const o = await work(ctx, i.id, ['open'], 'This scan has already started');
    if (o.kind !== 'scan') fail('This is not a scan');
    const p = await must(ctx, 'patients', o.patient_id);
    for (const q of questionsFor(formOf(await ctx.db.get('tariff', o.code)).machine, p.sex, yearsAt(ctx.now, p.dob))) {
      if (!i.answers[q.key]) fail(`Answer first: ${q.text}`);
      if (i.answers[q.key] === 'yes' && !i.agreed.includes(q.key)) fail(`Confirm first: ${q.then}`);
    }
    await ctx.db.update('orders', o.id, { status: 'taken', taken_at: ctx.now, taken_by: ctx.user!.id, back: null, safety: { answers: i.answers, agreed: i.agreed } });
    return {};
  }),
  'picture.add': action(ROOMS, zPicture, async (ctx, i) => {
    const o = await work(ctx, i.orderId, ['taken'], 'Start the scan first');
    if (o.kind !== 'scan') fail('Pictures belong to a scan');
    if ((await picturesOf(ctx, o.id)).length >= 12) fail('There are already 12 pictures. Remove one first');
    const p = await ctx.db.insert('pictures', { id: newId(), order_id: o.id, patient_id: o.patient_id, note: i.note || null, by_id: ctx.user!.id, created_at: ctx.now });
    await ctx.db.insert('picture_data', { id: p.id, mime: i.mime, data: i.data });
    return { id: p.id as string };
  }),
  'picture.remove': action(ROOMS, z.object({ id: zId }), async (ctx, { id }) => {
    const p = await must(ctx, 'pictures', id), o = await work(ctx, p.order_id, ['taken'], 'The report is already with the doctor');
    await ctx.db.update('pictures', id, { active: false });
    await audit(ctx, 'picture_removed', o.patient_id, o.name);
    return {};
  }),
  'picture.get': action('user', z.object({ id: zId }), async (ctx, { id }) => {
    const p = await must(ctx, 'pictures', id), { shown } = await open(ctx, p.order_id);
    if (!shown || !p.active) fail('This picture is not ready yet');
    const d = await must(ctx, 'picture_data', id);
    return { mime: d.mime as string, data: d.data as string, note: p.note as string | null };
  }),
  /** The scan is done. The radiologist writes the report, or the technician does where there is none. */
  'scan.send': action(ROOMS, z.object({ id: zId, note: z.string().trim().max(500).optional(), critical: z.boolean().optional(), report: z.object(zScan).optional() }), async (ctx, i) => {
    const o = await work(ctx, i.id, ['taken'], 'Start the scan first');
    if (o.kind !== 'scan') fail('This is not a scan');
    if (!(await signersFor(ctx, 'scan')).length) { if (!i.report) fail('Write what the scan shows'); return submit(ctx, o, scanPatch(i.report!)); }
    if (!(await picturesOf(ctx, o.id)).length) fail('Add at least one picture for the radiologist');
    return submit(ctx, o, { report: i.note ? { note: i.note } : null, critical: !!i.critical, flagged: !!i.critical });
  }),

  /** A doctor's page: reports to sign, new results for their patients, and what is still being done. */
  'reports.mine': action(['doctor'], z.object({}), async ctx => {
    const signs = (ctx.user!.signs ?? []) as string[], mine = await ctx.db.find('orders', { ordered_by: ctx.user!.id, kind: ['lab', 'scan'] }, { since: ['created_at', ctx.now - 90 * DAY], order: 'created_at' });
    const lines = (list: Row[]) => Promise.all(list.map(o => lineFor(ctx, o)));
    return {
      now: ctx.now, signs, toSign: signs.length ? await lines((await ctx.db.find('orders', { kind: signs, status: 'check' }, { order: 'entered_at' })).sort((a, b) => Number(b.critical) - Number(a.critical) || Number(b.urgent) - Number(a.urgent) || a.entered_at - b.entered_at)) : [],
      fresh: await lines(mine.filter(o => !o.seen_at && !o.details.outside && (o.status === 'done' ? o.done_at > ctx.now - 30 * DAY : o.critical)).sort((a, b) => Number(b.critical) - Number(a.critical) || Number(b.flagged) - Number(a.flagged) || (b.done_at ?? b.entered_at) - (a.done_at ?? a.entered_at))),
      waiting: await lines(mine.filter(o => ['open', 'taken'].includes(o.status) || (o.status === 'check' && !o.critical))),
    };
  }),
  'report.get': action('user', z.object({ id: zId }), (ctx, { id }) => reportOf(ctx, id)),
  'report.page': action('user', z.object({ id: zId }), async (ctx, { id }) => {
    const r = await reportOf(ctx, id);
    if (!r.ready || !r.result) fail('This report is not ready yet');
    const pictures: Row[] = []; for (const p of r.pictures.slice(0, 4)) pictures.push(await must(ctx, 'picture_data', p.id));
    return { title: r.name, html: reportPage(r, pictures) };
  }),
  'report.sign': action(['doctor'], z.object({ id: zId, comment: z.string().trim().max(500).optional(), plain: z.string().trim().max(500).optional(), scan: z.object(zScan).optional() }), async (ctx, i) => {
    const o = await signing(ctx, i.id, 'check', 'This report is not waiting for a signature');
    if (o.kind === 'scan' && !i.scan) fail('Write the findings and the conclusion first');
    const patch = o.kind === 'scan' ? scanPatch(i.scan!) : o.vals ? { ...labPatch(o.vals, i.comment, i.plain || o.plain), flagged: o.flagged } : { plain: i.plain || o.plain, result: [o.result, i.comment].filter(Boolean).join('. ') };
    const r = await ctx.db.update('orders', o.id, { ...patch, status: 'done', done_at: ctx.now, signed_by: ctx.user!.id });
    if ((r.critical || r.flagged) && !r.seen_at) await warn(ctx, r);
    await audit(ctx, 'report_signed', o.patient_id, o.name);
    await advance(ctx, o.visit_id);
    return {};
  }),
  'report.back': action(['doctor'], z.object({ id: zId, reason: zText(300) }), async (ctx, { id, reason }) => {
    const o = await signing(ctx, id, 'check', 'This report is not waiting for a signature');
    await ctx.db.update('orders', id, { status: 'taken', back: reason });
    await audit(ctx, 'report_sent_back', o.patient_id, `${o.name}: ${reason}`);
    return {};
  }),
  /** A signed report is never changed in silence. The old one stays readable, and the doctor and the patient are told. */
  'report.correct': action(['doctor', ...ROOMS], z.object({ id: zId, reason: zText(300), values: zValues.optional(), comment: z.string().trim().max(500).optional(), plain: z.string().trim().max(500).optional(), scan: z.object(zScan).optional() }), async (ctx, i) => {
    const { canCorrect } = await reportOf(ctx, i.id), o = await must(ctx, 'orders', i.id);
    if (!canCorrect) fail('Only the person who signs these reports can correct one', 'forbidden', 403);
    if (o.kind === 'scan' ? !i.scan : !i.values && o.vals) fail('Enter the corrected report');
    const patch = o.kind === 'scan' ? scanPatch(i.scan!) : o.vals ? labPatch(await valuesFor(ctx, o, i.values!), i.comment, i.plain) : { result: i.comment || o.result, plain: i.plain || null };
    if (!patch.result) fail('Enter at least one value');
    const r = await ctx.db.update('orders', o.id, { ...patch, versions: kept(o, ctx, i.reason), corrected_at: ctx.now, signed_by: ctx.user!.role === 'doctor' ? ctx.user!.id : null, seen_at: null, seen_by: null });
    if (r.critical || r.flagged) await warn(ctx, r);
    await audit(ctx, 'report_corrected', o.patient_id, `${o.name}: ${i.reason}`);
    return {};
  }),
  /** The doctor has read it and takes it from here. */
  'report.seen': action(['doctor'], z.object({ id: zId }), async (ctx, { id }) => {
    const o = await must(ctx, 'orders', id);
    await visitFor(ctx, o.visit_id, 'medical');
    if (o.kind === 'medicine' || !o.entered_at || (o.status !== 'done' && !o.critical)) fail('This report is not ready yet');
    if (!o.seen_at) await ctx.db.update('orders', id, { seen_at: ctx.now, seen_by: ctx.user!.id });
    for (const t of await ctx.db.find('tasks', { order_id: id, kind: 'result_alert', status: ['open', 'taken'] })) await ctx.db.update('tasks', t.id, { status: 'done', taken_by: t.taken_by ?? ctx.user!.id, taken_at: t.taken_at ?? ctx.now, done_at: ctx.now });
    await audit(ctx, 'report_seen', o.patient_id, o.name);
    return {};
  }),

  /** What each test measures and its usual ranges. The hospital's own lab knows its machines best. */
  'forms.list': action(['admin', ...ROOMS], z.object({}), async ctx => (await ctx.db.find('tariff', { category: ['lab', 'scan'], active: true }, { order: 'label' })).map(t => ({ id: t.id as string, label: t.label as string, category: t.category as 'lab' | 'scan', price: t.price as number, form: formOf(t) }))),
  'form.save': action(['admin', 'lab'], z.object({ id: zId, sample: z.string().trim().max(40).nullable(), prep: z.enum(['none', 'fasting', 'full_bladder', 'no_metal']), measures: z.array(z.object({
    key: z.string().trim().max(40).optional(), name: zText(60), unit: z.string().trim().max(20), low: z.number().nullable(), high: z.number().nullable(), female: z.tuple([z.number().nullable(), z.number().nullable()]).optional(), critLow: z.number().nullable().optional(), critHigh: z.number().nullable().optional(), usual: z.string().trim().max(40).optional(),
  })).max(40) }), async (ctx, i) => {
    const t = await must(ctx, 'tariff', i.id);
    if (t.category !== 'lab') fail('Only lab tests have ranges');
    for (const m of i.measures) {
      if (m.low != null && m.high != null && m.low >= m.high) fail(`${m.name}: the lower end must be below the upper end`);
      if ((m.critLow != null && m.low != null && m.critLow > m.low) || (m.critHigh != null && m.high != null && m.critHigh < m.high)) fail(`${m.name}: a dangerous value must be outside the usual range`);
    }
    const measures = i.measures.map(m => ({ ...m, key: m.key || m.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40) || newId(6) }));
    if (new Set(measures.map(m => m.key)).size !== measures.length) fail('Two measures have the same name');
    await ctx.db.update('tariff', t.id, { form: { sample: i.sample || null, prep: i.prep, measures, machine: null } });
    await audit(ctx, 'ranges_changed', null, t.label);
    return {};
  }),
};
