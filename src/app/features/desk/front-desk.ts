import { Component, computed, input, linkedSignal, output, signal, untracked } from '@angular/core';
import type { Row } from '@server/schema';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { Waiting } from '../billing/waiting';
import { Papers } from '../insurance/papers';
import { Book } from '../patient/book';
import { Admit, Emergency } from './admit';
import { BedPick } from './bed-pick';
import { EditPatient, PatientForm } from './patient-form';

@Component({ selector: 'sc-pass-check', imports: [UI], host: { class: 'stack' }, template: `<sc-field label="Pass code" [value]="code()" (valueChange)="code.set($event); r.set(null)" [upper]="true" [max]="8" />@if (r(); as x) {@if (x.ok) {<sc-notice tone="good" icon="check">{{ x.name }}, {{ x.relation.toLowerCase() }}. Allowed to visit {{ x.bed }}</sc-notice>} @else {<sc-notice>This pass is not valid now</sc-notice>}}@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="code().length < 6" [busy]="do.busy()" (click)="check()">Check</button>` })
class PassCheck extends View { protected readonly do = doer(); protected readonly code = signal(''); protected readonly r = signal<any>(null); protected async check() { this.r.set(await this.do.run('pass.check', { code: this.code() })); } }

/** Everything the front desk can do for one person. */
@Component({ selector: 'sc-patient-desk', imports: [UI, Admit, BedPick, Book, EditPatient, Papers], host: { class: 'stack' }, template: `@if (p().phone) {<div class="row between"><p class="muted">{{ join(p().uhid, p().phone) }}</p><a class="btn quiet" [href]="'tel:+91' + p().phone" [attr.aria-label]="'Call ' + p().name"><sc-icon name="phone" /></a></div>}
  <sc-pick label="What would you like to do?" [(value)]="mode" [options]="modes()" />
  @switch (mode()) {
    @case ('edit') {<sc-edit-patient [id]="p().id" (done)="done.emit()" />} @case ('book') {<sc-book [patientId]="p().id" (done)="done.emit()" />} @case ('admit') {<sc-admit [patientId]="p().id" (done)="done.emit()" />}
    @case ('move') {<sc-bed-pick [(value)]="bed" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!bed()" [busy]="do.busy()" (click)="move()">Move patient</button>}
  }<sc-section heading="Papers"><sc-papers [patientId]="p().id" /></sc-section>` })
class PatientDesk extends View {
  readonly p = input.required<Row>(); readonly stay = input<Row>(); readonly done = output<void>(); protected readonly do = doer(); protected readonly bed = signal<string | null>(null);
  protected readonly mode = linkedSignal<string, string>({ source: computed(() => this.p().id), computation: () => untracked(() => this.p().unknown ? 'edit' : this.stay() ? 'move' : 'book') });
  protected readonly modes = computed(() => [...(this.stay() ? [['move', 'Change bed'], ['book', 'Book a doctor']] : [['book', 'Book a doctor'], ...(this.app.has('wards') ? [['admit', 'Admit to a bed']] : [])]), ['edit', 'Correct details']] as [string, string][]);
  protected async move() { if (await this.do.run('visit.move', { visitId: this.stay()!.id, bedId: this.bed()! }, 'Moved')) this.done.emit(); }
}

/** Find someone, check them in, register them, or give them a bed. */
@Component({ selector: 'sc-front-desk', imports: [UI, Emergency, PassCheck, PatientDesk, PatientForm, Waiting], template: `<sc-page heading="Front desk" sub="Arrivals, new patients and beds"><div aside class="row wrap tight">@if (app.has('wards')) {<button sc="danger" icon="alert" (click)="open.set('emergency')">Emergency</button>}<button sc="plain" icon="shield" (click)="open.set('pass')">Check a pass</button><button sc icon="plus" (click)="open.set('new')">New patient</button></div>
  @if (got.data(); as d) {<div class="stats"><sc-stat label="Still expected" icon="calendar" [value]="coming().length" /><sc-stat label="Here now" icon="clock" [value]="here().length" />@if (beds.data()) {<sc-stat [lit]="true" label="Free beds" icon="bed" [value]="free()" [note]="'of ' + beds.data()!.length" />}<sc-stat label="In the wards" icon="family" [value]="d.ipd.length" /></div>
    <div class="card"><sc-search label="Find a patient" [(value)]="q" hint="Name, phone number or hospital number. A scanner can type it from the patient’s code" /></div>
    @if (found.data(); as f) {<div class="list">@for (p of f; track p.id) {<button type="button" (click)="pick.set(p)"><sc-face [name]="p.name" [size]="42" /><span class="grow"><span class="w6">{{ p.name }}</span><br /><span class="small muted">{{ join(p.uhid, p.phone) }}</span></span><sc-icon name="right" [size]="18" /></button>} @empty {<p class="muted">No match. Register them as a new patient</p>}</div>}
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
    <div class="now">
      <sc-section [heading]="'Expected today, ' + coming().length"><div class="list">@for (v of coming(); track v.id) {<div><sc-face [name]="v.patient.name" [size]="42" /><div class="grow"><p class="w6">{{ v.token }}. {{ v.patient.name }}</p><p class="small muted">{{ v.doctor }}</p></div><button sc [attr.aria-label]="'Check in ' + v.patient.name" [busy]="do.busy() === v.id" (click)="do.run('visit.arrive', { visitId: v.id }, 'Checked in', v.id)">Check in</button></div>} @empty {<p class="muted">Everyone with a booking has arrived</p>}</div></sc-section>
      <sc-section [heading]="'Here now, ' + here().length"><div class="list">@for (v of here(); track v.id) {<div><sc-face [name]="v.patient.name" [size]="42" /><div class="grow"><p class="w6">{{ v.token }}. {{ v.patient.name }}</p><sc-waiting [for]="v.waiting" /></div></div>}</div></sc-section>
      <sc-section [heading]="'In the wards, ' + d.ipd.length"><div class="list">@for (v of d.ipd; track v.id) {<button type="button" (click)="pick.set(v.patient)"><sc-face [name]="v.patient.name" [size]="42" /><span class="grow"><span class="row between"><span class="w6 grow">{{ v.patient.name }}</span><span class="num muted">{{ v.bed?.number }}</span></span>@if (v.patient.unknown) {<sc-tag tone="warn">Name needed</sc-tag>}<sc-waiting [for]="v.waiting" /></span></button>}</div></sc-section></div>
  } @else {<sc-loading [error]="got.error()" />}</sc-page>
  @switch (open()) {
    @case ('new') {<sc-sheet heading="New patient" (closed)="open.set(null)"><sc-patient-form label="Register" [busy]="do.busy()" [error]="do.error()" (saved)="register($event)" /></sc-sheet>}
    @case ('emergency') {<sc-sheet heading="Emergency patient" (closed)="open.set(null)"><sc-emergency (done)="open.set(null)" /></sc-sheet>}
    @case ('pass') {<sc-sheet heading="Check an attender pass" (closed)="open.set(null)"><sc-pass-check /></sc-sheet>}
  }
  @if (pick(); as p) {<sc-sheet [heading]="p.name" (closed)="pick.set(null)"><sc-patient-desk [p]="p" [stay]="stay()" (done)="pick.set(null)" /></sc-sheet>}`, styles: `.now { display: grid; gap: 14px; align-items: start; } @media (min-width: 680px) { .now { grid-template-columns: 1fr 1fr; } .now > :last-child { grid-column: 1 / -1; } } @media (min-width: 900px) { .now { gap: 20px; } } @media (min-width: 1200px) { .now { grid-template-columns: repeat(3, 1fr); } .now > :last-child { grid-column: auto; } }` })
export class FrontDesk extends View {
  protected readonly got = load('desk.today'); protected readonly beds = load('beds', () => this.app.has('wards') ? {} : null); protected readonly free = computed(() => (this.beds.data() ?? []).filter(b => b.status === 'free').length); protected readonly do = doer(); protected readonly open = signal<null | 'new' | 'pass' | 'emergency'>(null); /** From the search bar on top. */
  readonly find = input<string>(); protected readonly q = linkedSignal(() => this.find() ?? ''); protected readonly pick = signal<Row | null>(null);
  protected readonly found = load('patients.search', () => this.q().trim().length > 2 ? { q: this.q() } : null);
  protected readonly coming = computed(() => (this.got.data()?.opd ?? []).filter(v => v.status === 'booked')); protected readonly here = computed(() => (this.got.data()?.opd ?? []).filter(v => !['booked', 'ended'].includes(v.status)));
  protected readonly stay = computed(() => this.got.data()?.ipd.find(v => v.patient.id === this.pick()?.id));
  protected async register(f: any) { const p = await this.do.run('patient.create', f, 'Registered'); if (p) { this.open.set(null); this.pick.set(p); } }
}
