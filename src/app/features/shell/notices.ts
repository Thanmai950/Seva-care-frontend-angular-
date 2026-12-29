import { Component, inject, output } from '@angular/core';
import type { Out } from '../../core/api';
import { doer, load } from '../../core/load';
import { Push } from '../../core/push';
import { UI, View } from '../../ui';

type Notice = Out<'notices.list'>['list'][number];
/** The bell. The same news also arrives as a push message on devices where it is switched on. */
@Component({ selector: 'sc-bell', imports: [UI], template: `<button class="icon dark" type="button" (click)="open.emit()" [attr.aria-label]="t('notices') + (count() ? ', ' + count() : '')"><sc-icon name="bell" />@if (count()) {<b class="count num">{{ count() }}</b>}</button>`,
  styles: `.count { position: absolute; top: 2px; right: 0; min-width: 20px; height: 20px; border-radius: 10px; background: var(--line); color: var(--ink); font-size: 12px; line-height: 20px; text-align: center; padding: 0 5px; }` })
export class Bell extends View { readonly open = output<void>(); protected readonly list = load('notices.list'); protected count() { const n = this.list.data()?.unread ?? 0; return n > 9 ? '9+' : n ? String(n) : ''; } }

@Component({ selector: 'sc-notices', imports: [UI], template: `<sc-sheet [heading]="t('notices')" (closed)="closed.emit()">
  @if (push.on() === false) {<div class="panel stack tight"><p>{{ t('notifyHint') }}</p><button sc="line" icon="bell" [busy]="busy" (click)="enable()">{{ t('notifyOn') }}</button></div>}@if (push.error()) {<sc-notice>{{ push.error() }}</sc-notice>}
  @if (got.data(); as d) {@if (d.list.length) {<div class="list">@for (n of d.list; track n.id) {<button type="button" (click)="follow(n)"><i class="new" [class.on]="!n.read" aria-hidden="true"></i><span class="grow"><span [class.w6]="!n.read">{{ n.title }}</span>@if (n.body) {<span class="small muted block">{{ n.body }}</span>}@if (!n.read) {<span class="visually-hidden">Unread</span>}</span><span class="small muted nowrap">{{ whenShort(n.at) }}</span></button>}</div>} @else {<sc-empty icon="bell">{{ t('noNotices') }}</sc-empty>}} @else {<sc-loading [error]="got.error()" />}</sc-sheet>`,
  styles: `.new { width: 10px; height: 10px; border-radius: 50%; flex: none; } .new.on { background: var(--line); border: 1.5px solid var(--plum); } .block { display: block; }` })
export class Notices extends View {
  readonly closed = output<void>(); protected readonly push = inject(Push); protected busy = false;
  protected readonly got = load('notices.list'); private readonly do = doer();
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
