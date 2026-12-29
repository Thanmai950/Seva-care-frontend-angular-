import { effect, inject, signal, untracked, type Signal } from '@angular/core';
import type { AllActions, In, Out } from './api';
import { Session } from './session';

export interface Loaded<T> { data: Signal<T | null>; error: Signal<string | null> }

/**
 * Loads one screen's data and keeps it fresh. Give a function, so the data follows the signals it reads.
 * While new data loads the old stays on screen, unless it belongs to something else. Returning null loads nothing.
 */
export function load<K extends keyof AllActions>(name: K, input: () => In<K> | null = () => ({}) as In<K>): Loaded<Out<K>> {
  const session = inject(Session), data = signal<Out<K> | null>(null), error = signal<string | null>(null);
  let shown = '';
  effect(onCleanup => {
    const i = input(); session.tick();
    let live = true; onCleanup(() => { live = false; });
    const key = JSON.stringify(i);
    if (key !== shown) { shown = key; data.set(null); error.set(null); }
    if (i == null) return;
    untracked(() => session.call(name, i)).then(d => { if (live) { data.set(d); error.set(null); } }, async e => {
      const seen = e?.code === 'offline' ? await session.recall(name, i as object) : null;
      if (!live) return;
      if (seen) data.set(seen.data); else if (!untracked(data)) error.set(e?.message ?? 'Something went wrong. Try again');
    });
  });
  return { data, error };
}

/** Runs one change at a time, shows what went wrong next to the button, and refreshes the screen after. */
export class Doer {
  private readonly session = inject(Session);
  readonly busy = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  async run<K extends keyof AllActions>(name: K, input: In<K>, done?: string, tag: string = name): Promise<Out<K> | null> {
    if (this.busy()) return null;
    this.busy.set(tag); this.error.set(null);
    try {
      const out = await this.session.call(name, input);
      this.session.refresh();
      if ((out as any)?.queued) this.session.say('Saved on this device. It will be sent when the internet is back'); else if (done) this.session.say(done);
      return out;
    } catch (e: any) { this.error.set(e?.message ?? 'Something went wrong. Try again'); return null; }
    finally { this.busy.set(null); }
  }
}
export const doer = () => new Doer();
