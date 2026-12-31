import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import type { Word } from '@server/words';
import type { Out } from '../../core/api';
import { doer, load } from '../../core/load';
import { wayTo, Whereabouts } from '../../core/place';
import { now, UI, View } from '../../ui';

type Trip = Out<'trips.mine'>['open'][number];
const NEXT: Record<string, 'going' | 'there' | 'moving' | 'done'> = { sent: 'going', going: 'there', there: 'moving', moving: 'done' };

/** How the patient is, in a few presses, sent ahead to the emergency room. */
@Component({ selector: 'sc-trip-state', imports: [UI], host: { class: 'stack' }, template: `<sc-pick [label]="t('isAwake')" [(value)]="awake" [options]="[['yes', t('aw_yes')], ['drowsy', t('aw_drowsy')], ['no', t('aw_no')]]" /><sc-pick [label]="t('isBreathing')" [(value)]="breathing" [options]="[['well', t('br_well')], ['hard', t('br_hard')], ['no', t('br_no')]]" /><sc-toggle [label]="t('isBleeding')" [(value)]="bleeding" />
  <div class="grid" style="--min: 140px"><sc-field [label]="t('pulseOpt')" keys="numeric" [max]="3" [(value)]="pulse" /><sc-field [label]="t('spo2Opt')" keys="numeric" [max]="3" [(value)]="spo2" /></div><sc-field [label]="t('noteOpt')" [max]="200" [(value)]="note" />
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" icon="ahead" [off]="!awake() || !breathing()" [busy]="do.busy()" (click)="send()">{{ t('sendWord') }}</button>` })
class TripState extends View {
  readonly id = input.required<string>(); readonly done = output<void>(); protected readonly do = doer(); protected readonly awake = signal<any>(null); protected readonly breathing = signal<any>(null); protected readonly bleeding = signal(false); protected readonly pulse = signal(''); protected readonly spo2 = signal(''); protected readonly note = signal('');
  protected async send() { if (await this.do.run('trip.state', { id: this.id(), awake: this.awake(), breathing: this.breathing(), bleeding: this.bleeding(), pulse: this.pulse() ? Number(this.pulse()) : null, spo2: this.spo2() ? Number(this.spo2()) : null, note: this.note() }, this.t('told'))) this.done.emit(); }
}

/** The driver's whole job on one screen: where to go, one big button for the next step, and the two people to call. */
@Component({ selector: 'sc-trips', imports: [UI, TripState], template: `<sc-page [heading]="t('trips')" [sub]="t('tripsToday', { x: got.data()?.today?.length ?? 0 })" [narrow]="true">@if (got.data(); as d) {
  @if (d.open[0]; as x) {<div class="ticket stack mid"><div class="row between wrap"><div class="row tight wrap">@if (x.urgent) {<sc-tag tone="bad" icon="alert">{{ t('emergency') }}</sc-tag>}@if (x.whenAt) {<sc-tag icon="calendar">{{ dayTime(x.whenAt) }}</sc-tag>}</div><p class="small soft num">{{ join(x.vehicle, x.code) }}</p></div>
    <div><p class="small soft">{{ t(x.way === 'in' ? 'toHospital' : 'toHome') }}</p><h2 class="where">{{ goal(x) }}</h2>@if (minutes(x) != null) {<p class="yellow w6">{{ minutes(x)! <= 1 ? t('anyMinute') : t('aboutMin', { x: minutes(x)! }) }}</p>}</div>
    <div class="cut-line" aria-hidden="true"></div>
    <p class="w6">{{ x.name }}@if (x.need) {<span class="soft">, {{ word('e_' + x.need) }}</span>}</p><p class="small soft">{{ join(x.move && word('mv_' + x.move), x.oxygen && t('needOxygen')) }}</p>@if (x.note) {<p>{{ x.note }}</p>}
    @if (x.ready && x.way === 'in') {<p class="ready"><sc-icon name="check" [size]="20" />{{ t('comeTo', { x: x.ready }) }}</p>}
    @if (x.status === 'moving') {<sc-field [label]="t('kmDriven')" keys="numeric" [max]="4" [(value)]="km" />}
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
    <button sc class="step" [full]="true" [icon]="x.status === 'moving' ? 'check' : 'ahead'" [busy]="do.busy()" (click)="step(x)">{{ word('st_' + next[x.status]) }}</button>
    <div class="two">@if (map(x, d); as m) {<a class="btn ghost" [href]="m" target="_blank" rel="noopener noreferrer"><sc-icon name="pin" [size]="20" />{{ t('openMap') }}</a>}<a class="btn ghost" [href]="'tel:' + x.phone"><sc-icon name="phone" [size]="20" />{{ t('callFamily') }}</a>@if (d.hospital.phone) {<a class="btn ghost" [href]="'tel:' + d.hospital.phone"><sc-icon name="phone" [size]="20" />{{ t('callHospital') }}</a>}</div></div>
    @if (x.way === 'in' && ['there', 'moving'].includes(x.status)) {<button type="button" class="card row tell" (click)="tell.set(x.id)"><sc-tile icon="care" [red]="!x.state" /><span class="grow lead w6">{{ t('tellTeam') }}</span>@if (x.state) {<sc-tag tone="good" icon="check">{{ t('told') }}</sc-tag>} @else {<sc-icon name="right" [size]="18" />}</button>}
  } @else {<sc-empty icon="ambulance">{{ t('noTrips') }}</sc-empty>}
  @if (d.open.length > 1) {<div class="list plate">@for (x of d.open.slice(1); track x.id) {<div><sc-tile icon="ambulance" [red]="x.urgent" /><div class="grow"><p class="w6">{{ x.name }}</p><p class="small muted">{{ x.address }}</p>@if (x.whenAt) {<p class="small w6">{{ dayTime(x.whenAt) }}</p>}</div><a class="btn quiet" [href]="'tel:' + x.phone" [attr.aria-label]="t('callFamily')"><sc-icon name="phone" /></a></div>}</div>}
  @if (d.today.length) {<div class="list plate">@for (x of d.today; track x.id) {<div><sc-icon name="check" class="good" /><div class="grow"><p class="w5">{{ x.name }}</p><p class="small muted">{{ join(x.vehicle, x.km + ' km') }}</p></div><p class="num muted">{{ clockTime(x.doneAt) }}</p></div>}</div>}
  } @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (tell(); as id) {<sc-sheet [heading]="t('tellTeam')" (closed)="tell.set(null)"><sc-trip-state [id]="id" (done)="tell.set(null)" /></sc-sheet>}`,
  styles: `.where { font-size: 26px; line-height: 1.2; } .cut-line { margin-block: 6px; } .ready { display: flex; align-items: center; gap: 12px; background: rgb(255 255 255 / .1); border-radius: 16px; padding: 12px 16px; font-weight: 700; } .ready sc-icon { color: var(--sun); } .step { min-height: 72px !important; font-size: 20px; border-radius: 36px; } .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; } .ghost { background: rgb(255 255 255 / .14); color: #fff; min-height: 52px; padding-inline: 12px; } .tell { display: flex; min-height: 72px; } sc-field { --ink2: var(--on-brand); --well: #fff; } sc-field ::ng-deep input { color: var(--ink); }` })
export class Trips extends View {
  protected readonly got = load('trips.mine'); protected readonly do = doer(); protected readonly km = signal(''); protected readonly tell = signal<string | null>(null); protected readonly next = NEXT; private readonly where = inject(Whereabouts);
  protected goal(x: Trip) { const toUs = (x.way === 'in') === (x.status === 'moving'); return toUs ? this.got.data()!.hospital.name : x.address || this.t('landmark'); }
  protected map(x: Trip, d: Out<'trips.mine'>) { const toUs = (x.way === 'in') === (x.status === 'moving'); return wayTo(toUs ? d.hospital : x); }
  protected minutes(x: Trip) { return x.etaAt && ['sent', 'going', 'moving'].includes(x.status) && x.etaAt - now() < 5_400_000 ? Math.max(0, Math.ceil((x.etaAt - now()) / 60_000)) : null; }
  protected async step(x: Trip) {
    const to = NEXT[x.status];
    if (!await this.do.run('trip.step', { id: x.id, to, ...(to === 'done' && this.km() ? { km: Number(this.km()) } : {}) }, this.t(('st_' + to) as Word))) return;
    // The step is saved at once. Where the ambulance is follows a moment later.
    if (to === 'done') this.km.set(''); else if (!this.where.sample) { const p = await this.where.find(); if (p) this.app.call('trip.place', { id: x.id, ...p }).catch(() => {}); }
  }
  private readonly onRoad = computed(() => { const x = this.got.data()?.open[0]; return x && ['going', 'moving'].includes(x.status) ? x.id as string : null; });
  constructor() {
    super();
    // While a trip is open, and only then, the hospital hears where the ambulance is.
    effect(stop => { const id = this.onRoad(); if (!id || this.where.sample) return; const i = setInterval(async () => { const p = await this.where.find(); if (p) this.app.call('trip.place', { id, ...p }).catch(() => {}); }, 30_000); stop(() => clearInterval(i)); });
  }
}
