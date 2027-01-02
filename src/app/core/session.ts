import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { PRODUCT } from '@server/brand';
import { translate, type Lang, type Word } from '@server/words';
import { TRANSPORT, type AllActions, type In, type Out } from './api';
import { firstPath } from './tabs';
import { canWait, changeOutbox, forget, outbox, recall, remember, type Saved } from './offline';

export interface Hat { key: string; type: 'staff' | 'patient' | 'attender'; role?: string; name: string; patientId?: string; relation?: string; canMedical?: boolean; canPay?: boolean; signs?: string[]; /** The insurance company this person works for, in the sample. */ company?: string }

const keep = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string | null) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* the app still works, it just asks to sign in again next time */ } },
};

/** Who is signed in, what they may see, and whether the hospital can be reached. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly transport = inject(TRANSPORT);
  private readonly router = inject(Router);

  readonly ready = signal(false);
  readonly info = signal<Out<'public.info'> | null>(null);
  readonly infoError = signal<string | null>(null);
  readonly me = signal<Out<'me'> | null>(null);
  readonly token = signal<string | null>(null);
  private readonly hatKey = signal(keep.get('hat'));
  readonly hats = computed(() => (this.me()?.hats ?? []) as Hat[]);
  readonly hat = computed<Hat | null>(() => this.hats().find(h => h.key === this.hatKey()) ?? this.hats()[0] ?? null, { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  readonly lang = signal<Lang>((keep.get('lang') as Lang | null) ?? 'en');
  readonly big = signal(!!keep.get('big'));
  readonly seenGuide = signal(keep.get('guide')?.split('.') ?? []);
  readonly toast = signal<string | null>(null);
  /** Goes up whenever the hospital's data may have changed. Screens load again when it does. */
  readonly tick = signal(0);
  /** Set to the time of the last good answer while there is no internet. */
  readonly offline = signal<number | null>(null);
  readonly waiting = signal<Saved[]>([]);
  readonly canStartEmpty = !!this.transport.startEmpty;
  /** Run before signing out, for example to stop notifications on this device. */
  readonly beforeLeave: (() => Promise<unknown>)[] = [];

  private userId: string | null = null;
  private lastGood = Date.now();
  private sending = false;
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => { const l = this.lang(), h = this.info()?.hospital; document.documentElement.lang = l; document.title = h ? `${h}, ${PRODUCT}` : PRODUCT; });
    effect(() => document.documentElement.classList.toggle('big', this.big()));
    effect(onCleanup => {
      const token = this.token();
      if (!token) return;
      let soon: ReturnType<typeof setTimeout>;
      const stop = this.transport.listen(token, () => { clearTimeout(soon); soon = setTimeout(() => this.refresh(), 250); });
      const slow = setInterval(() => this.refresh(), 30_000), seen = () => { if (document.visibilityState === 'visible') this.refresh(); };
      document.addEventListener('visibilitychange', seen);
      onCleanup(() => { stop(); clearInterval(slow); clearTimeout(soon); document.removeEventListener('visibilitychange', seen); });
    });
    effect(() => { if (this.tick() && untracked(this.token)) this.loadMe().catch(() => {}); });
    const isOffline = computed(() => !!this.offline());
    effect(onCleanup => {
      if (this.me()) untracked(() => this.reloadInfo());
      if (!isOffline()) { untracked(() => this.flush()); return; }
      const again = () => this.call('public.info', {}).then(() => this.refresh(), () => {}), i = setInterval(again, 8000);
      addEventListener('online', again);
      onCleanup(() => { clearInterval(i); removeEventListener('online', again); });
    });
    addEventListener('storage', e => { if (e.key === 'token' && !e.newValue && this.token()) this.clear(); });
  }

  readonly t = (k: Word, v?: Record<string, string | number>) => translate(this.lang(), k, v);
  refresh() { this.tick.update(x => x + 1); }
  say(m: string) { this.toast.set(m); clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => this.toast.set(null), 3500); }
  has(part: string) { return this.info()?.parts.includes(part) ?? true; }

  async call<K extends keyof AllActions>(name: K, input: In<K>): Promise<Out<K>> {
    const token = untracked(this.token);
    try {
      const out = await this.transport.send(name, input as object, token);
      this.lastGood = Date.now(); this.offline.set(null);
      if (name === 'me') { this.userId = out.id; keep.set('me', out.id); }
      if (this.userId) remember(this.userId, name, input as object, out);
      return out;
    } catch (e: any) {
      if (e?.code === 'signed_out') this.clear();
      if (e?.code === 'offline') {
        this.offline.update(x => x ?? this.lastGood);
        if (this.userId && canWait(name)) {
          const mine: Saved = { id: `${Date.now()}-${[...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('')}`, user: this.userId, name, input, at: Date.now() }, list = await changeOutbox(all => [...all, mine]);
          if (list) { this.showWaiting(list); return { queued: true } as any; }
        }
      }
      throw e;
    }
  }
  recall(name: string, input: object) { return this.userId ? recall(this.userId, name, input) : Promise.resolve(null); }
  private showWaiting(list: Saved[]) { this.waiting.set(list.filter(x => x.user === this.userId)); }

  /** Sends saved work in the order it was done. Anything the hospital refuses stays on screen with the reason. */
  private async flush() {
    if (this.sending || !this.userId) return;
    this.sending = true; let sent = 0;
    try {
      for (const x of (await outbox()).filter(x => x.user === this.userId && !x.failed)) {
        try { await this.transport.send(x.name, x.input, this.token(), { key: x.id, at: x.at }); sent++; await changeOutbox(all => all.filter(y => y.id !== x.id)); }
        catch (e: any) { if (!e?.code || ['offline', 'server', 'signed_out', 'slow_down'].includes(e.code)) break; await changeOutbox(all => all.map(y => (y.id === x.id ? { ...y, failed: e.message } : y))); }
      }
      this.showWaiting(await outbox()); if (sent) this.refresh();
    } finally { this.sending = false; }
  }
  async dismiss(id: string) { this.showWaiting(await changeOutbox(all => all.filter(x => x.id !== id)) ?? []); }

  setLang(l: Lang) { this.lang.set(l); keep.set('lang', l); if (this.token()) this.call('me.lang', { lang: l }).catch(() => {}); }
  setBig(on: boolean) { this.big.set(on); keep.set('big', on ? '1' : null); }
  hideGuide(k: string) { this.seenGuide.update(x => [...new Set([...x, k])]); keep.set('guide', this.seenGuide().join('.')); }
  wear(h: Hat) { this.hatKey.set(h.key); keep.set('hat', h.key); return this.goFirst(); }
  goFirst() { return this.router.navigateByUrl(firstPath(this.hat(), this.info())); }
  go(path: string) { return this.router.navigateByUrl('/' + path); }

  async start() {
    const info = this.reloadInfo();
    const token = keep.get('token'), id = keep.get('me');
    if (token) {
      this.token.set(token);
      try { await this.loadMe(); }
      catch (e: any) {
        const seen = e?.code === 'offline' && id ? await recall(id, 'me', {}) : null;
        if (seen) { this.userId = id; this.me.set(seen.data); this.showWaiting(await outbox()); }
      }
    }
    await info;
    this.ready.set(true);
  }
  async loadMe() { const m = await this.call('me', {}); this.me.set(m); return m; }
  reloadInfo() {
    return this.call('public.info', {}).then(i => { this.info.set(i); this.infoError.set(null); }, async e => {
      const seen = e.code === 'offline' ? await this.recall('public.info', {}) : null;
      if (seen) this.info.set(seen.data); else this.infoError.set(e.message);
    });
  }
  async enter(token: string) {
    this.hatKey.set(null); keep.set('hat', null); this.token.set(token); keep.set('token', token);
    const m = await this.loadMe();
    if (this.lang() === 'en') this.lang.set(m.lang as Lang);
    await this.goFirst();
  }
  async startEmpty() { const token = await this.transport.startEmpty!(); await this.reloadInfo(); await this.enter(token); }
  /** Only at the sample hospital: puts this person's session aside and goes on as someone else. */
  async swap(token: string, name: string) { this.clear(); await this.enter(token); const h = this.hat(); if (h) this.hideGuide(h.role ?? h.type); this.say(`You are now ${name}`); }
  async startAgain() { this.clear(); await this.transport.startAgain!(); await this.reloadInfo(); this.say('The sample hospital is as it was at first'); }
  /** A staff computer that nobody has touched for a while signs out by itself. Work that was not sent stays saved for when the same person is back. */
  async leaveAlone() {
    for (const f of this.beforeLeave) await f().catch(() => {});
    await this.call('auth.logout', {}).catch(() => {});
    this.clear();
  }
  async leave() {
    for (const f of this.beforeLeave) await f().catch(() => {});
    await this.call('auth.logout', {}).catch(() => {});
    await changeOutbox(all => all.filter(x => x.user !== this.userId));
    this.clear();
  }
  private clear() {
    forget(); this.userId = null; this.offline.set(null); this.waiting.set([]); this.token.set(null); this.me.set(null); this.hatKey.set(null);
    for (const k of ['me', 'token', 'hat', 'touched']) keep.set(k, null);
    this.router.navigateByUrl('/');
  }
}
