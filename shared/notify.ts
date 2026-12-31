import { scanRole } from './journey';
import type { Ctx } from './kernel';
import type { Row, Table } from './schema';
import type { Store } from './store';
import type { Word } from './words';

type Write = { table: Table; made: boolean; row: Row; patch: Row };
const WATCHED: Table[] = ['tasks', 'steps', 'visits', 'orders', 'notes', 'claims', 'shares', 'requests', 'leaves', 'motions', 'payslips', 'trips'];

/** Passes every call on to the database and remembers the writes that somebody may need to hear about. */
export function watch(db: Store): { store: Store; writes: Write[] } {
  const writes: Write[] = [];
  return { writes, store: {
    get: (t, id) => db.get(t, id), find: (t, w, o) => db.find(t, w, o),
    async insert(t, r) { const row = await db.insert(t, r); if (WATCHED.includes(t)) writes.push({ table: t, made: true, row, patch: row }); return row; },
    async update(t, id, patch) { const row = await db.update(t, id, patch); if (WATCHED.includes(t)) writes.push({ table: t, made: false, row, patch }); return row; },
  } };
}

type Who = string | null | undefined;
type News = { to: Who[]; word: Word; vars?: Row; patientId?: string | null; path: string; urgent?: boolean };

/** The one place that decides who is told about what. Words never include health details, because they show on a locked screen. */
async function newsOf(ctx: Ctx, w: Write): Promise<News | News[] | null> {
  const { db } = ctx, { row, patch, made } = w, turned = (k: string, v: unknown) => !made && patch[k] === v;
  const staff = async (role: string) => { const all = (await db.find('users', { role, active: true })).map(u => u.id as string), on = new Set((await db.find('duty', { user_id: all, out_at: null })).map(d => d.user_id)); return on.size ? all.filter(id => on.has(id)) : all; };
  const family = async (patientId: string, needs?: 'can_medical' | 'can_pay') => {
    const p = await db.get('patients', patientId), near = (await db.find('attenders', { patient_id: patientId, active: true })).filter(a => !needs || a[needs]).map(a => a.phone);
    return [p?.user_id as Who, ...(near.length ? (await db.find('users', { phone: near })).map(u => u.id as string) : [])];
  };
  switch (w.table) {
    case 'tasks': {
      if (made) {
        const doctor = row.role !== 'doctor' ? null : row.order_id ? (await db.get('orders', row.order_id))?.ordered_by : row.visit_id ? (await db.get('visits', row.visit_id))?.doctor_id : null;
        return { to: doctor ? [doctor] : await staff(row.role), word: 'n_task', vars: { kind: row.kind, place: row.place }, path: 'tasks', urgent: row.urgent };
      }
      if (turned('status', 'taken') && row.patient_id && row.by_id && !(await db.get('users', row.by_id))?.role) return { to: [row.by_id], word: 'n_coming', vars: { kind: row.kind }, patientId: row.patient_id, path: 'help' };
      return null;
    }
    case 'steps': {
      if (!turned('status', 'active')) return null;
      const visit = await db.get('visits', row.visit_id);
      if (row.key === 'pay' && row.holder === 'family') return { to: await family(visit!.patient_id, 'can_pay'), word: 'n_pay', patientId: visit!.patient_id, path: 'bill' };
      if (row.key === 'leave') return { to: await family(visit!.patient_id), word: 'n_home', patientId: visit!.patient_id, path: 'home', urgent: true };
      return null;
    }
    case 'visits': {
      if (made || row.kind !== 'opd') return null;
      const told = { patientId: row.patient_id, path: 'home' };
      if (turned('status', 'with_doctor')) return { to: await family(row.patient_id), word: 'n_called', urgent: true, ...told };
      if (turned('status', 'cancelled')) return { to: await family(row.patient_id), word: 'n_cancelled', ...told };
      if (patch.token_no && patch.date) return { to: await family(row.patient_id), word: 'n_moved', vars: { day: row.date }, ...told };
      if (turned('status', 'after_doctor')) {
        const [next] = await db.find('visits', { doctor_id: row.doctor_id, date: row.date, status: 'arrived', kind: 'opd' }, { order: 'token_no', limit: 1 });
        return next ? { to: await family(next.patient_id), word: 'n_next', patientId: next.patient_id, path: 'home', urgent: true } : null;
      }
      return null;
    }
    case 'orders': {
      const scan = row.kind === 'scan', room = async () => staff(row.kind === 'medicine' ? 'pharmacy' : scan ? await scanRole(ctx) : 'lab'), patient = async () => ({ to: await family(row.patient_id, 'can_medical'), patientId: row.patient_id, path: 'care' });
      if (made) return row.status === 'open' ? { to: await room(), word: row.kind === 'medicine' ? 'n_order_pharmacy' : scan ? 'n_order_scan' : 'n_order_lab', path: 'orders', urgent: row.urgent } : null;
      if (turned('status', 'check')) return { to: (await db.find('users', { role: 'doctor', active: true })).filter(u => u.signs?.includes(row.kind)).map(u => u.id as string), word: 'n_check', path: 'results', urgent: row.urgent || row.critical };
      if (turned('status', 'done') && row.result) return [{ ...await patient(), word: 'n_report' }, { to: [row.ordered_by], word: 'n_result', path: 'results' }];
      if (patch.corrected_at) return [{ ...await patient(), word: 'n_corrected' }, { to: [row.ordered_by], word: 'n_corrected', path: 'results', urgent: true }];
      if (patch.back) return turned('status', 'open') ? { ...await patient(), word: 'n_sample_again' } : { to: await room(), word: 'n_back', path: 'orders' };
      return patch.plan_at ? { ...await patient(), word: 'n_scan_plan', vars: { at: patch.plan_at, place: row.plan_place } } : null;
    }
    case 'notes': {
      if (!made || !row.shared) return null;
      const visit = await db.get('visits', row.visit_id);
      return { to: await family(visit!.patient_id, 'can_medical'), word: 'n_note', patientId: visit!.patient_id, path: 'home' };
    }
    case 'claims': {
      const visit = await db.get('visits', row.visit_id), to = async () => ({ to: await family(visit!.patient_id, 'can_pay'), patientId: visit!.patient_id, path: 'home' });
      if (made) return null;
      if (patch.ask) return { ...await to(), word: 'n_papers', urgent: true };
      const policy = await db.get('policies', row.policy_id), vars = { place: policy?.policy_no }, company = (await db.get('insurers', policy?.insurer_id))?.connected ? (await db.find('users', { insurer_id: policy!.insurer_id, active: true })).map(u => u.id as string) : [];
      if (['pre_sent', 'final_sent'].includes(patch.stage)) return { to: company, word: 'n_claim_new', vars, path: 'company' };
      if (patch.reminded_at) return { to: company, word: 'n_claim_remind', vars, path: 'company' };
      if (row.log.at(-1)?.event === 'reply') return { to: company, word: 'n_claim_reply', vars, path: 'company' };
      // A connected company answers by itself, so the desk has to be told.
      const desk = ctx.user?.role === 'insurer' ? await staff('insurance') : [];
      if (patch.query) return { to: desk, word: 'n_claim_ask', vars, path: 'claims', urgent: true };
      if (patch.stage === 'settled' || patch.short_state === 'paid') return { to: desk.length ? [...desk, ...await staff('billing')] : [], word: 'n_claim_paid', vars, path: 'claims' };
      return ['pre_ok', 'final_ok', 'rejected'].includes(patch.stage) ? [{ ...await to(), word: 'n_insurer' }, { to: desk, word: 'n_insurer', vars, path: 'claims' }] : null;
    }
    case 'shares': {
      if (!made) return null;
      const visit = await db.get('visits', row.visit_id);
      return { to: (await db.find('users', { phone: row.phone })).map(u => u.id as string), word: 'n_share', patientId: visit!.patient_id, path: 'bill' };
    }
    case 'requests': {
      if (!made) return row.decided_by && patch.status ? { to: [row.by_id], word: patch.status === 'approved' ? 'n_yes' : 'n_no', path: row.kind === 'discount' ? 'bills' : row.kind === 'salaries' ? 'salaries' : 'spending' } : null;
      const limit = (await db.find('settings'))[0]?.approve_above, chairs = await staff('chairman'), top = row.kind === 'salaries' || (limit != null && row.amount > limit);
      return { to: top && chairs.length ? chairs : await staff('admin'), word: 'n_request', path: 'approvals' };
    }
    case 'leaves':
      if (made) return { to: row.status === 'asked' ? await staff('admin') : [], word: 'n_leave', vars: { x: (await db.get('users', row.user_id))?.name }, path: 'approvals' };
      return patch.status === 'approved' || patch.status === 'declined' ? { to: [row.user_id], word: patch.status === 'approved' ? 'n_yes' : 'n_no', path: 'work' } : null;
    case 'trips': {
      const p = await db.get('patients', row.patient_id), known = async () => [...new Set([row.by_id as Who, ...(p ? await family(p.id) : [])])], told = async () => ({ to: (await Promise.all((await known()).filter(x => !!x).map(async x => ((await db.get('users', x))?.role && x === row.by_id && p?.user_id !== x ? null : x)))), path: 'emergency', urgent: row.urgent as boolean });
      if (made) return row.away_id ? null : { to: await staff('reception'), word: row.urgent ? 'n_amb_ask' : 'n_amb_plan', vars: { place: row.code, ...(row.when_at ? { at: row.when_at } : {}) }, path: 'ambulance', urgent: row.urgent };
      if (row.away_id && patch.status === 'sent') return { ...await told(), word: 'n_amb_sent' };
      if (patch.driver_id) return [{ ...await told(), word: 'n_amb_sent' }, { to: [row.driver_id], word: 'n_trip', vars: { place: row.code }, path: 'trips', urgent: row.urgent }];
      if (patch.status === 'there' && row.way === 'in' && patch.there_at) return { ...await told(), word: 'n_amb_there' };
      if (patch.status === 'done' && patch.done_at) return { ...await told(), word: 'n_amb_done', urgent: false };
      if (turned('status', 'cancelled')) return [{ ...await told(), word: 'n_amb_off' }, { to: [row.driver_id], word: 'n_trip_off', vars: { place: row.code }, path: 'trips', urgent: true }, ...(row.away_id ? [] : [{ to: await staff('reception'), word: 'n_trip_off' as Word, vars: { place: row.code }, path: 'ambulance' }])];
      if (patch.ready_place && !row.away_id) return { to: [row.driver_id], word: 'n_ready', vars: { place: row.ready_place }, path: 'trips' };
      if (patch.bad) return [{ to: await staff('nurse'), word: 'n_amb_bad', vars: { place: row.code }, path: 'ambulance', urgent: true }, { to: await staff('doctor'), word: 'n_amb_bad', vars: { place: row.code }, path: 'ambulance', urgent: true }];
      return null;
    }
    case 'motions': return made ? { to: [...await staff('board'), ...await staff('chairman')], word: 'n_vote', path: 'votes' } : null;
    case 'payslips': return turned('status', 'paid') ? { to: [row.user_id], word: 'n_paid', vars: { month: row.month }, path: 'work' } : null;
  }
  return null;
}

export async function tell(ctx: Ctx, writes: Write[]) {
  const done = new Set<string>();
  for (const w of writes) {
    const news = await newsOf(ctx, w);
    // Nobody is told about what they have just done themselves, and nobody is told the same thing twice.
    for (const n of Array.isArray(news) ? news : [news]) for (const id of new Set(n?.to)) if (n && id && id !== ctx.user?.id) {
      const key = [id, n.word, n.patientId, JSON.stringify(n.vars ?? {})].join('|');
      if (done.has(key)) continue;
      done.add(key);
      await ctx.db.insert('notices', { id: crypto.randomUUID(), user_id: id, word: n.word, vars: n.vars ?? {}, patient_id: n.patientId ?? null, path: n.path, urgent: !!n.urgent, created_at: ctx.now });
    }
  }
}
