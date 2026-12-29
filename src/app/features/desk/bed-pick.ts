import { Component, computed, input, model } from '@angular/core';
import { load } from '../../core/load';
import { UI, View } from '../../ui';

/** Free beds only. `first` puts some kinds of room at the top. */
@Component({ selector: 'sc-bed-pick', imports: [UI], template: `@if (got.data()) {@if (free().length) {<sc-pick label="Bed" [(value)]="value" [options]="free()" />} @else {<sc-notice tone="warn">No bed is free right now</sc-notice>}} @else {<sc-loading [error]="got.error()" />}` })
export class BedPick extends View {
  readonly value = model.required<string | null>(); readonly first = input<string[]>([]); protected readonly got = load('beds');
  protected readonly free = computed(() => { const f = this.first(); return (this.got.data() ?? []).filter(b => b.status === 'free').sort((a, b) => Number(f.includes(b.category)) - Number(f.includes(a.category))).map(b => [b.id, `${b.number}, ${this.roomName[b.category].toLowerCase()}, ${this.rupees(b.rate)}`] as [string, string]); });
}
