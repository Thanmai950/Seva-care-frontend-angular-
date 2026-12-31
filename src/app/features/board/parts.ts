import { Component, computed, input } from '@angular/core';
import type { IconName } from '../../ui';
import { Stat } from '../../ui/basics';
import { rupees } from '../../core/format';

export const NAMES: Record<string, string> = { room: 'Rooms', doctor: 'Doctors', nursing: 'Nursing', procedure: 'Operations and procedures', lab: 'Lab tests', scan: 'Scans', medicine: 'Medicines', supplies: 'Supplies', blood: 'Blood', ambulance: 'Ambulance', discount: 'Discounts given', cash: 'Cash', upi: 'UPI', card: 'Card', cheque: 'Cheque', netbanking: 'Net banking', salaries: 'Salaries', medicines: 'Medicines', equipment: 'Equipment', rent: 'Rent', power_water: 'Power and water', repairs: 'Repairs', food: 'Food', other: 'Other' };
/** Large amounts the way people here say them: lakhs and crores. */
export const short = (p: number): string => { if (p < 0) return '−' + short(-p); const r = Math.round(p / 100); return r >= 1e7 ? `₹${(r / 1e7).toFixed(1)} Cr` : r >= 1e5 ? `₹${(r / 1e5).toFixed(1)} L` : r >= 1e3 ? `₹${(r / 1e3).toFixed(r >= 1e4 ? 0 : 1)}k` : `₹${r}`; };

/** One number that matters, on its own card. */
@Component({ selector: 'sc-figure', imports: [Stat], host: { style: 'display: contents' }, template: `<sc-stat [label]="label()" [value]="value()" [note]="note()" [icon]="icon() ?? 'chart'" [tone]="bad() ? 'bad' : 'plain'" [lit]="lit()" />` })
export class Figure { readonly label = input.required<string>(); readonly value = input.required<string>(); readonly note = input<string>(); readonly bad = input(false); readonly lit = input(false); readonly icon = input<IconName>(); }

/** Bars in one colour, each with its own number, so nothing depends on colour or on guessing a length. */
@Component({ selector: 'sc-bars', host: { class: 'stack mid' }, template: `@for (r of rows(); track r.key) {<div><div class="row between"><p>{{ names[r.key] ?? r.key }}</p><p class="num w5">{{ rupees(r.amount) }}</p></div><div class="meter" aria-hidden="true"><i [style.width.%]="100 * abs(r.amount) / most()"></i></div></div>} @empty {<p class="muted">{{ empty() }}</p>}` })
export class Bars { readonly rows = input.required<{ key: string; amount: number }[]>(); readonly empty = input.required<string>(); protected readonly names = NAMES; protected readonly rupees = rupees; protected readonly abs = Math.abs; protected readonly most = computed(() => Math.max(1, ...this.rows().map(r => Math.abs(r.amount)))); }
