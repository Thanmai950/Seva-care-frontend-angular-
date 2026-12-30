import { Component, computed } from '@angular/core';
import { load } from '../../core/load';
import { UI, View } from '../../ui';

/** Every bed in the hospital, ward by ward, as it is right now. */
@Component({ selector: 'sc-beds', imports: [UI], template: `<sc-page heading="Beds in use" [big]="got.data() ? used() + '/' + got.data()!.length : ''" [sub]="cleaning() + (cleaning() === 1 ? ' bed' : ' beds') + ' being cleaned'" [side]="got.data() ? ['' + free(), 'free now'] : null">@if (got.data()) {@for (w of wards(); track w.name) {<sc-section [heading]="w.name"><ul>@for (b of w.beds; track b.id) {<li [class]="b.status"><b class="lead w6 num">{{ b.number }}</b><span class="small w5">{{ b.status === 'occupied' ? b.patient + (b.leaving ? ', going home' : '') : b.status === 'free' ? 'Free' : 'Cleaning' }}</span></li>}</ul></sc-section>}} @else {<sc-loading [error]="got.error()" />}</sc-page>`,
  styles: `ul { display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(145px, 1fr)); } li { --well: #fff; min-height: 88px; border-radius: 16px; padding: 14px 16px; display: flex; flex-direction: column; justify-content: space-between; background: var(--floor); color: var(--ink2); } b { color: var(--ink); } .free { background: var(--good-soft); color: var(--good); } .cleaning { background: var(--warn-soft); color: var(--warn); }` })
export class Beds extends View {
  protected readonly got = load('beds'); protected readonly free = computed(() => this.got.data()?.filter(b => b.status === 'free').length ?? 0);
  protected readonly cleaning = computed(() => this.got.data()?.filter(b => b.status === 'cleaning').length ?? 0); protected readonly used = computed(() => this.got.data()?.filter(b => b.status === 'occupied').length ?? 0);
  protected readonly wards = computed(() => { const d = this.got.data() ?? []; return [...new Set(d.map(b => b.ward as string))].map(name => ({ name, beds: d.filter(b => b.ward === name) })); });
}
