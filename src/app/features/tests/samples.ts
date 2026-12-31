import { Component, computed, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { TestRow } from './test-row';

/** Blood and urine to collect at the bedside, ward by ward. */
@Component({ selector: 'sc-samples', imports: [UI, TestRow], template: `<sc-page heading="Samples" [big]="got.data() ? '' + got.data()!.samples.length : ''" sub="to collect in the wards">@if (got.data()) {@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  @for (w of wards(); track w.name) {<section class="stack mid"><h2 class="w6">{{ w.name }}</h2><div class="grid">@for (o of w.list; track o.id) {<sc-test-row [o]="o" [limit]="o.urgent ? 20 : 60">@if (o.form.sample) {<p class="small w5">{{ o.form.sample }}{{ o.form.prep === 'fasting' ? '. Only if nothing was eaten for 8 to 12 hours' : '' }}</p>}<button sc icon="lab" [attr.aria-label]="'Sample taken: ' + o.name + ' for ' + o.patient.name" [busy]="do.busy() === o.id" (click)="take(o)">Sample taken</button></sc-test-row>}</div></section>} @empty {<sc-empty>No samples to collect</sc-empty>}} @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (label(); as x) {<sc-sheet heading="Write this on the tube" (closed)="label.set(null)"><p class="big-text w6 num tube">{{ x.no }}</p><p>{{ x.name }}, {{ x.who }}</p><button sc [full]="true" (click)="label.set(null)">Done</button></sc-sheet>}`, styles: `.grid { --min: min(100%, 300px); } h2 { font-size: 18px; } .tube { letter-spacing: .14em; background: var(--good-soft); border-radius: 16px; padding: 20px; text-align: center; }` })
export class Samples extends View {
  protected readonly got = load('samples.list'); protected readonly do = doer(); protected readonly label = signal<{ no: string; name: string; who: string } | null>(null);
  protected readonly wards = computed(() => { const all = (this.got.data()?.samples ?? []) as Row[]; return [...new Set(all.map(o => (o.bed?.ward as string) ?? 'On the way'))].map(name => ({ name, list: all.filter(o => (o.bed?.ward ?? 'On the way') === name) })); });
  protected async take(o: Row) { const r = await this.do.run('order.take', { id: o.id }, undefined, o.id); if (r?.sample_no) this.label.set({ no: r.sample_no, name: o.name, who: join(o) }); }
}
const join = (o: Row) => [o.patient.name, o.bed?.number].filter(Boolean).join(', ');
