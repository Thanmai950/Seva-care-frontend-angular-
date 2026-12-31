import { Component, computed, signal } from '@angular/core';
import { load } from '../../core/load';
import { UI, View, type IconName } from '../../ui';
import type { Word } from '@server/words';
import { Book, type Booked } from './book';

/** Booking a doctor, and the token that comes out of it. */
@Component({ selector: 'sc-book-page', imports: [UI, Book], template: `
  @if (made(); as v) {<sc-page [heading]="t('booked')" [narrow]="true">
    <div class="ticket" role="status"><div class="row between top"><div><sc-tag tone="good" icon="check">{{ t('booked') }}</sc-tag><p class="soft small at">{{ app.info()?.hospital }}</p><p class="number num">{{ t('token') }} {{ v.token_no }}</p></div>@if (home.data(); as d) {<sc-qr [text]="d.patient.uhid" [size]="92" />}</div>
      <div class="cut-line" aria-hidden="true"></div>
      @if (doctor(); as d) {<div class="row"><sc-face [name]="d.name" [size]="52" /><div class="grow"><p class="lead w6">{{ d.name }}</p><p class="small soft">{{ d.dept }}</p></div></div>
      <div class="facts"><p class="row tight"><sc-icon name="calendar" [size]="18" />{{ v.date === today() ? t('dayToday') : fullDate(v.date) }}</p>@if (d.from) {<p class="row tight num"><sc-icon name="clock" [size]="18" />{{ hour(d.from) }} – {{ hour(d.to!) }}</p>}<p class="row tight"><sc-icon name="price" [size]="18" />{{ t('fee') }} <span class="num">{{ rupees(d.fee) }}</span></p></div>}</div>
    <sc-section [heading]="t('bring')"><ul class="list">@for (x of bring; track x[0]) {<li><sc-tile [icon]="x[1]" /><span class="w5">{{ t(x[0]) }}</span></li>}</ul></sc-section>
    <button sc [full]="true" (click)="app.go('home')">{{ t('seeQueue') }}</button><button sc="line" [full]="true" (click)="made.set(null)">{{ t('bookVisit') }}</button></sc-page>}
  @else {<sc-page [heading]="t('bookVisit')" [sub]="app.info()?.hospital">@if (pid(); as p) {<sc-book [patientId]="p" [wide]="true" (done)="show($event)" />}</sc-page>}`,
  styles: `.at { padding-top: 10px; } .facts { display: flex; flex-wrap: wrap; gap: 8px 24px; padding-top: 16px; } .facts sc-icon { color: var(--on-brand); } .number { font-size: 40px; font-weight: 700; line-height: 1.15; letter-spacing: -.02em; }` })
export class BookPage extends View {
  protected readonly made = signal<Booked | null>(null); protected readonly home = load('home', this.ofPatient);
  protected readonly doctor = computed(() => this.app.info()?.doctors.find(d => d.id === this.made()?.doctor_id));
  protected readonly bring: [Word, IconName][] = [['bringId', 'scan'], ['bringOld', 'file'], ['bringCard', 'shield']];
  protected show(v: Booked | null) { this.made.set(v); document.getElementById('main')?.scrollTo(0, 0); }
  protected hour(x: string) { return this.clockTime(Date.parse(`2026-01-01T${x}:00+05:30`)); }
}
