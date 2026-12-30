import { Component, computed, signal } from '@angular/core';
import { load } from '../../core/load';
import { UI, View } from '../../ui';
import { MyInsurance } from '../insurance/my-insurance';
import { BillView, PastBills } from './bill-view';

/** The family's bill: the visit happening now, or an earlier one. */
@Component({ selector: 'sc-my-bill', imports: [UI, BillView, MyInsurance, PastBills], template: `@if (home.data(); as d) {
  @if (old() ?? d.visit?.id; as id) {<sc-bill-view [visitId]="id" [back]="!!old()" [past]="old() ? [] : ended()" [cover]="!old() && cover()" (goBack)="old.set(null)" (pick)="old.set($event)" />}
  @else {<sc-page [heading]="t('bill')" [kick]="app.hat()?.name">@if (ended().length) {<sc-past-bills [list]="ended()" (open)="old.set($event)" />} @else {<sc-empty icon="bill">Bills will appear here once you check in</sc-empty>}@if (cover()) {<sc-my-insurance [patientId]="pid()!" />}</sc-page>}
  } @else {<sc-loading [error]="home.error()" />}` })
export class MyBill extends View {
  protected readonly home = load('home', this.ofPatient);
  private readonly care = load('care', () => { const h = this.app.hat(); return h?.patientId && (h.type === 'patient' || h.canMedical) ? { patientId: h.patientId } : null; });
  protected readonly old = signal<string | null>(null); protected readonly ended = computed(() => this.care.data()?.visits ?? []);
  protected readonly cover = computed(() => !!this.home.data()?.access.pay && this.app.has('insurance'));
}
