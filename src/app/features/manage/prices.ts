import { Component, computed, input, output, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { matches, toPaise } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { PasteList } from '../setup/paste';

/** The price list, or the medicines doctors choose from. */
@Component({ selector: 'sc-prices', imports: [UI, PasteList], template: `<sc-page [heading]="medicines() ? 'Medicines' : 'Services and prices'" kick="Setup" [sub]="got.data() ? list().length + ' on the list' : ''" [back]="true" (goBack)="goBack.emit()"><button sc aside icon="plus" (click)="paste.set(true)">{{ medicines() ? 'Add medicines' : 'Add prices' }}</button>
  <sc-search label="Search" [(value)]="q" />@if (got.data()) {@if (list().length) {<div class="list">@for (x of list(); track x.id) {<button type="button" (click)="start(x)"><span class="grow"><span class="w5" [class.muted]="!x.active">{{ x.label }}</span>@if (!x.payable || !x.active) {<br /><span class="small muted">{{ x.active ? 'Insurers do not cover this' : 'Not offered now' }}</span>}</span><span class="num w6">{{ rupees(x.price) }}</span></button>}</div>} @else {<sc-empty icon="price">Nothing here yet</sc-empty>}} @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (item(); as x) {<sc-sheet [heading]="x.label" (closed)="item.set(null)"><sc-field label="Price" prefix="₹" keys="decimal" [(value)]="price" hint="Applies to new charges only" /><sc-toggle label="Insurers usually cover this" [(value)]="pay" />@if (medicines()) {<sc-field label="Allergy words" [(value)]="tags" hint="A patient allergic to any of these gets a warning. Separate with commas" />}@if (x.id !== 'consult') {<sc-toggle label="Offered now" hint="Switch off to hide it from doctors and billing" [(value)]="on" />}@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!(paise(price()) >= 0)" [busy]="do.busy()" (click)="save()">Save</button></sc-sheet>}
  @if (paste()) {<sc-sheet [heading]="medicines() ? 'Add medicines' : 'Add services and prices'" (closed)="paste.set(false)"><sc-paste-list [medicines]="medicines()" (done)="paste.set(false)" /></sc-sheet>}` })
export class Prices extends View {
  readonly medicines = input(false); readonly goBack = output<void>(); protected readonly got = load('tariff.list'); protected readonly do = doer(); protected readonly paise = toPaise; protected readonly q = signal(''); protected readonly item = signal<Row | null>(null); protected readonly paste = signal(false); protected readonly price = signal(''); protected readonly pay = signal(true); protected readonly on = signal(true); protected readonly tags = signal('');
  protected readonly list = computed<Row[]>(() => (this.got.data() ?? []).filter(x => (x.category === 'medicine') === this.medicines() && matches(this.q(), x.label)));
  protected start(x: Row) { this.do.error.set(null); this.price.set(String(x.price / 100)); this.pay.set(x.payable); this.on.set(x.active); this.tags.set(x.tags.join(', ')); this.item.set(x); }
  protected async save() { if (await this.do.run('tariff.price', { id: this.item()!.id, price: toPaise(this.price()), payable: this.pay(), active: this.on(), ...(this.medicines() ? { tags: this.tags().split(',').map(x => x.trim()).filter(Boolean) } : {}) }, 'Price saved')) this.item.set(null); }
}
