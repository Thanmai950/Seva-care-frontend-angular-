import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { PRODUCT } from '@server/brand';
import { filter, map, startWith } from 'rxjs';
import type { Hat } from '../../core/session';
import { barOf, GROUPS, tabsFor } from '../../core/tabs';
import { UI, View } from '../../ui';
import { Account } from './account';
import { Idle } from '../../core/idle';
import { Connection } from './connection';
import { Find } from './find';
import { FirstTime, Guide } from './guide';
import { Bell, Notices, openNotice } from './notices';

/** The frame around every screen: a menu on the side on big screens, along the bottom on phones, and a bar with search, news and the account on top. */
@Component({ selector: 'sc-shell', imports: [UI, RouterLink, RouterOutlet, Account, Connection, Find, FirstTime, Guide, Bell, Notices], templateUrl: './shell.html', styleUrl: './shell.css' })
export class Shell extends View {
  private readonly router = inject(Router);
  protected readonly product = PRODUCT; protected readonly idle = inject(Idle);
  protected readonly open = signal<null | 'menu' | 'more' | 'guide' | 'notices'>(null);
  protected readonly tabs = computed(() => tabsFor(this.app.hat(), this.app.info(), this.t));
  protected readonly groups = computed(() => this.tabs().length > 8 ? GROUPS.map(name => ({ name, tabs: this.tabs().filter(x => x.group === name) })).filter(g => g.tabs.length) : [{ name: '', tabs: this.tabs() }]);
  protected readonly bar = computed(() => barOf(this.tabs(), this.app.hat(), this.t));
  protected readonly family = computed(() => { const h = this.app.hat(); return !!h && h.type !== 'staff'; });
  protected readonly rest = computed(() => this.family() ? [] : this.tabs().slice(this.bar().length));
  protected readonly at = toSignal(this.router.events.pipe(filter(e => e instanceof NavigationEnd), startWith(null), map(() => { const k = this.router.url.split(/[/?#]/)[1]; return k === 'life' ? 'care' : k; })));
  /** On a phone, pages without a place in the bar belong to Profile for a family. */
  protected readonly barAt = computed(() => { const k = this.at(); return !this.family() || this.bar().some(x => x.key === k) ? k : k === 'emergency' ? 'home' : 'profile'; });
  protected readonly inRest = computed(() => this.rest().some(x => x.key === this.at()));
  protected hatName(h: Hat) { return h.type === 'staff' ? h.company ?? this.roleName[h.role!] : h.type === 'patient' ? this.t('activePatient') : this.t('careOf', { x: h.name ?? '' }); }
  protected account() { if (this.family()) this.app.go('profile'); else this.open.set('menu'); }
  protected leave() { this.open.set(null); this.app.leave(); }
  constructor() {
    super();
    // A press on a push message, passed on by the service worker.
    if ('serviceWorker' in navigator) navigator.serviceWorker.onmessage = e => { if (e.data?.path) openNotice(this.app, String(e.data.path).replace(/^\/+/, ''), e.data.patientId || null); };
  }
}
