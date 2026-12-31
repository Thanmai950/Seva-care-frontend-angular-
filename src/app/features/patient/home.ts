import { Component, computed, signal } from '@angular/core';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { AskCard } from '../insurance/ask-card';
import { Book, type Moving } from './book';
import { HelpState } from './help-state';
import { TestCard } from '../tests/track';
import { Now } from './now';

/** The first screen for patients and attenders: what happens now, the way home, and anything that needs them. */
@Component({ selector: 'sc-home', imports: [UI, AskCard, Book, HelpState, Now, TestCard], template: `
  @if (got.data(); as d) {<sc-page [deep]="true"><sc-now hero [data]="d" />
    <div class="columns"><div class="stack loose">
      @if (d.visit?.doctor; as x) {<div class="card row"><sc-face [name]="x.name" [lit]="true" /><div class="grow"><p class="w6">{{ x.name }}</p><p class="small muted">{{ join(x.dept, d.visit!.place) }}</p></div>@if (d.visit!.status === 'booked') {<sc-tag tone="good">{{ t('token') }} {{ d.visit!.token }}</sc-tag>}</div>}
      @if (d.claim?.ask && d.access.pay) {<sc-ask-card [patientId]="pid()!" [ask]="d.claim!.ask!" [kinds]="d.claim!.askKinds" />}
      @if (d.tests.length) {<sc-section [heading]="t('testsTitle')">@for (x of d.tests; track x.id) {<sc-test [test]="x" [fresh]="true" />}</sc-section>}
      @if (meds().length) {<sc-section [heading]="t('todayMeds')"><div class="list">@for (m of meds(); track m.id) {<div><sc-tile icon="pill" /><div class="grow"><p class="w5">{{ m.name }}</p><p class="small muted">{{ times(m.details) }}</p></div>@if (m.next) {<sc-tag [icon]="'clock'">{{ clockTime(m.next) }}</sc-tag>}</div>}</div></sc-section>}
      @if (d.upcoming.length) {<sc-section [heading]="t('upcoming')"><div class="list">@for (u of d.upcoming; track u.id) {<div class="wrap"><div class="basis"><p class="w6">{{ u.doctor?.name }}</p><p class="small muted">{{ dateLabel(u.date) }}. {{ t('token') }} {{ u.token }}</p></div><div class="row tight"><button sc="quiet" (click)="move.set($any(u))">{{ t('changeDay') }}</button><sc-sure kind="quiet" [label]="t('cancel')" [sure]="t('cancel') + '?'" [busy]="do.busy()" (done)="do.run('visit.cancel', { visitId: u.id }, 'Booking cancelled')" /></div></div>}</div>@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}</sc-section>}
      <button sc="line" class="full" icon="calendar" (click)="book.set(true)">{{ t('bookVisit') }}</button></div>
      <div class="stack loose">
        @if (d.operation; as o) {<sc-section [heading]="t('operation')"><div class="op" [class.over]="o.status === 'done'">@if (o.name) {<p class="w6">{{ o.name }}</p>}<p aria-live="polite">{{ o.status === 'planned' ? t('opPlanned', { x: dayTime(o.startAt) }) : o.status === 'running' ? t('opRunning', { x: clockTime(o.startAt), y: o.minutes }) : t('opDone', { x: dayTime(o.endedAt!) }) }}</p></div></sc-section>}
        @if (d.claim?.query) {<sc-notice tone="warn" icon="shield">The insurer has a question: {{ d.claim!.query }}. Our insurance desk is replying</sc-notice>}
        @if (d.note; as n) {<sc-section [heading]="t('fromDoctor')"><div class="panel stack tight"><p class="lead">{{ n.text }}</p><p class="small muted">{{ n.by }}, {{ dayTime(n.at) }}</p></div></sc-section>}
        @if (d.money; as m) {<sc-section [heading]="t('bill')"><div class="row between"><p class="muted">{{ t('total') }}</p><p class="num w5">{{ rupees(m.total) }}</p></div>@if (m.status !== 'none') {<div class="row between"><p class="muted">{{ t('insurancePays') }}</p><p class="num w5">{{ rupees(m.insurer) }}</p></div>}<div class="row between"><p class="w6">{{ t('toPay') }}</p><p class="num w6 lead">{{ rupees(m.due > 0 ? m.due : 0) }}</p></div><button sc="plain" (click)="app.go('bill')">{{ t('seeBill') }}</button></sc-section>}
        @if (d.tasks.length) {<sc-section [heading]="t('help')">@for (x of d.tasks; track x.id) {<sc-help-state [task]="x" />}</sc-section>}
        @if (d.steps.length) {<sc-section [heading]="t('journey')"><sc-line [steps]="d.steps" /></sc-section>}
      </div></div>
    </sc-page>
    @if (book()) {<sc-sheet [heading]="t('bookVisit')" (closed)="book.set(false)"><sc-book [patientId]="pid()!" (done)="book.set(false)" /></sc-sheet>}
    @if (move(); as m) {<sc-sheet [heading]="t('changeDay')" (closed)="move.set(null)"><sc-book [patientId]="pid()!" [moving]="m" (done)="move.set(null)" /></sc-sheet>}
  } @else {<sc-loading [error]="got.error()" />}`, styles: `.op { border-left: 6px solid var(--sun); padding-left: 14px; } .op.over { border-color: var(--hair); }` })
export class Home extends View {
  protected readonly got = load('home', this.ofPatient); protected readonly do = doer(); protected readonly book = signal(false); protected readonly move = signal<Moving | null>(null);
  private readonly care = load('care', () => { const patientId = this.pid(), h = this.app.hat(); return patientId && (h?.type === 'patient' || h?.canMedical) ? { patientId } : null; });
  protected times(d: any) { return d.times.map((x: string) => this.clockTime(Date.parse(`2026-01-01T${x}:00+05:30`))).join(', '); }
  protected readonly meds = computed(() => (this.care.data()?.medicines ?? []).slice(0, 5));
}
