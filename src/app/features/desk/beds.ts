import { Component, computed } from '@angular/core';
import { load } from '../../core/load';
import { UI, View } from '../../ui';

/** Every bed in the hospital, ward by ward, as it is right now. */
@Component({ selector: 'sc-beds', imports: [UI], template: `<sc-page heading="Beds in use" [big]="got.data() ? used() + '/' + got.data()!.length : ''" [sub]="cleaning() + (cleaning() === 1 ? ' bed' : ' beds') + ' being cleaned'" [side]="got.data() ? ['' + free(), 'free now'] : null">@if (got.data()) {<div class="row wrap key" aria-hidden="true"><span class="occupied"></span>In use<span class="free"></span>Free<span class="cleaning"></span>Cleaning</div><div class="wards">@for (w of wards(); track w.name) {<sc-section [heading]="w.name"><ul>@for (b of w.beds; track b.id) {<li [class]="b.status"><span class="row between"><b class="lead w6 num">{{ b.number }}</b><sc-icon [name]="b.status === 'cleaning' ? 'clean' : 'bed'" [size]="20" /></span><span class="small w5">{{ b.status === 'occupied' ? b.patient + (b.leaving ? ', going home' : '') : b.status === 'free' ? 'Free' : 'Cleaning' }}</span></li>}</ul></sc-section>}</div>} @else {<sc-loading [error]="got.error()" />}</sc-page>`,
  styles: `ul { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); } li { min-height: 92px; border-radius: 16px; padding: 12px 14px; display: flex; flex-direction: column; justify-content: space-between; } li sc-icon { color: inherit; } .occupied { background: var(--brand); color: #fff; } .free { background: var(--mint); color: var(--brand-dark); } .cleaning { background: #ffdad2; color: var(--bad); }
    .key { font-size: 13px; font-weight: 600; color: var(--ink2); gap: 6px; } .key span { width: 14px; height: 14px; border-radius: 50%; } .key span:not(:first-child) { margin-inline-start: 12px; } .wards { display: grid; gap: 16px; } @media (min-width: 1200px) { .wards { grid-template-columns: 1fr 1fr; gap: 20px; align-items: start; } }` })
export class Beds extends View {
  protected readonly got = load('beds'); protected readonly free = computed(() => this.got.data()?.filter(b => b.status === 'free').length ?? 0);
  protected readonly cleaning = computed(() => this.got.data()?.filter(b => b.status === 'cleaning').length ?? 0); protected readonly used = computed(() => this.got.data()?.filter(b => b.status === 'occupied').length ?? 0);
  protected readonly wards = computed(() => { const d = this.got.data() ?? []; return [...new Set(d.map(b => b.ward as string))].map(name => ({ name, beds: d.filter(b => b.ward === name) })); });
}
