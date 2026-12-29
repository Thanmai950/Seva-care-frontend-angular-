import type { Row } from './schema';

/**
 * Works out who pays what. All money is in paise.
 *
 * Room rent above the policy's daily limit also reduces the insurer's share of the charges that
 * rise with the room (nursing, doctor visits, procedures). Medicines, tests and implants are not
 * reduced, and neither are days in ICU.
 */
export const ROOM_LINKED = ['room', 'nursing', 'doctor', 'procedure'];
const DAY = 86_400_000;

export type Why = 'covered' | 'no_policy' | 'room_cap' | 'room_linked' | 'not_covered' | 'discount';
export type Line = { id: string; label: string; category: string; qty: number; amount: number; insurer: number; you: number; why: Why; at: number };
export type Bill = {
  lines: Line[]; total: number; expected: number; copay: number; overLimit: number;
  insurer: number; insurerStatus: 'none' | 'estimate' | 'confirmed' | 'rejected'; cut: number;
  you: number; paid: number; due: number;
};

const ratioFor = (stay: Row | undefined, policy: Row | null) =>
  !policy?.room_cap || !stay || ['icu', 'nicu'].includes(stay.category) || stay.rate <= policy.room_cap ? 1 : policy.room_cap / stay.rate;

export const daysBetween = (from: number, to: number) => Math.max(1, Math.ceil((to - from) / DAY));

/** One entry for each day of a stay, with the room the patient was in at the start of that day. */
export function roomDays(all: Row[], now: number): { at: number; stay: Row }[] {
  if (!all.length) return [];
  const stays = [...all].sort((a, b) => a.from_at - b.from_at), start = stays[0].from_at, end = stays[stays.length - 1].to_at ?? now;
  return Array.from({ length: daysBetween(start, end) }, (_, d) => { const at = start + d * DAY; return { at, stay: stays.filter(s => s.from_at <= at).pop() ?? stays[0] }; });
}

export function computeBill(i: { charges: Row[]; stays: Row[]; policy: Row | null; claim: Row | null; payments: Row[]; now: number }): Bill {
  const { policy, claim } = i;
  const stays = [...i.stays].sort((a, b) => a.from_at - b.from_at);
  const stayAt = (t: number) => stays.filter(s => s.from_at <= t).pop() ?? stays[0];
  const lines: Line[] = [];

  if (stays.length) {
    const perStay = new Map<Row, number>();
    for (const { stay } of roomDays(stays, i.now)) perStay.set(stay, (perStay.get(stay) ?? 0) + 1);
    for (const [s, qty] of perStay) {
      const amount = s.rate * qty, insurer = policy ? Math.round(amount * ratioFor(s, policy)) : 0;
      lines.push({ id: s.id, label: s.category, category: 'room', qty, amount, insurer, you: amount - insurer, at: s.from_at, why: !policy ? 'no_policy' : insurer < amount ? 'room_cap' : 'covered' });
    }
  }
  for (const c of i.charges) {
    if (c.void_reason) continue;
    const ratio = policy?.proportionate && ROOM_LINKED.includes(c.category) ? ratioFor(stayAt(c.created_at), policy) : 1;
    const insurer = !policy || !c.payable ? 0 : Math.round(c.amount * ratio);
    lines.push({ id: c.id, label: c.label, category: c.category, qty: c.qty, amount: c.amount, insurer, you: c.amount - insurer, at: c.created_at,
      why: c.category === 'discount' ? 'discount' : !policy ? 'no_policy' : !c.payable ? 'not_covered' : ratio < 1 ? 'room_linked' : 'covered' });
  }

  const sum = (f: (l: Line) => number) => lines.reduce((n, l) => n + f(l), 0);
  const total = sum(l => l.amount), admissible = sum(l => l.insurer);
  const copay = Math.round(admissible * (policy?.copay_pct ?? 0) / 100);
  const expected = Math.max(0, policy ? Math.min(admissible - copay, policy.sum_left) : 0);
  const overLimit = Math.max(0, admissible - copay - expected);
  const status = !policy || !claim ? 'none' : claim.stage === 'rejected' ? 'rejected' : claim.final_ok != null ? 'confirmed' : 'estimate';
  const insurer = status === 'confirmed' ? Math.min(claim!.final_ok, total) : status === 'estimate' ? expected : 0;
  const paid = i.payments.filter(p => p.status === 'paid').reduce((n, p) => n + p.amount, 0);
  const you = total - insurer;
  return { lines, total, expected, copay, overLimit, insurer, insurerStatus: status, cut: status === 'confirmed' ? Math.max(0, expected - insurer) : 0, you, paid, due: you - paid };
}

/** What the next few days would cost in a room type, so a family can choose before moving. */
export function projectRoom(o: { rate: number; category: string; days: number; linkedPerDay: number; policy: Row | null }) {
  const room = o.rate * o.days, linked = o.linkedPerDay * o.days;
  const ratio = ratioFor({ rate: o.rate, category: o.category }, o.policy);
  const covered = o.policy ? Math.round(room * ratio) + Math.round(linked * (o.policy.proportionate ? ratio : 1)) : 0;
  const insurer = Math.round(covered * (1 - (o.policy?.copay_pct ?? 0) / 100));
  return { total: room + linked, insurer, you: room + linked - insurer };
}
