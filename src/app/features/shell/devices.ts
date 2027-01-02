import { Component } from '@angular/core';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

/** Every phone and computer where this account is open. One that is not yours can be signed out from here. */
@Component({ selector: 'sc-devices', imports: [UI], host: { class: 'stack' }, template: `<p class="muted">{{ t('devicesNote') }}</p>
  @if (got.data(); as list) {<div class="list">@for (d of list; track d.id) {<div><sc-tile icon="lock" /><span class="grow"><span class="w6 block">{{ d.device ?? t('someDevice') }}</span><span class="small muted block">{{ d.here ? t('thisDevice') : t('lastUsed', { x: dayTime(d.seen) }) }}</span></span>@if (!d.here) {<button sc="quiet" [attr.aria-label]="t('signOut') + ', ' + (d.device ?? t('someDevice'))" [busy]="do.busy()" (click)="out(d.id)">{{ t('signOut') }}</button>}</div>}</div>
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}@if (list.length > 1) {<button sc="danger" icon="out" [full]="true" [busy]="do.busy()" (click)="out()">{{ t('signOutOthers') }}</button>}} @else {<sc-loading [error]="got.error()" />}`, styles: `.block { display: block; }` })
export class Devices extends View {
  protected readonly got = load('me.devices'); protected readonly do = doer();
  protected out(id?: string) { return this.do.run('me.signOut', { id }, this.t('signedOutDone')); }
}
