import { Component, computed, signal } from '@angular/core';
import { plural } from '../../core/format';
import { load } from '../../core/load';
import { UI, View } from '../../ui';
import { Bars, Figure, short } from './parts';

/** A month or a year in totals, compared with the same days before it. */
@Component({ selector: 'sc-reports', imports: [UI, Bars, Figure], template: `<sc-page heading="Money received" [deep]="true" [big]="got.data() ? short(received()) : ''" [sub]="got.data() ? short(got.data()!.totals.billed) + ' billed, ' + short(got.data()!.totals.spent) + ' spent' : ''"><sc-pick label="Period" [(value)]="period" [options]="[['month', 'This month'], ['last', 'Last month'], ['year', 'This financial year']]" />
  @if (got.data(); as d) {<p class="muted">{{ dayName(d.from) }} to {{ dayName(d.to - 1) }}. Totals only, with no patient names.{{ !d.before.billed && !d.before.outpatients ? ' There is nothing recorded for ' + was() + ' to compare with.' : '' }}</p>
  <div class="stats"><sc-figure icon="bill" label="Billed" [lit]="true" [value]="short(d.totals.billed)" [note]="change(d.totals.billed, d.before.billed)" /><sc-figure icon="wallet" label="Money received" [value]="short(received())" [note]="short(d.totals.fromInsurers) + ' of it from insurers'" /><sc-figure icon="box" label="Spent" [value]="short(d.totals.spent)" [note]="change(d.totals.spent, d.before.spent)" /><sc-figure icon="chart" label="Received less spent" [value]="short(received() - d.totals.spent)" note="Only what is recorded in this app" [bad]="received() < d.totals.spent" /></div>
  <div class="stats"><sc-figure icon="doctor" label="Outpatients" [value]="'' + d.totals.outpatients" [note]="change(d.totals.outpatients, d.before.outpatients)" /><sc-figure icon="bed" label="Admitted" [value]="'' + d.totals.admitted" [note]="change(d.totals.admitted, d.before.admitted)" /><sc-figure icon="door" label="Went home" [value]="'' + d.totals.wentHome" /><sc-figure icon="clock" label="Average stay" [value]="d.totals.stayDays == null ? 'No data yet' : d.totals.stayDays + ' days'" />@if (d.ambulance; as a) {<sc-figure icon="ambulance" label="Ambulance trips" [value]="'' + a.trips" [note]="a.urgent + ' emergencies' + (a.minutes == null ? '' : ', reached in ' + a.minutes + ' min on average')" />}</div>
  <div class="columns"><div class="stack wide"><sc-section heading="What was billed"><sc-bars [rows]="d.billedBy" empty="Nothing billed yet" /></sc-section>
    <sc-section heading="Doctors"><div class="list">@for (x of d.doctors; track x.id) {<div><div class="grow"><p class="w5">{{ x.name }}</p><p class="small muted">{{ x.dept }}</p></div><p class="num muted">{{ x.opd }} seen, {{ x.ipd }} admitted</p></div>} @empty {<p class="muted">No visits yet</p>}</div></sc-section></div>
   <div class="stack wide"><sc-section heading="Where money went"><sc-bars [rows]="d.spentBy" empty="No spending recorded" /></sc-section><sc-section heading="How patients paid"><sc-bars [rows]="d.paidBy" empty="No payments yet" /></sc-section>
    <sc-section heading="Insurers"><div class="list">@for (x of d.insurers; track x.name) {<div><div class="grow"><p class="w5">{{ x.name }}</p><p class="small muted">{{ plural(x.claims, 'claim') }}{{ x.rejected ? ', ' + x.rejected + ' refused' : '' }}</p></div><div class="end"><p class="small muted">Still owes</p><p class="num w6">{{ rupees(x.owed) }}</p></div></div>} @empty {<p class="muted">No claims yet</p>}</div></sc-section></div></div>
  } @else {<sc-loading [error]="got.error()" />}</sc-page>`, styles: `.list .end { text-align: end; }` })
export class Reports extends View {
  protected readonly period = signal<'month' | 'last' | 'year'>('month'); protected readonly got = load('reports.get', () => ({ period: this.period() })); protected readonly short = short; protected readonly plural = plural;
  protected readonly was = computed(() => ({ year: 'the same months last year', last: 'the month before', month: 'the same days last month' })[this.period()]);
  protected readonly received = computed(() => { const t = this.got.data()?.totals; return t ? t.fromPatients + t.fromInsurers : 0; });
  protected change(now: number, before: number) { return !before || now > before * 6 ? undefined : now === before ? `Same as ${this.was()}` : `${now > before ? 'Up' : 'Down'} ${Math.round(100 * Math.abs(now - before) / before)}% on ${this.was()}`; }
}
