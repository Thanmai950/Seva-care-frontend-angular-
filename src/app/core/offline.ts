import { LATER } from '@server/later';

/**
 * What the app keeps on the device so it still works when the internet drops.
 * Screens a person has opened stay readable for half a day. Small bedside work is saved and sent later.
 * Everything here belongs to one person and is wiped when they sign out.
 */
const KEEP = new Set(['me', 'public.info', 'home', 'care', 'bill', 'family.list', 'care.list', 'chart', 'tasks.list', 'my.work', 'beds', 'theatre.day']), OLD = 12 * 3_600_000, MOST = 40;
export type Saved = { id: string; user: string; name: string; input: any; at: number; failed?: string };

const read = async (k: string) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const write = async (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const drop = async (keys: string[]) => { try { for (const k of keys) localStorage.removeItem(k); } catch { /* nothing was kept */ } };

/** One change at a time, so two answers arriving together never lose each other's note of what is kept. */
let line: Promise<unknown> = Promise.resolve();
const inTurn = <R>(f: () => Promise<R>): Promise<R> => { const run = line.then(f); line = run.catch(() => {}); return run; };

export const remember = (user: string, name: string, input: object, data: unknown) => !KEEP.has(name) ? null : inTurn(async () => {
  const key = `seen:${user}:${name}:${JSON.stringify(input)}`, list: [string, number][] = (await read('seen') ?? []).filter((x: [string]) => x[0] !== key);
  list.unshift([key, Date.now()]);
  await drop(list.splice(MOST).map(x => x[0]));
  if (await write(key, { at: Date.now(), data })) await write('seen', list);
});
export async function recall(user: string, name: string, input: object): Promise<{ at: number; data: any } | null> {
  const x = await read(`seen:${user}:${name}:${JSON.stringify(input)}`);
  return x && x.at > Date.now() - OLD ? x : null;
}
export const forget = () => inTurn(async () => { try { await drop(Object.keys(localStorage).filter(k => k === 'seen' || k.startsWith('seen:'))); } catch { /* nothing was kept */ } });

export const canWait = (name: string) => LATER.includes(name);
export const outbox = async (): Promise<Saved[]> => await read('outbox') ?? [];
/** Gives back the new list, or null when the device could not save it. */
export const changeOutbox = (f: (list: Saved[]) => Saved[]) => inTurn(async () => { const list = f(await outbox()); return await write('outbox', list) ? list : null; });
