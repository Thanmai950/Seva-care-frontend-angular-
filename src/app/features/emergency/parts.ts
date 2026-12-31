import { Component, computed, input, model } from '@angular/core';
import type { Out } from '../../core/api';
import { doer } from '../../core/load';
import { now, UI, View } from '../../ui';

export const NEEDS = ['chest', 'breath', 'faint', 'accident', 'stroke', 'burn', 'snake', 'birth', 'other'] as const;
export type Need = (typeof NEEDS)[number];
type Trip = Out<'ambulance.mine'>['open'][number];

/** Always first and always the same: a phone call to the government's ambulance. It works even when nothing else here does. */
@Component({ selector: 'sc-call-108', imports: [UI], host: { class: 'danger' }, template: `<div class="basis"><h2>{{ t('dangerNow') }}</h2><p class="small">{{ t('about108') }}</p></div><a class="btn call" href="tel:108"><sc-icon name="phone" [size]="22" />{{ t('call108') }}</a>`,
  styles: `:host { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; background: var(--bad); color: #fff; border-radius: var(--round); padding: 20px; box-shadow: var(--lift-more); } h2 { font-size: 22px; line-height: 1.25; } .small { padding-top: 4px; max-width: 60ch; } .call { background: #fff; color: var(--bad); min-height: 60px; font-size: 20px; flex: 1 1 220px; border-radius: 30px; } :host :focus-visible { outline-color: #fff; }` })
export class Call108 extends View {}

/** What to do with your hands until help comes. */
@Component({ selector: 'sc-first-aid', imports: [UI], template: `<sc-section [heading]="t('untilThen')">@if (need(); as n) {<p class="w6">{{ word('e_' + n) }}</p><p class="lead">{{ word('fa_' + n) }}</p>} @else {<div>@for (n of needs; track n) {<details><summary><span class="w6 grow">{{ word('e_' + n) }}</span><sc-icon name="right" [size]="18" /></summary><p>{{ word('fa_' + n) }}</p></details>}</div>}</sc-section>`,
  styles: `details + details { border-top: 1px solid var(--hair); } summary { display: flex; align-items: center; gap: 12px; min-height: 52px; cursor: pointer; list-style: none; } summary::-webkit-details-marker { display: none; } summary sc-icon { transition: transform .15s; } [open] summary sc-icon { transform: rotate(90deg); } details p { padding: 0 24px 16px 0; }` })
export class FirstAid extends View { readonly need = input<string | null>(null); protected readonly needs = NEEDS; }

/** The nearest hospitals first, each with a number to call. With `value` one of them can be chosen. */
@Component({ selector: 'sc-near', imports: [UI], template: `<sc-section [heading]="t('nearYou')"><div class="list" [attr.role]="choose() ? 'radiogroup' : null" [attr.aria-label]="choose() ? t('nearYou') : null">@for (h of near().hospitals; track h.id) {<div [class.on]="choose() && picked() === h.id">
    <button type="button" class="row grow pick" [attr.role]="choose() ? 'radio' : null" [attr.aria-checked]="choose() ? picked() === h.id : null" [disabled]="!choose() || !h.free" (click)="value.set(h.id)">@if (choose()) {<span class="check" [class.no]="!h.free">@if (picked() === h.id) {<sc-icon name="check" [size]="14" />}</span>} @else {<sc-tile icon="home" />}
      <span class="grow"><span class="w6 block">{{ h.name }}</span><span class="small muted block">{{ h.km == null ? h.address : t('kmAway', { x: h.km, y: h.minutes ?? '' }) }}</span><span class="row tight wrap tags">@if (h.id === near().best && h.km != null) {<sc-tag tone="good">{{ t('nearestOne') }}</sc-tag>}<sc-tag [tone]="h.free ? 'good' : 'warn'">{{ h.quiet ? t('quiet') : h.free ? t('ambFree', { x: h.free }) : t('ambNone') }}</sc-tag>@if (h.icu) {<sc-tag>{{ t('icuFree', { x: h.icu }) }}</sc-tag>}</span></span></button>
    @if (h.phone) {<a class="btn plain" [href]="'tel:' + h.phone" [attr.aria-label]="t('callIt') + ' ' + h.name"><sc-icon name="phone" [size]="20" />{{ t('callIt') }}</a>}</div>}</div></sc-section>`,
  styles: `.pick { min-height: 48px; } .block { display: block; } .tags { padding-top: 6px; } .on { box-shadow: inset 0 0 0 2px var(--brand); background: var(--mint-soft); } .no { opacity: .3; } .list > div { flex-wrap: wrap; } .pick { flex: 1 1 230px; } .list > div:not(.on) .btn { background: #fff; }` })
export class Near extends View { readonly near = input.required<Out<'emergency.near'>>(); readonly choose = input(false); readonly value = model<string | null>(null); protected readonly picked = computed(() => this.value() ?? this.near().best); }

const STAGES = ['asked', 'sent', 'going', 'there', 'moving'];
/** One ambulance on its way, as the family sees it: what is happening now, how long, and whom to call. */
@Component({ selector: 'sc-trip', imports: [UI], host: { class: 'ticket' }, template: `@let x = trip();
  <div class="row between top"><p class="top-line">{{ x.whenAt ? t('a_booked', { x: dayTime(x.whenAt) }) : x.hospital }}</p>@if (x.urgent && x.status !== 'asked') {<span class="live">{{ t('live') }}</span>}</div>
  <h2 class="says" aria-live="polite">{{ x.status === 'asked' ? t('a_asked', { x: x.hospital }) : word('a_' + x.status) }}</h2>
  @if (minutes() != null) {<p class="number num">{{ minutes()! <= 1 ? t('anyMinute') : t('aboutMin', { x: minutes()! }) }}</p>}
  <div class="parts" aria-hidden="true">@for (s of stages; track s; let i = $index) {<i [class.done]="i < at()" [class.active]="i === at()"></i>}</div>
  <div class="cut-line" aria-hidden="true"></div>
  <p class="w6">{{ x.name }}@if (x.need) {<span class="soft">, {{ word('e_' + x.need) }}</span>}</p>@if (x.address) {<p class="small soft">{{ t(x.way === 'in' ? 'toHospital' : 'toHome') }}: {{ x.address }}</p>}
  @if (x.vehicle) {<p class="car"><sc-icon name="ambulance" [size]="24" /><span><b class="num">{{ x.vehicle }}</b><span class="small soft block">{{ join(x.driver, x.kind && word('v_' + x.kind)) }}</span></span></p>}
  @if (x.ready && x.way === 'in') {<p class="ready"><sc-icon name="check" [size]="20" />{{ t('teamReady', { x: x.ready }) }}</p>}
  @if (x.slow) {<sc-notice>{{ t('slow108') }}</sc-notice><a class="btn main full" href="tel:108"><sc-icon name="phone" [size]="20" />{{ t('call108') }}</a>}
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  <div class="row tight wrap">@if (x.driverPhone) {<a class="btn main" [href]="'tel:' + x.driverPhone"><sc-icon name="phone" [size]="20" />{{ t('callDriver') }}</a>}@if (x.hospitalPhone) {<a class="btn ghost" [href]="'tel:' + x.hospitalPhone"><sc-icon name="phone" [size]="20" />{{ t('callHospital') }}</a>}
    @if (x.status !== 'moving') {<sc-sure kind="quiet" [label]="t('cancelAmb')" [sure]="t('sureCancel')" [busy]="do.busy()" (done)="do.run('ambulance.cancel', { id: x.id }, t('a_cancelled'))" />}</div>`,
  styles: `:host { display: flex; flex-direction: column; gap: 12px; } .top-line { font-size: 13px; font-weight: 600; color: var(--on-brand); } .says { font-size: 26px; line-height: 1.2; } .number { font-size: 36px; line-height: 1.15; font-weight: 700; white-space: normal; } .parts { display: flex; gap: 4px; } .parts i { flex: 1; height: 8px; border-radius: 8px; background: var(--brand-dark); } .parts .done { background: var(--sun); } .parts .active { background: var(--coral); } .cut-line { margin-block: 8px; } .block { display: block; } .car, .ready { display: flex; align-items: center; gap: 12px; background: rgb(255 255 255 / .1); border-radius: 16px; padding: 12px 16px; } .car sc-icon, .ready sc-icon { color: var(--sun); } .ghost { background: rgb(255 255 255 / .14); color: #fff; } :host ::ng-deep .btn.quiet { color: #fff; }` })
export class TripCard extends View {
  readonly trip = input.required<Trip>(); protected readonly do = doer(); protected readonly stages = STAGES; protected readonly at = computed(() => STAGES.indexOf(this.trip().status));
  protected readonly minutes = computed(() => { const x = this.trip(); return x.etaAt && ['sent', 'going', 'moving'].includes(x.status) && x.etaAt - now() < 5_400_000 ? Math.max(0, Math.ceil((x.etaAt - now()) / 60_000)) : null; });
}
