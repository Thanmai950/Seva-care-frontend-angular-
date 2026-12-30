import { Component, computed, input } from '@angular/core';
import type { IconName } from '../../ui';
import { Tile } from '../../ui/basics';
import { rupees } from '../../core/format';

export const NAMES: Record<string, string> = { room: 'Rooms', doctor: 'Doctors', nursing: 'Nursing', procedure: 'Operations and procedures', lab: 'Lab tests', scan: 'Scans', medicine: 'Medicines', supplies: 'Supplies', blood: 'Blood', discount: 'Discounts given', cash: 'Cash', upi: 'UPI', card: 'Card', cheque: 'Cheque', netbanking: 'Net banking', salaries: 'Salaries', medicines: 'Medicines', equipment: 'Equipment', rent: 'Rent', power_water: 'Power and water', repairs: 'Repairs', food: 'Food', other: 'Other' };
/** Large amounts the way people here say them: lakhs and crores. */
export const short = (p: number): string => { if (p < 0) return '−' + short(-p); const r = Math.round(p / 100); return r >= 1e7 ? `₹${(r / 1e7).toFixed(1)} Cr` : r >= 1e5 ? `₹${(r / 1e5).toFixed(1)} L` : r >= 1e3 ? `₹${(r / 1e3).toFixed(r >= 1e4 ? 0 : 1)}k` : `₹${r}`; };

/** One number that matters, on its own card. */
@Component({ selector: 'sc-figure', imports: [Tile], template: `<div class="row" [class.tall]="icon()">@if (icon()) {<sc-tile [icon]="icon()!" />}<p class="small muted w5">{{ label() }}</p></div><p class="big-text num">{{ value() }}</p>@if (note()) {<p [class]="bad() ? 'small bad-text w6' : 'small muted'">{{ note() }}</p>}`, styles: `:host { display: flex; flex-direction: column; gap: 6px; flex: 1 1 170px; background: var(--floor); --well: #fff; border-radius: var(--row); padding: 16px; min-width: 0; } .big-text { font-weight: 800; font-size: 28px; overflow-wrap: anywhere; } .tall { min-height: 46px; } .row { line-height: 1.3; } @media (min-width: 900px) { :host { background: #fff; --well: var(--floor); border-radius: var(--round); padding: 20px; } }` })
export class Figure { readonly label = input.required<string>(); readonly value = input.required<string>(); readonly note = input<string>(); readonly bad = input(false); readonly icon = input<IconName>(); }

/** Bars in one colour, each with its own number, so nothing depends on colour or on guessing a length. */
@Component({ selector: 'sc-bars', host: { class: 'stack mid' }, template: `@for (r of rows(); track r.key) {<div><div class="row between"><p>{{ names[r.key] ?? r.key }}</p><p class="num w5">{{ rupees(r.amount) }}</p></div><div class="meter" aria-hidden="true"><i [style.width.%]="100 * abs(r.amount) / most()"></i></div></div>} @empty {<p class="muted">{{ empty() }}</p>}` })
export class Bars { readonly rows = input.required<{ key: string; amount: number }[]>(); readonly empty = input.required<string>(); protected readonly names = NAMES; protected readonly rupees = rupees; protected readonly abs = Math.abs; protected readonly most = computed(() => Math.max(1, ...this.rows().map(r => Math.abs(r.amount)))); }
