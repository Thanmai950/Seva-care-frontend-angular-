import { z } from 'zod';
import { action, DAY, dayOf, must, newId, zId } from '../kernel';
import type { Row } from '../schema';
import { translate, words, type Lang, type Word } from '../words';

const IN: Record<Lang, string> = { en: 'en-IN', hi: 'hi-IN', kn: 'kn-IN', te: 'te-IN' };
const day = (l: Lang, d: string, o: Intl.DateTimeFormatOptions) => new Date(d + 'T06:00:00Z').toLocaleDateString(IN[l], { ...o, timeZone: 'Asia/Kolkata' });
/** The sentence for one person, in their own language. Used by the list in the app and by the push message. */
export function sentence(n: Row, lang: Lang): { title: string; body: string } {
  const v = n.vars ?? {}, x = v.at ? `${day(lang, dayOf(v.at), { day: 'numeric', month: 'short' })}, ${new Date(v.at).toLocaleTimeString(IN[lang], { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}` : v.day ? day(lang, v.day, { weekday: 'short', day: 'numeric', month: 'short' }) : v.month ? day(lang, v.month + '-01', { month: 'long', year: 'numeric' }) : v.x ?? '';
  return { title: translate(lang, n.word as Word, { x, t: v.kind && v.kind in words ? translate(lang, v.kind as Word) : v.kind ?? '' }), body: v.place ?? '' };
}

export const notices = {
  'notices.list': action('user', z.object({}), async ctx => {
    const list = await ctx.db.find('notices', { user_id: ctx.user!.id }, { order: 'created_at', desc: true, since: ['created_at', ctx.now - 14 * DAY], limit: 50 });
    return { unread: list.filter(n => !n.read_at).length, list: list.map(n => ({ id: n.id as string, ...sentence(n, ctx.user!.lang), path: n.path as string, patientId: n.patient_id as string | null, urgent: n.urgent as boolean, at: n.created_at as number, read: !!n.read_at })) };
  }),
  'notices.read': action('user', z.object({ id: zId.optional() }), async (ctx, { id }) => {
    for (const n of await ctx.db.find('notices', { user_id: ctx.user!.id, read_at: null, ...(id ? { id } : {}) })) await ctx.db.update('notices', n.id, { read_at: ctx.now });
    return {};
  }),
  /** What a phone or browser needs to register with Firebase. None of it is secret. Null until the hospital connects Firebase. */
  'push.config': action('user', z.object({}), async ctx => ({ config: ctx.services.push ?? null })),
  'device.save': action('user', z.object({ token: z.string().min(20).max(4096), platform: z.enum(['android', 'web']) }), async (ctx, i) => {
    const row = { user_id: ctx.user!.id, session_id: ctx.token!, platform: i.platform, active: true }, [old] = await ctx.db.find('devices', { token: i.token });
    // A shared phone belongs to whoever signed in last.
    old ? await ctx.db.update('devices', old.id, row) : await ctx.db.insert('devices', { id: newId(), token: i.token, created_at: ctx.now, ...row });
    return {};
  }),
  'device.off': action('user', z.object({}), async ctx => {
    await must(ctx, 'sessions', ctx.token!);
    for (const d of await ctx.db.find('devices', { session_id: ctx.token!, active: true })) await ctx.db.update('devices', d.id, { active: false });
    return {};
  }),
};
