import { Component, computed, inject, output, signal } from '@angular/core';
import type { Word } from '@server/words';
import type { Out } from '../../core/api';
import { isoDay } from '../../core/format';
import { doer, load } from '../../core/load';
import { Push } from '../../core/push';
import { UI, View, type IconName } from '../../ui';

type Notice = Out<'notices.list'>['list'][number];
/** The bell. The same news also arrives as a push message on devices where it is switched on. */
@Component({ selector: 'sc-bell', imports: [UI], template: `<button class="icon" type="button" (click)="open.emit()" [attr.aria-label]="t('notices') + (count() ? ', ' + count() : '')"><sc-icon name="bell" />@if (count()) {<b class="count num">{{ count() }}</b>}</button>`,
  styles: `button { background: var(--floor); } .count { position: absolute; top: -2px; right: -4px; min-width: 20px; height: 20px; border-radius: 10px; background: var(--pay); color: #fff; font-size: 12px; line-height: 20px; text-align: center; padding: 0 5px; }` })
export class Bell extends View { readonly open = output<void>(); protected readonly list = load('notices.list'); count() { const n = this.list.data()?.unread ?? 0; return n > 9 ? '9+' : n ? String(n) : ''; } }

@Component({ selector: 'sc-notices', imports: [UI], template: `<sc-sheet [heading]="t('notices')" (closed)="closed.emit()">
  @if (push.on() === false) {<div class="panel stack tight"><p>{{ t('notifyHint') }}</p><button sc="line" icon="bell" [busy]="busy" (click)="enable()">{{ t('notifyOn') }}</button></div>}@if (push.error()) {<sc-notice>{{ push.error() }}</sc-notice>}
  @if (got.data(); as d) {@if (d.list.length) {
    @if (family()) {<div class="chips" role="radiogroup" [attr.aria-label]="t('notices')">@for (k of kinds; track k[0]) {<button type="button" role="radio" class="chip" [attr.aria-checked]="kind() === k[0]" (click)="kind.set(k[0])">{{ t(k[1]) }}</button>}</div>}
    @if (d.unread) {<button sc="quiet" icon="check" [busy]="do.busy()" (click)="do.run('notices.read', {})">{{ t('readAll') }}</button>}
    @for (g of groups(); track g.name) {<div class="stack tight"><h3 class="small muted">{{ g.name }}</h3><div class="list">@for (n of g.list; track n.id) {<button type="button" [class.fresh]="!n.read" (click)="follow(n)"><sc-tile [icon]="iconOf(n)" [red]="n.urgent" /><span class="grow"><span class="w6">{{ n.title }}</span>@if (n.body) {<span class="small muted block">{{ n.body }}</span>}@if (!n.read) {<span class="visually-hidden">Unread</span>}</span><span class="small muted nowrap">{{ whenShort(n.at) }}</span>@if (!n.read) {<i class="new" aria-hidden="true"></i>}</button>}</div></div>} @empty {<sc-empty icon="bell">{{ t('noNotices') }}</sc-empty>}} @else {<sc-empty icon="bell">{{ t('noNotices') }}</sc-empty>}} @else {<sc-loading [error]="got.error()" />}</sc-sheet>`,
  styles: `.new { width: 9px; height: 9px; border-radius: 50%; flex: none; background: var(--pay); } .fresh { background: var(--mint-soft) !important; } .block { display: block; }` })
export class Notices extends View {
  readonly closed = output<void>(); protected readonly push = inject(Push); protected busy = false;
  protected readonly got = load('notices.list'); protected readonly do = doer();
  protected readonly kinds: ['all' | 'home' | 'care' | 'bill', Word][] = [['all', 'everyone'], ['home', 'n_visits'], ['care', 'myReports'], ['bill', 'bill']]; protected readonly kind = signal<'all' | 'home' | 'care' | 'bill'>('all');
  protected readonly family = computed(() => { const h = this.app.hat(); return !!h && h.type !== 'staff'; });
  private about(n: Notice) { const p = n.path.replace(/^\//, ''); return /^(care|life)/.test(p) ? 'care' : /^(bill|claim)/.test(p) ? 'bill' : 'home'; }
  protected iconOf(n: Notice): IconName { const p = n.path.replace(/^\//, ''); return /^(care|life|results|orders|samples)/.test(p) ? 'file' : /^(bill|salar|spend)/.test(p) ? 'bill' : /^claim/.test(p) ? 'shield' : /^(tasks|help)/.test(p) ? 'tasks' : /^home/.test(p) ? 'calendar' : /^(emergency|ambulance|trips)/.test(p) ? 'ambulance' : 'bell'; }
  protected readonly groups = computed(() => { const l = (this.got.data()?.list ?? []).filter(n => this.kind() === 'all' || !this.family() || this.about(n) === this.kind()), day = (n: Notice) => isoDay(n.at) === this.today(); return [{ name: this.t('dayToday'), list: l.filter(day) }, { name: this.t('earlier'), list: l.filter(n => !day(n)) }].filter(g => g.list.length); });
  protected async enable() { this.busy = true; await this.push.enable(); this.busy = false; }
  protected async follow(n: Notice) {
    this.closed.emit();
    if (!n.read) this.do.run('notices.read', { id: n.id });
    await openNotice(this.app, n.path, n.patientId);
  }
  constructor() { super(); this.push.check().catch(() => {}); }
}
/** News about a patient opens as that patient's family, even when the person is also staff here. */
export async function openNotice(app: View['app'], path: string, patientId: string | null) {
  const h = app.hats().find(x => patientId ? x.patientId === patientId : x.type === 'staff');
  if (h && h.key !== app.hat()?.key) await app.wear(h);
  await app.go(path);
}
