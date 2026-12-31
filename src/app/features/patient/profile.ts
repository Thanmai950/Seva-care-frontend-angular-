import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { load } from '../../core/load';
import { tabsFor } from '../../core/tabs';
import { UI, View } from '../../ui';
import { Account } from '../shell/account';
import { Notices } from '../shell/notices';
import { MyCode } from './my-code';

/** The patient's card, their family, their last readings, and everything about the account. */
@Component({ selector: 'sc-profile', imports: [UI, Account, MyCode, Notices, RouterLink], template: `<sc-page [heading]="t('profile')" [sub]="app.info()?.hospital">
  <div class="columns even"><div class="stack loose">
    @if (home.data(); as d) {<div class="ticket"><div class="row between top"><div class="grow"><p class="small soft">{{ t('activePatient') }}</p><h2 class="name">{{ d.patient.name }}</h2><p class="num soft w5">{{ d.patient.uhid }}</p>@if (care.data(); as c) {@if (c.blood) {<p class="soft">{{ t('bloodGroup') }} {{ c.blood }}</p>}}</div><button type="button" class="qr" [attr.aria-label]="t('showCode')" (click)="open.set('code')"><sc-qr [text]="d.patient.uhid" [size]="92" /></button></div></div>}
    @if (family.data(); as f) {<sc-section [heading]="t('family')"><a aside class="btn quiet" routerLink="/family">{{ t('see') }}</a><div class="kin">@for (a of f; track a.id) {<div class="row"><sc-face [name]="a.name" [size]="40" /><div class="grow"><p class="w6">{{ a.name }}</p><p class="small muted">{{ a.relation }}</p></div></div>} @empty {<p class="muted">{{ t('familySub') }}</p>}</div></sc-section>}
    @if (readings().length) {<sc-section [heading]="t('readings')"><div class="reads">@for (r of readings(); track r[0]) {<div><p class="small muted">{{ r[0] }}</p><p class="title w6 num">{{ r[1] }}</p></div>}</div></sc-section>}
  </div><div class="stack loose">
    <nav class="list" [attr.aria-label]="t('more')">@for (x of ways(); track x.key) {<a [routerLink]="'/' + x.key"><sc-tile [icon]="x.icon" /><span class="w6 grow">{{ x.label }}</span><sc-icon name="right" [size]="18" /></a>}<button type="button" (click)="open.set('news')"><sc-tile icon="bell" /><span class="w6 grow">{{ t('notices') }}</span><sc-icon name="right" [size]="18" /></button></nav>
    <div class="card"><sc-account /></div></div></div></sc-page>
  @if (open() === 'code') {<sc-my-code (closed)="open.set(null)" />} @if (open() === 'news') {<sc-notices (closed)="open.set(null)" />}`,
  styles: `.name { font-size: 20px; line-height: 1.25; } .qr { line-height: 0; border-radius: 12px; } .kin { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; } .kin > .row { background: var(--floor); border-radius: var(--row); padding: 12px; } nav.list { background: #fff; border-radius: var(--round); padding: var(--pad); box-shadow: var(--lift); }` })
export class Profile extends View {
  protected readonly open = signal<null | 'code' | 'news'>(null); protected readonly home = load('home', this.ofPatient); protected readonly family = load('family.list', this.ofPatient);
  protected readonly care = load('care', () => { const patientId = this.pid(), h = this.app.hat(); return patientId && (h?.type === 'patient' || h?.canMedical) ? { patientId } : null; });
  protected readonly ways = computed(() => tabsFor(this.app.hat(), this.app.info(), this.t).filter(x => ['bill', 'help', 'family'].includes(x.key)));
  protected readonly readings = computed(() => { const v = this.care.data()?.vitals[0]; return v ? ([[this.t('bloodPressure'), v.sys && `${v.sys}/${v.dia}`], [this.t('pulse'), v.pulse]] as const).filter(x => x[1]) : []; });
}
