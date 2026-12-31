import { Component, computed } from '@angular/core';
import type { Row } from '@server/schema';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { TestRoom } from '../tests/test-room';

/** What doctors have ordered from the pharmacy, the oldest first. */
@Component({ selector: 'sc-medicines', imports: [UI], template: `<sc-page heading="Medicines" [big]="got.data() ? '' + todo().length : ''" sub="waiting to be given out" [alert]="late() ? late() + ' late' : null">@if (got.data(); as d) {@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  @if (d.returns.length) {<sc-section heading="Going home: take back unused medicines">@for (v of d.returns; track v.id) {<div class="card"><div class="row between wrap"><div class="basis"><p class="w6">{{ join(v.patient.name, v.bed?.number) }}</p><p class="muted">{{ unused(v) }}</p></div><button sc="line" [busy]="do.busy() === v.id" (click)="do.run('returns.accept', { visitId: v.id }, 'Done. Billing has been told', v.id)">{{ v.unused.length ? 'Returned, credit the bill' : 'Nothing to return' }}</button></div></div>}</sc-section>}
  <sc-section [heading]="'Waiting, ' + todo().length">@if (todo().length) {<div class="list">@for (o of todo(); track o.id) {<div class="wrap"><div class="basis"><p class="w6 lead">{{ o.name }}</p><p class="muted">{{ o.patient.name }}, {{ o.bed ? o.bed.number : 'outpatient' }}</p>
    <p class="small" [class]="o.stock < o.need ? 'small bad-text' : 'small muted'">{{ o.need }} needed, {{ o.stock }} in stock. {{ o.details.dose }} at {{ o.details.times?.join(', ') }} for {{ o.details.days }} days</p>@if (o.patient.allergies.length) {<p class="small w5 bad-text">Allergic to {{ o.patient.allergies.join(', ') }}</p>}</div>
    <div class="row tight"><sc-wait [from]="o.created_at" [limit]="15" />
    <button sc [attr.aria-label]="'Given out: ' + o.name + ' for ' + o.patient.name" [busy]="do.busy() === o.id" (click)="do.run('order.dispense', { id: o.id }, 'Added to the bill', o.id)">Given out</button></div></div>}</div>} @else {<sc-empty>Nothing waiting</sc-empty>}</sc-section>
  @if (done().length) {<sc-section heading="Finished">@for (o of done(); track o.id) {<div class="row between"><p class="muted grow">{{ o.name }}, {{ o.patient.name }}</p><p class="small muted">{{ dayTime(o.done_at) }}</p></div>}</sc-section>}} @else {<sc-loading [error]="got.error()" />}</sc-page>` })
class Medicines extends View {
  protected readonly got = load('orders.list'); protected readonly do = doer();
  protected readonly todo = computed(() => (this.got.data()?.orders ?? []).filter(o => o.status !== 'done')); protected readonly done = computed(() => (this.got.data()?.orders ?? []).filter(o => o.status === 'done'));
  protected readonly late = computed(() => this.todo().filter(o => this.since(o.created_at) > 15).length);
  protected unused(v: Row) { return v.unused.length ? v.unused.map((u: Row) => `${u.qty} × ${u.name}`).join(', ') : 'Nothing to return'; }
}

/** What waits for this desk: medicines at the pharmacy, tests in the lab, scans in the X-ray and scan room. */
@Component({ selector: 'sc-orders', imports: [Medicines, TestRoom], template: `@if (role() === 'pharmacy') {<sc-medicines />} @else {<sc-test-room />}` })
export class Orders extends View {}
