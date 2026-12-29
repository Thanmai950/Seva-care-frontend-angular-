import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { PRODUCT } from '@server/brand';
import { LANGS } from '@server/words';
import { filter, map, startWith } from 'rxjs';
import type { Hat } from '../../core/session';
import { GROUPS, tabsFor } from '../../core/tabs';
import { UI, View } from '../../ui';
import { Connection } from './connection';
import { FirstTime, Guide } from './guide';
import { Bell, Notices, openNotice } from './notices';
import { Password } from './password';

/** The frame around every screen: a menu on the side on big screens, along the bottom on phones. */
@Component({ selector: 'sc-shell', imports: [UI, RouterLink, RouterOutlet, Connection, FirstTime, Guide, Bell, Notices, Password], templateUrl: './shell.html', styleUrl: './shell.css' })
export class Shell extends View {
  private readonly router = inject(Router);
  protected readonly product = PRODUCT; protected readonly langs = LANGS;
  protected readonly open = signal<null | 'menu' | 'password' | 'more' | 'guide' | 'notices'>(null);
  protected readonly tabs = computed(() => tabsFor(this.app.hat(), this.app.info(), this.t));
  protected readonly groups = computed(() => this.tabs().length > 7 ? GROUPS.map(name => ({ name, tabs: this.tabs().filter(x => x.group === name) })).filter(g => g.tabs.length) : [{ name: '', tabs: this.tabs() }]);
  protected readonly bar = computed(() => this.tabs().length > 5 ? this.tabs().slice(0, 4) : this.tabs());
  protected readonly rest = computed(() => this.tabs().slice(this.bar().length));
  protected readonly at = toSignal(this.router.events.pipe(filter(e => e instanceof NavigationEnd), startWith(null), map(() => { const k = this.router.url.split(/[/?#]/)[1]; return k === 'life' ? 'care' : k; })));
  protected readonly inRest = computed(() => this.rest().some(x => x.key === this.at()));
  protected hatName(h: Hat) { return h.type === 'staff' ? this.roleName[h.role!] : h.type === 'patient' ? 'My own care' : `Attender for ${h.name}`; }
  protected readonly under = computed(() => { const h = this.app.hat(); return this.join(h && this.hatName(h), this.app.info()?.hospital); });
  protected wear(h: Hat) { this.open.set(null); this.app.wear(h); }
  protected leave() { this.open.set(null); this.app.leave(); }
  constructor() {
    super();
    // A press on a push message, passed on by the service worker.
    if ('serviceWorker' in navigator) navigator.serviceWorker.onmessage = e => { if (e.data?.path) openNotice(this.app, String(e.data.path).replace(/^\/+/, ''), e.data.patientId || null); };
  }
}
