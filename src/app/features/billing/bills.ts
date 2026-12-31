import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Row } from '@server/schema';
import { matches } from '../../core/format';
import { load } from '../../core/load';
import { UI, View } from '../../ui';
import { short } from '../board/parts';
import { BillView } from './bill-view';
import { Waiting } from './waiting';

/** All open bills. The ones that wait for the billing desk come first. */
@Component({ selector: 'sc-bills', imports: [UI, BillView, RouterLink, Waiting], template: `
  @if (id(); as open) {<sc-bill-view [visitId]="open" [back]="true" [desk]="{ ready: ready() }" (goBack)="app.go('bills')" />} @else {<sc-page heading="Bills" [sub]="app.info()?.hospital">@if (got.data(); as all) {
    <div class="stats"><sc-stat [lit]="true" label="Left to collect" icon="wallet" [value]="short(owed())" /><sc-stat label="Open bills" icon="bill" [value]="all.length - closed()" /><sc-stat label="For you now" icon="tasks" [value]="yours()" [note]="yours() ? 'At the top of the list' : 'Nothing waiting'" [tone]="yours() ? 'bad' : 'good'" /><sc-stat label="Advances held" icon="check" [value]="short(held())" /></div>
    @if (all.length > 6) {<sc-search [(value)]="q" label="Find a bill" hint="Name, bed or hospital number" />}
    <div class="list">@for (v of list(); track v.id) {<a class="line-up" [routerLink]="['/bills', v.id]"><span class="who row"><sc-face [name]="v.patient.name" [size]="42" /><span class="grow"><span class="w6 block">{{ v.patient.name }}</span><span class="small muted">{{ v.bed ? v.bed.number : 'Token ' + v.token }}, {{ v.patient.uhid }}</span></span></span>
      <span class="state">@if (v.ended) {<sc-tag tone="good" icon="check">Paid and closed</sc-tag>} @else {<sc-waiting [for]="v.waiting" />}</span>
      <span class="money"><span><span class="small muted block">Total</span><span class="num">{{ rupees(v.total) }}</span></span><span class="end"><span class="small muted block">{{ v.due < 0 ? 'Advance held' : 'Left to pay' }}</span><span class="num w6">{{ rupees(v.due < 0 ? -v.due : v.due) }}</span></span></span></a>}</div>
    @if (!all.length) {<sc-empty>No open bills</sc-empty>}} @else {<sc-loading [error]="got.error()" />}</sc-page>}`,
  styles: `.block { display: block; } .line-up { flex-wrap: wrap; } .who, .state { flex: 1 1 100%; } .money { flex: 1; display: flex; justify-content: space-between; gap: 24px; } @media (min-width: 900px) { .line-up { flex-wrap: nowrap; } .who { flex: 1; } .state { flex: 1.3; } .money { flex: 0 0 250px; } .money > span { flex: 1; text-align: end; } }` })
export class Bills extends View {
  readonly id = input<string>(); protected readonly got = load('bills.list'); protected readonly q = signal('');
  protected readonly short = short; protected readonly owed = computed(() => (this.got.data() ?? []).reduce((n, v) => n + Math.max(0, v.due), 0));
  protected readonly held = computed(() => (this.got.data() ?? []).reduce((n, v) => n + Math.max(0, -v.due), 0)); protected readonly closed = computed(() => (this.got.data() ?? []).filter(v => v.ended).length); protected readonly yours = computed(() => (this.got.data() ?? []).filter(v => this.rank(v) === 0).length);
  private rank(v: Row) { return v.waiting.some((w: Row) => w.holder === 'billing') ? 0 : v.ended ? 3 : v.locked ? 1 : 2; }
  protected readonly list = computed(() => (this.got.data() ?? []).filter(v => matches(this.q(), v.patient.name, v.patient.uhid, v.bed?.number)).sort((a, b) => this.rank(a) - this.rank(b)));
  protected readonly ready = computed(() => !!this.got.data()?.find(v => v.id === this.id())?.waiting.some((w: Row) => w.key === 'final_bill'));
}
