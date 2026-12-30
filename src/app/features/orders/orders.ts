import { Component, computed, input, output, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

@Component({ selector: 'sc-result-form', imports: [UI], host: { class: 'stack' }, template: `<sc-field label="Result" [many]="true" [(value)]="result" hint="Numbers with units and the usual range" /><sc-field label="What it means, in plain words (optional)" [many]="true" [(value)]="plain" hint="The patient reads this first" /><sc-toggle label="Outside the usual range" hint="Alerts the doctor right away" [(value)]="flagged" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!result().trim()" [busy]="do.busy()" (click)="send()">Send result</button>` })
class ResultForm extends View { readonly id = input.required<string>(); readonly done = output<void>(); protected readonly do = doer(); protected readonly result = signal(''); protected readonly plain = signal(''); protected readonly flagged = signal(false); protected async send() { if (await this.do.run('order.result', { id: this.id(), result: this.result(), plain: this.plain(), flagged: this.flagged() }, 'Result sent')) this.done.emit(); } }

/** What doctors have ordered, the oldest first: medicines at the pharmacy, tests at the lab. */
@Component({ selector: 'sc-orders', imports: [UI, ResultForm], template: `<sc-page [heading]="lab() ? 'Tests' : 'Medicines'" [big]="got.data() ? '' + todo().length : ''" [sub]="lab() ? 'waiting for a sample or a result' : 'waiting to be given out'" [alert]="late() ? late() + ' late' : null">@if (got.data(); as d) {@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  @if (d.returns.length) {<sc-section heading="Going home: take back unused medicines">@for (v of d.returns; track v.id) {<div class="card"><div class="row between wrap"><div class="basis"><p class="w6">{{ join(v.patient.name, v.bed?.number) }}</p><p class="muted">{{ unused(v) }}</p></div><button sc="line" [busy]="do.busy() === v.id" (click)="do.run('returns.accept', { visitId: v.id }, 'Done. Billing has been told', v.id)">{{ v.unused.length ? 'Returned, credit the bill' : 'Nothing to return' }}</button></div></div>}</sc-section>}
  <sc-section [heading]="'Waiting, ' + todo().length">@if (todo().length) {<div class="list">@for (o of todo(); track o.id) {<div class="wrap"><div class="basis"><p class="w6 lead">{{ o.name }}</p><p class="muted">{{ o.patient.name }}, {{ o.bed ? o.bed.number : 'outpatient' }}</p>
    @if (!lab()) {<p class="small" [class]="o.stock < o.need ? 'small bad-text' : 'small muted'">{{ o.need }} needed, {{ o.stock }} in stock. {{ o.details.dose }} at {{ o.details.times?.join(', ') }} for {{ o.details.days }} days</p>@if (o.patient.allergies.length) {<p class="small w5 bad-text">Allergic to {{ o.patient.allergies.join(', ') }}</p>}}</div>
    <div class="row tight"><sc-wait [from]="o.created_at" [limit]="lab() ? 60 : 15" />
    @if (!lab()) {<button sc [attr.aria-label]="'Given out: ' + o.name + ' for ' + o.patient.name" [busy]="do.busy() === o.id" (click)="do.run('order.dispense', { id: o.id }, 'Added to the bill', o.id)">Given out</button>}
    @else if (o.status === 'open') {<button sc="plain" [attr.aria-label]="take(o) + ' for ' + o.name + ', ' + o.patient.name" [busy]="do.busy() === o.id" (click)="do.run('order.take', { id: o.id }, undefined, o.id)">{{ take(o) }}</button>}
    @else {<button sc [attr.aria-label]="'Enter result for ' + o.name + ', ' + o.patient.name" (click)="result.set(o)">Enter result</button>}</div></div>}</div>} @else {<sc-empty>Nothing waiting</sc-empty>}</sc-section>
  @if (done().length) {<sc-section heading="Finished">@for (o of done(); track o.id) {<div class="row between"><p class="muted grow">{{ o.name }}, {{ o.patient.name }}</p><p class="small muted">{{ dayTime(o.done_at) }}</p></div>}</sc-section>}} @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (result(); as o) {<sc-sheet [heading]="o.name + ', ' + o.patient.name" (closed)="result.set(null)"><sc-result-form [id]="o.id" (done)="result.set(null)" /></sc-sheet>}` })
export class Orders extends View {
  protected readonly got = load('orders.list'); protected readonly do = doer(); protected readonly result = signal<Row | null>(null); protected readonly lab = computed(() => this.role() === 'lab');
  protected readonly todo = computed(() => (this.got.data()?.orders ?? []).filter(o => o.status !== 'done')); protected readonly done = computed(() => (this.got.data()?.orders ?? []).filter(o => o.status === 'done'));
  protected readonly late = computed(() => this.todo().filter(o => this.since(o.created_at) > (this.lab() ? 60 : 15)).length);
  protected take(o: Row) { return o.kind === 'scan' ? 'Start scan' : 'Sample taken'; }
  protected unused(v: Row) { return v.unused.length ? v.unused.map((u: Row) => `${u.qty} × ${u.name}`).join(', ') : 'Nothing to return'; }
}
