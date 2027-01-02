import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { doer, load } from '../../core/load';
import { Whereabouts } from '../../core/place';
import { now, UI, View } from '../../ui';
import { SampleNote } from '../welcome/sample-note';
import { BookAmbulance } from './later';
import { Call108, FirstAid, Near, NEEDS, TripCard, type Need } from './parts';

/**
 * Help in an emergency, for anyone. Calling 108 comes first, because it needs nothing but a phone. Below it, one press asks the nearest
 * connected hospital for an ambulance, and the same page then follows it. Without signing in, /sos shows the numbers and the first aid.
 */
@Component({ selector: 'sc-sos', imports: [UI, BookAmbulance, Call108, FirstAid, Near, RouterLink, SampleNote, TripCard], template: `<sc-page [heading]="t('sos')" [sub]="t('sosSub')" [back]="!inside" (goBack)="app.go('')">@if (!inside) {<sc-sample-note />}<sc-call-108 />
  @if (near.data(); as n) {<div class="columns"><div class="stack loose">
    @for (x of soon(); track x.id) {<sc-trip [trip]="x" />}
    @if (inside && n.fares) {<button type="button" class="card row later" (click)="book.set(true)"><sc-tile icon="calendar" /><span class="grow"><span class="lead w6 block">{{ t('bookLater') }}</span><span class="small muted block">{{ t('bookLaterSub') }}</span></span><sc-icon name="right" [size]="18" /></button>}
    @if (!inside) {<div class="card stack"><p class="lead w6">{{ t('signToSend') }}</p><p class="muted">{{ t('shareNote') }}</p><a class="btn main full" routerLink="/signin"><sc-icon name="ambulance" [size]="20" />{{ t('signToSend') }}</a><button sc="line" icon="pin" [busy]="where.busy()" (click)="where.find()">{{ t('myPlace') }}</button>@if (where.failed()) {<p class="small">{{ t('placeOff') }}</p>}</div>}
    @else if (!urgent()) {<div class="card stack ask">
      <sc-pick [label]="t('whatHappened')" [(value)]="need" [options]="needs()" />
      @if (people().length > 1) {<sc-pick [label]="t('whoFor')" [(value)]="who" [options]="people()" />} @if (!who()) {<sc-field [label]="t('theirName')" [(value)]="name" [max]="80" />}
      <div class="stack tight"><span class="label">{{ t('whereComing') }}</span>@if (where.place()) {<p class="found"><sc-icon name="pin" [size]="20" /><span><b>{{ t('placeFound') }}</b>@if (where.sample) {<span class="small muted block">Sample hospital: a place in Bengaluru, 2 km away</span>}</span></p>} @else {<button sc="line" icon="pin" [full]="true" [busy]="where.busy()" (click)="where.find()">{{ t('myPlace') }}</button>}@if (where.failed()) {<sc-notice tone="warn" icon="pin">{{ t('placeOff') }}</sc-notice>}</div>
      <sc-field [label]="t('landmark')" [(value)]="address" [max]="300" /><sc-field [label]="t('callOn')" keys="tel" prefix="+91" [max]="14" [(value)]="phone" />
      @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
      @if (n.best || chosen()) {<sc-sure class="full send" icon="ambulance" [full]="true" [label]="chosen() ? t('sendFrom', { x: chosen()!.name }) : t('sendNearest')" [sure]="t('sureSend')" [busy]="do.busy()" [off]="phone().length < 10 || !(where.place() || address().trim())" (done)="send()" />} @else {<sc-notice>{{ t('allOut') }}</sc-notice>}
      <p class="small muted">{{ t('shareNote') }} {{ t('payAfter') }}</p></div>}
    @for (x of ahead(); track x.id) {<sc-trip [trip]="x" />}
  </div><div class="stack loose">
    @if (urgent(); as u) {<sc-first-aid [need]="u.need ?? 'other'" />}
    <sc-near [near]="n" [choose]="inside && !urgent()" [(value)]="hospital" />
    @if (!urgent()) {<sc-first-aid [need]="need()" />}
    @if (past().length) {<sc-section [heading]="t('earlierTrips')"><div class="list">@for (x of past(); track x.id) {<div><sc-tile icon="ambulance" /><div class="grow"><p class="w6">{{ x.name }}, {{ dayTime(x.doneAt ?? x.createdAt) }}</p><p class="small muted">{{ x.hospital }}. {{ x.status === 'cancelled' ? join(t('a_cancelled'), x.reason) : t(x.way === 'in' ? 'toHospital' : 'toHome') }}</p>@if (x.fare) {<p class="small w6">{{ t(x.paid ? 'farePaid' : x.onBill ? 'fareBill' : 'fareIs', { x: rupees(x.fare) }) }}</p>}</div></div>}</div></sc-section>}
  </div></div>} @else {<sc-loading [error]="near.error()" /><sc-first-aid />}</sc-page>
  @if (book() && near.data()?.fares; as f) {<sc-sheet [heading]="t('bookLater')" (closed)="book.set(false)"><sc-book-ambulance [fares]="f" [people]="people()" (done)="book.set(false)" /></sc-sheet>}`,
  styles: `.card { display: flex; } .block { display: block; } .found { display: flex; align-items: center; gap: 12px; background: var(--good-soft); color: var(--brand-dark); border-radius: 16px; padding: 12px 16px; } .found sc-icon { color: var(--brand); } .later { flex-direction: row; } .send { display: block; } .send ::ng-deep .btn { min-height: 60px; font-size: 18px; border-radius: 30px; }` })
export class Sos extends View {
  /** /sos is open to everyone, /emergency is the same page inside the app. */
  protected readonly inside = inject(ActivatedRoute).snapshot.url[0]?.path !== 'sos'; protected readonly where = inject(Whereabouts); protected readonly do = doer();
  protected readonly near = load('emergency.near', () => this.where.place() ?? {}); private readonly mine = load('ambulance.mine', () => (this.inside ? {} : null));
  private readonly open = computed(() => this.mine.data()?.open ?? []);
  /** What is happening now stays on top. A trip booked for another time must not push the emergency down. */
  protected readonly soon = computed(() => this.open().filter(x => !this.far(x))); protected readonly ahead = computed(() => this.open().filter(x => this.far(x))); private readonly far = (x: { whenAt: number | null; status: string }) => !!x.whenAt && x.whenAt > now() + 3_600_000 && ['asked', 'sent'].includes(x.status);
  protected readonly past = computed(() => this.mine.data()?.past ?? []); protected readonly urgent = computed(() => this.open().find(x => x.urgent) ?? null);
  protected readonly needs = computed(() => NEEDS.map(n => [n, this.word('e_' + n)] as [string, string])); protected readonly need = signal<Need | null>(null);
  /** The patients this person is or looks after, and someone else, who may be a stranger on the road. */
  protected readonly people = computed<[string, string][]>(() => { const own = this.app.hats().filter(h => h.patientId).map(h => [h.patientId!, h.type === 'patient' ? this.app.me()?.name ?? h.name : h.name] as [string, string]); return [...new Map(own).entries(), ['', this.t('someoneElse')]]; });
  protected readonly who = signal(''); protected readonly name = signal(''); protected readonly address = signal(''); protected readonly phone = signal((this.app.me()?.phone ?? '').replace(/^\+?91(?=\d{10}$)/, '')); /** Home and the menu can open the booking at once. */ protected readonly book = signal(this.inside && inject(ActivatedRoute).snapshot.queryParamMap.has('book'));
  protected readonly hospital = signal<string | null>(null); protected readonly chosen = computed(() => this.near.data()?.hospitals.find(h => h.id === this.hospital() && h.free) ?? null);
  constructor() { super(); void this.where.quietly(); effect(() => { const p = this.pid(); untracked(() => this.who.set(p ?? '')); }); }
  protected async send() {
    const id = this.who(), name = id ? this.people().find(x => x[0] === id)?.[1] : this.name().trim();
    const r = await this.do.run('ambulance.ask', { urgent: true, need: this.need() ?? undefined, patientId: id || undefined, name: name || 'Name not known', phone: this.phone(), address: this.address().trim() || undefined, ...(this.where.place() ?? {}), hospital: this.chosen()?.id }, this.t('ambAsked'));
    if (r) { this.hospital.set(null); document.getElementById('main')?.scrollTo({ top: 0 }); }
  }
}
