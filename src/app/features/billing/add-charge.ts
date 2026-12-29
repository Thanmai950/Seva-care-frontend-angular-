import { Component, computed, input, output, signal } from '@angular/core';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

/** Adds care that was given to the bill. Medicines, tests and blood add themselves. */
@Component({ selector: 'sc-add-charge', imports: [UI], host: { class: 'stack' }, template: `@if (got.data()) {<sc-pick label="What was given" [(value)]="code" [options]="items()" />} @else {<sc-loading [error]="got.error()" />}<sc-field class="short" label="How many" keys="numeric" [(value)]="qty" [max]="4" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!code() || !+qty()" [busy]="do.busy()" (click)="save()">Add to bill</button>` })
export class AddCharge extends View {
  readonly visitId = input.required<string>(); readonly done = output<void>(); protected readonly got = load('catalog'); protected readonly do = doer(); protected readonly code = signal<string | null>(null); protected readonly qty = signal('1');
  protected readonly items = computed(() => (this.got.data() ?? []).filter(x => !['medicine', 'lab', 'scan'].includes(x.category) && !x.id.startsWith('blood_')).map(x => [x.id, x.label] as [string, string]));
  protected async save() { if (await this.do.run('charge.add', { visitId: this.visitId(), code: this.code()!, qty: Number(this.qty()) }, 'Added to the bill')) this.done.emit(); }
}
