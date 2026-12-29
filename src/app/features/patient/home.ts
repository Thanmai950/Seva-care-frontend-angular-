import { Component, signal } from '@angular/core';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { AskCard } from '../insurance/ask-card';
import { Book, type Moving } from './book';
import { HelpState } from './help-state';
import { Now } from './now';

/** The first screen for patients and attenders: what happens now, the way home, and anything that needs them. */
@Component({ selector: 'sc-home', imports: [UI, AskCard, Book, HelpState, Now], template: `
  @if (got.data(); as d) {<sc-page><sc-now [data]="d" (book)="book.set(true)" />
    <div class="columns"><div class="stack loose">@if (d.visit) {<sc-section [heading]="t('journey')"><sc-line [steps]="d.steps" /></sc-section>} @else {<sc-empty icon="calendar">{{ t('noVisit') }}</sc-empty>}</div>
      <div class="stack loose">
        @if (d.claim?.ask && d.access.pay) {<sc-ask-card [patientId]="pid()!" [ask]="d.claim!.ask!" [kinds]="d.claim!.askKinds" />}
        @if (d.operation; as o) {<sc-section [heading]="t('operation')"><div class="op" [class.over]="o.status === 'done'">@if (o.name) {<p class="w6">{{ o.name }}</p>}<p aria-live="polite">{{ o.status === 'planned' ? t('opPlanned', { x: dayTime(o.startAt) }) : o.status === 'running' ? t('opRunning', { x: clockTime(o.startAt), y: o.minutes }) : t('opDone', { x: dayTime(o.endedAt!) }) }}</p></div></sc-section>}
        @if (d.claim?.query) {<sc-notice tone="warn" icon="shield">The insurer has a question: {{ d.claim!.query }}. Our insurance desk is replying</sc-notice>}
        @if (d.note; as n) {<sc-section [heading]="t('fromDoctor')"><div class="panel stack tight"><p class="lead">{{ n.text }}</p><p class="small muted">{{ n.by }}, {{ dayTime(n.at) }}</p></div></sc-section>}
        @if (d.money; as m) {<sc-section [heading]="t('bill')"><div class="row between"><p class="muted">{{ t('total') }}</p><p class="num w5">{{ rupees(m.total) }}</p></div>@if (m.status !== 'none') {<div class="row between"><p class="muted">{{ t('insurancePays') }}</p><p class="num w5">{{ rupees(m.insurer) }}</p></div>}<div class="row between"><p class="w6">{{ t('toPay') }}</p><p class="num w6 lead">{{ rupees(m.due > 0 ? m.due : 0) }}</p></div><button sc="plain" (click)="app.go('bill')">{{ t('seeBill') }}</button></sc-section>}
        @if (d.tasks.length) {<sc-section [heading]="t('help')">@for (x of d.tasks; track x.id) {<sc-help-state [task]="x" />}</sc-section>}
        @if (d.upcoming.length) {<sc-section [heading]="t('upcoming')">@for (u of d.upcoming; track u.id) {<div class="card row between wrap"><div><p class="w6">{{ u.doctor?.name }}</p><p class="muted">{{ dateLabel(u.date) }}. {{ t('token') }} {{ u.token }}</p></div><div class="row tight"><button sc="quiet" (click)="move.set($any(u))">{{ t('changeDay') }}</button><sc-sure kind="quiet" [label]="t('cancel')" [sure]="t('cancel') + '?'" [busy]="do.busy()" (done)="do.run('visit.cancel', { visitId: u.id }, 'Booking cancelled')" /></div></div>}@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}</sc-section>}
      </div></div>
    @if (d.visit) {<button sc="quiet" icon="calendar" (click)="book.set(true)">{{ t('bookVisit') }}</button>}</sc-page>
    @if (book()) {<sc-sheet [heading]="t('bookVisit')" (closed)="book.set(false)"><sc-book [patientId]="pid()!" (done)="book.set(false)" /></sc-sheet>}
    @if (move(); as m) {<sc-sheet [heading]="t('changeDay')" (closed)="move.set(null)"><sc-book [patientId]="pid()!" [moving]="m" (done)="move.set(null)" /></sc-sheet>}
  } @else {<sc-loading [error]="got.error()" />}`, styles: `.op { border-left: 10px solid var(--line); padding-left: 16px; } .op.over { border-color: var(--hair); } .card { display: flex; }` })
export class Home extends View { protected readonly got = load('home', this.ofPatient); protected readonly do = doer(); protected readonly book = signal(false); protected readonly move = signal<Moving | null>(null); }
