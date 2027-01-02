import { Component, computed, output, signal } from '@angular/core';
import { PRODUCT } from '@server/brand';
import { LANGS } from '@server/words';
import { UI, View } from '../../ui';
import { SwitchPerson } from '../welcome/sample-people';
import { Devices } from './devices';
import { Guide } from './guide';
import { Password } from './password';
import type { Hat } from '../../core/session';

/** Everything about the person who is signed in: the language, the text size, the password and the way out. */
@Component({ selector: 'sc-account', imports: [UI, Devices, Guide, Password, SwitchPerson], host: { class: 'stack' }, template: `
  @if (app.hats().length > 1) {<div class="stack tight"><p class="small w5 muted">{{ t('useAs') }}</p><div class="list">@for (h of app.hats(); track h.key) {<button type="button" [attr.aria-current]="h.key === app.hat()?.key" (click)="wear(h)"><sc-face [name]="h.type === 'staff' ? app.me()?.name ?? '' : h.name ?? ''" /><span class="w6 grow">{{ hatName(h) }}</span>@if (h.key === app.hat()?.key) {<sc-icon name="check" />}</button>}</div></div>}
  <sc-pick [label]="t('language')" [options]="langs" [value]="app.lang()" (valueChange)="app.setLang($event)" />
  @if (app.hat()?.type === 'staff') {<p class="small muted">Tasks and the journey are translated. Desk screens are in English.</p>}
  <sc-toggle [label]="t('biggerText')" [value]="app.big()" (valueChange)="app.setBig($event)" />
  <div class="list">
    @if (app.info()?.demo && !app.waiting().length) {<button type="button" (click)="open.set('switch')"><sc-tile icon="family" /><span class="grow"><span class="w6 name">Switch person</span><span class="small muted name">Only in the sample hospital</span></span><sc-icon name="right" [size]="18" /></button>}
    @if (app.hat()) {<button type="button" (click)="open.set('guide')"><sc-tile icon="question" /><span class="w6 grow">{{ t('howItWorks') }}</span><sc-icon name="right" [size]="18" /></button>}
    <button type="button" (click)="open.set('password')"><sc-tile icon="lock" /><span class="w6 grow">{{ secret() }}</span><sc-icon name="right" [size]="18" /></button>
    <button type="button" (click)="open.set('devices')"><sc-tile icon="shield" /><span class="w6 grow">{{ t('devices') }}</span><sc-icon name="right" [size]="18" /></button>
    @if (!app.waiting().length) {<button type="button" class="leave" (click)="leave()"><sc-tile icon="out" [red]="true" /><span class="w6 grow">{{ t('signOut') }}</span></button>}</div>
  @if (app.waiting().length) {<sc-sure kind="danger" icon="out" [full]="true" [label]="t('signOut')" [sure]="'Sign out and lose ' + app.waiting().length + ' not sent'" (done)="leave()" />}
  <p class="small faint">{{ product }}</p>
  @switch (open()) {
    @case ('guide') {<sc-guide (closed)="done.emit()" />}
    @case ('devices') {<sc-sheet [heading]="t('devices')" (closed)="open.set(null)"><sc-devices /></sc-sheet>}
    @case ('switch') {<sc-switch-person (closed)="open.set(null)" />}
    @case ('password') {<sc-sheet [heading]="secret()" (closed)="open.set(null)"><sc-password (done)="open.set(null)" /></sc-sheet>}
  }`, styles: `.leave { color: var(--bad); } .name { display: block; }` })
export class Account extends View {
  readonly done = output<void>(); protected readonly langs = LANGS; protected readonly product = PRODUCT; protected readonly open = signal<null | 'guide' | 'devices' | 'password' | 'switch'>(null);
  protected readonly secret = computed(() => this.app.me()?.password ? 'Change password' : 'Set a password');
  protected hatName(h: Hat) { return h.type === 'staff' ? h.company ?? this.roleName[h.role!] : h.type === 'patient' ? 'My own care' : this.t('careOf', { x: h.name ?? '' }); }
  protected wear(h: Hat) { this.done.emit(); this.app.wear(h); }
  protected leave() { this.done.emit(); this.app.leave(); }
}
