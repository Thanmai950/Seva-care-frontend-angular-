import { Component, computed, input } from '@angular/core';
import type { Row } from '@server/schema';
import { UI, View } from '../../ui';

/** One piece of work: what, for whom, and why. The buttons come from the page that shows it. */
@Component({ selector: 'sc-test-row', imports: [UI], host: { class: 'card stack mid', '[class.hot]': 'hot()' }, template: `<div class="row between wrap"><div class="row tight wrap">@if (o().urgent) {<sc-tag tone="bad" icon="alert">Urgent</sc-tag>}@if (o().critical) {<sc-tag tone="bad" icon="alert">Dangerous</sc-tag>} @else if (o().flagged) {<sc-tag tone="warn" icon="alert">{{ o().kind === 'scan' ? 'Not normal' : 'Outside usual range' }}</sc-tag>}@if (o().plan_at && o().status === 'open') {<sc-tag [tone]="o().plan_at < now ? 'bad' : 'good'" icon="calendar">{{ dayTime(o().plan_at) }}</sc-tag>} @else if (o().status === 'done') {<sc-tag tone="good" icon="check">{{ whenShort(o().done_at) }}</sc-tag>} @else {<sc-wait [from]="from()" [limit]="limit()" />}@if (o().sample_no) {<b class="num sample">{{ o().sample_no }}</b>}</div></div>
  <div><p class="w6 lead">{{ o().name }}</p><p>{{ o().patient.name }}<span class="muted">, {{ join(o().years != null && o().years + ' years', o().patient.sex, o().bed ? o().bed.ward + ' ' + o().bed.number : 'outpatient') }}</span></p>@if (o().reason || o().doctor) {<p class="small muted">{{ join(o().doctor, o().reason) }}</p>}</div>
  @if (o().back) {<sc-notice tone="warn">{{ o().back }}</sc-notice>}<ng-content />`, styles: `:host(.hot) { box-shadow: inset 0 0 0 2px var(--coral); } .sample { letter-spacing: .08em; }` })
export class TestRow extends View {
  readonly o = input.required<Row>(); readonly limit = input<number>(60); protected get now() { return Date.now(); }
  protected readonly hot = computed(() => (this.o().urgent || this.o().critical) && this.o().status !== 'done');
  protected readonly from = computed(() => { const o = this.o(); return o.status === 'check' ? o.entered_at : o.status === 'taken' ? o.taken_at : o.created_at; });
}
/** Stages of the work. Beside each other on a big screen, one at a time on a phone. */
export interface Stage { key: string; name: string; list: Row[] }
