import { Component, computed, signal } from '@angular/core';
import type { Row } from '@server/schema';
import { matches } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

/** Medicines in stock. What has to be ordered is at the top. */
@Component({ selector: 'sc-stock', imports: [UI], template: `<sc-page heading="Stock" sub="What to order is at the top">@if (got.data(); as d) {<div class="stats"><sc-stat [lit]="true" label="Medicines on the shelf" icon="box" [value]="d.items.length" /><sc-stat label="To order" icon="alert" [value]="short()" [note]="short() ? 'At or below the limit' : 'Enough of everything'" [tone]="short() ? 'bad' : 'good'" /></div>@if (d.items.length > 8) {<sc-search [(value)]="q" label="Find a medicine" />}
  <div class="list">@for (x of items(); track x.id) {<div class="wrap"><div class="basis"><p class="w6">{{ x.label }}</p><p [class]="x.expiry && x.expiry < d.today ? 'small bad-text' : 'small muted'">{{ x.expiry ? (x.expiry < d.today ? 'Expired ' : 'Expires ') + month(x.expiry) : 'None received yet' }}</p></div><div class="row tight">@if (low(x)) {<sc-tag tone="bad" icon="alert">Order more</sc-tag>}<p class="num w6">{{ (+x.stock).toLocaleString('en-IN') }}</p><button sc="quiet" [attr.aria-label]="'Receive ' + x.label" (click)="start(x)">Receive</button></div></div>}</div>} @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (item(); as x) {<sc-sheet [heading]="'Receive ' + x.label" (closed)="item.set(null)"><sc-field label="Units received" keys="numeric" [(value)]="qty" /><sc-date label="Expiry date" [(value)]="expiry" [min]="today()" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!+qty() || !expiry()" [busy]="do.busy()" (click)="save()">Add to stock</button></sc-sheet>}` })
export class Stock extends View {
  protected readonly got = load('stock.list'); protected readonly do = doer(); protected readonly q = signal(''); protected readonly item = signal<Row | null>(null); protected readonly qty = signal(''); protected readonly expiry = signal('');
  protected low(x: Row) { return x.stock <= x.reorder; }
  protected readonly short = computed(() => (this.got.data()?.items ?? []).filter(x => this.low(x)).length);
  protected month(d: string) { return new Date(d).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }); }
  protected readonly items = computed(() => (this.got.data()?.items ?? []).filter(x => matches(this.q(), x.label)).sort((a, b) => Number(this.low(b)) - Number(this.low(a))));
  protected start(x: Row) { this.do.error.set(null); this.qty.set(''); this.expiry.set(''); this.item.set(x); }
  protected async save() { if (await this.do.run('stock.receive', { id: this.item()!.id, qty: Number(this.qty()), expiry: this.expiry() }, 'Stock added')) this.item.set(null); }
}
