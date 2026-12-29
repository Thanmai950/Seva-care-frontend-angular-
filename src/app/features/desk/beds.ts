import { Component, computed } from '@angular/core';
import { load } from '../../core/load';
import { UI, View } from '../../ui';

/** Every bed in the hospital, ward by ward, as it is right now. */
@Component({ selector: 'sc-beds', imports: [UI], template: `<sc-page heading="Beds">@if (got.data()) {<p aside class="muted">{{ free() }} of {{ got.data()!.length }} free</p>}@if (got.data()) {@for (w of wards(); track w.name) {<sc-section [heading]="w.name"><ul>@for (b of w.beds; track b.id) {<li [class]="b.status"><b class="lead w6 num">{{ b.number }}</b><span class="small w5">{{ b.status === 'occupied' ? b.patient + (b.leaving ? ', going home' : '') : b.status === 'free' ? 'Free' : 'Cleaning' }}</span></li>}</ul></sc-section>}} @else {<sc-loading [error]="got.error()" />}</sc-page>`,
  styles: `ul { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); } li { min-height: 88px; border: 1px solid var(--hair); border-radius: 16px; padding: 12px; display: flex; flex-direction: column; justify-content: space-between; background: var(--floor); color: var(--ink2); } b { color: var(--ink); } .free { background: var(--good-soft); border-color: transparent; color: var(--good); } .cleaning { background: var(--warn-soft); color: var(--warn); }` })
export class Beds extends View {
  protected readonly got = load('beds'); protected readonly free = computed(() => this.got.data()?.filter(b => b.status === 'free').length ?? 0);
  protected readonly wards = computed(() => { const d = this.got.data() ?? []; return [...new Set(d.map(b => b.ward as string))].map(name => ({ name, beds: d.filter(b => b.ward === name) })); });
}
