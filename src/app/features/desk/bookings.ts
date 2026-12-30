import { Component, computed, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { Row } from '@server/schema';
import { matches } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { Book } from '../patient/book';

/** The coming days. People whose doctor is away come first, because they need a call. */
@Component({ selector: 'sc-bookings', imports: [UI, NgTemplateOutlet, Book], template: `
  <ng-template #item let-b><div class="wrap"><div class="basis"><p class="w6">{{ b.token }}. {{ b.patient.name }}</p><p class="small muted">{{ b.away ? dateLabel(b.date) + '. ' : '' }}{{ b.doctor.name }}{{ b.reason ? '. ' + b.reason : '' }}</p></div><div class="row tight">@if (b.patient.phone) {<a class="btn quiet" [href]="'tel:+91' + b.patient.phone" [attr.aria-label]="'Call ' + b.patient.name"><sc-icon name="phone" /></a>}<button sc="quiet" [attr.aria-label]="'Move booking for ' + b.patient.name" (click)="move.set(b)">Move</button><sc-sure kind="quiet" label="Cancel" [a11y]="'Cancel booking for ' + b.patient.name" sure="Yes, cancel it" [busy]="do.busy() === b.id" (done)="do.run('visit.cancel', { visitId: b.id }, 'Booking cancelled', b.id)" /></div></div></ng-template>
  <sc-page heading="Bookings" [big]="got.data() ? '' + got.data()!.length : ''" sub="booked in the coming days" [alert]="away().length ? away().length + ' to move' : null">@if (got.data(); as d) {
    @if (d.length > 6) {<sc-search [(value)]="q" label="Find a booking" hint="Name or phone number" />}@if (doctors().length > 2) {<sc-pick label="Doctor" [(value)]="doctor" [options]="doctors()" />}@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
    @if (away().length) {<sc-section [heading]="'Doctor is away, ' + away().length + ' to move'"><sc-notice tone="warn">Call these people and move them to another day or doctor</sc-notice><div class="list">@for (b of away(); track b.id) {<ng-container *ngTemplateOutlet="item; context: { $implicit: b }" />}</div></sc-section>}
    @for (g of days(); track g.day) {<sc-section [heading]="g.day === today() ? 'Today' : dateLabel(g.day)"><div class="list">@for (b of g.list; track b.id) {<ng-container *ngTemplateOutlet="item; context: { $implicit: b }" />}</div></sc-section>}
    @if (!list().length) {<sc-empty icon="calendar">{{ d.length ? 'No booking matches' : 'No bookings yet. Book a doctor from the front desk' }}</sc-empty>}
  } @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (move(); as m) {<sc-sheet [heading]="'Move ' + m.patient.name" (closed)="move.set(null)"><sc-book [patientId]="m.patient.id" [moving]="$any(m)" (done)="move.set(null)" /></sc-sheet>}` })
export class Bookings extends View {
  protected readonly got = load('bookings.list'); protected readonly do = doer(); protected readonly q = signal(''); protected readonly doctor = signal<string>('all'); protected readonly move = signal<Row | null>(null);
  protected readonly list = computed<Row[]>(() => (this.got.data() ?? []).filter(b => (this.doctor() === 'all' || b.doctor.id === this.doctor()) && matches(this.q(), b.patient.name, b.patient.phone)));
  protected readonly away = computed(() => this.list().filter(b => b.away)); protected readonly days = computed(() => { const l = this.list().filter(b => !b.away); return [...new Set(l.map(b => b.date as string))].map(day => ({ day, list: l.filter(b => b.date === day) })); });
  protected readonly doctors = computed(() => [['all', 'Everyone'] as [string, string], ...(this.app.info()?.doctors ?? []).filter(d => this.got.data()?.some(b => b.doctor.id === d.id)).map(d => [d.id, d.name] as [string, string])]);
}
