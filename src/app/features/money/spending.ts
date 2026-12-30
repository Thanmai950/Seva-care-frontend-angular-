import { Component, computed, signal } from '@angular/core';
import { toPaise } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { NAMES, short } from '../board/parts';

/** What the hospital spends. Large amounts go to the chairman first. */
@Component({ selector: 'sc-spending', imports: [UI], template: `<sc-page heading="Spending" [deep]="true" [big]="got.data() ? short(spent()) : ''" sub="recorded this month" [alert]="held() ? held() + ' waiting for approval' : null">@if (role() === 'admin') {<button sc aside icon="plus" (click)="start()">Add spending</button>}
  @if (got.data(); as d) {@if (d.list.length) {<div class="list">@for (x of d.list; track x.id) {<div><div class="grow"><p class="w5">{{ x.payee }}</p><p class="small muted">{{ names[x.category] }}, {{ dateLabel(x.day) }}</p></div>@if (x.status !== 'recorded') {<sc-tag [tone]="x.status === 'waiting' ? 'warn' : 'plain'">{{ x.status === 'waiting' ? 'Waiting for approval' : 'Declined' }}</sc-tag>}<p class="num w6">{{ rupees(x.amount) }}</p></div>}</div>} @else {<sc-empty icon="price">Record salaries, rent, purchases and repairs here, so reports show what is left</sc-empty>}} @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (open()) {<sc-sheet heading="Add spending" (closed)="open.set(false)"><sc-pick label="What for" [(value)]="cat" [options]="options" /><sc-field label="Paid to" [(value)]="payee" /><sc-field label="Amount" prefix="₹" keys="decimal" [(value)]="amount" [hint]="got.data()?.limit != null ? 'Above ' + rupees(got.data()!.limit!) + ', this goes to the chairman first' : undefined" /><sc-date label="Date" [(value)]="day" [max]="today()" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!cat() || !payee().trim() || !(paise(amount()) > 0)" [busy]="do.busy()" (click)="save()">Save</button></sc-sheet>}` })
export class Spending extends View {
  protected readonly got = load('expenses.list'); protected readonly do = doer(); protected readonly names = NAMES; protected readonly paise = toPaise; protected readonly open = signal(false); protected readonly cat = signal<any>(null); protected readonly payee = signal(''); protected readonly amount = signal(''); protected readonly day = signal('');
  protected readonly options = ['salaries', 'medicines', 'equipment', 'supplies', 'rent', 'power_water', 'repairs', 'food', 'other'].map(k => [k, NAMES[k]] as [string, string]);
  protected readonly short = short; protected readonly held = computed(() => (this.got.data()?.list ?? []).filter(x => x.status === 'waiting').length);
  protected readonly spent = computed(() => (this.got.data()?.list ?? []).filter(x => x.status === 'recorded' && x.day.slice(0, 7) === this.today().slice(0, 7)).reduce((n, x) => n + x.amount, 0));
  protected start() { this.do.error.set(null); this.cat.set(null); this.payee.set(''); this.amount.set(''); this.day.set(this.today()); this.open.set(true); }
  protected async save() { if (await this.do.run('expense.add', { category: this.cat(), payee: this.payee(), amount: toPaise(this.amount()), day: this.day() }, 'Saved')) this.open.set(false); }
}
