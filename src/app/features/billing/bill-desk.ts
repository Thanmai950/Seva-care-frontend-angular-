import { Component, computed, input, signal } from '@angular/core';
import type { Out } from '../../core/api';
import { toPaise } from '../../core/format';
import { doer } from '../../core/load';
import { UI, View } from '../../ui';
import { AddCharge } from './add-charge';

/** What the people at the desk can do with a bill. */
@Component({ selector: 'sc-bill-desk', imports: [UI, AddCharge], template: `@if (!data().ended || due() < 0) {<div class="card stack mid"><h2 class="lead">At the desk</h2><div class="row tight wrap">
    @if (ready() && billing()) {<sc-sure kind="line" icon="lock" label="Close final bill" [sure]="'Yes, close at ' + rupees(data().bill.total)" [busy]="do.busy() === 'bill.close'" (done)="do.run('bill.close', { visitId: visitId() }, 'Final bill closed')" />}
    @if ((due() > 0 || !data().locked) && !data().ended) {<button sc (click)="take()">Take payment</button>}
    @if (data().locked && due() < 0 && billing()) {<sc-sure kind="line" [label]="'Refund ' + rupees(-due())" sure="Yes, the money is returned" [busy]="do.busy() === 'pay.refund'" (done)="do.run('pay.refund', { visitId: visitId(), method: 'upi' }, 'Refund recorded')" />}
    @if (billing() && !data().locked) {@if (due() > 0) {<button sc="plain" (click)="start('discount')">Ask for a discount</button>}<button sc="plain" icon="plus" (click)="start('add')">Add charge</button><button sc="plain" (click)="start('void')">Remove charge</button>}</div>
    @if (ready()) {<p class="small muted">Closing stops new charges and sends the bill to the insurance desk or the family.</p>}@if (do.error() && !open()) {<sc-notice>{{ do.error() }}</sc-notice>}</div>}
  @switch (open()) {
    @case ('add') {<sc-sheet heading="Add charge" (closed)="open.set(null)"><sc-add-charge [visitId]="visitId()" (done)="open.set(null)" /></sc-sheet>}
    @case ('take') {<sc-sheet heading="Take payment" (closed)="open.set(null)"><sc-field label="Amount" prefix="₹" keys="decimal" [(value)]="amount" /><sc-field label="Paid by" [(value)]="payer" /><sc-pick label="How" [(value)]="method" [options]="[['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['cheque', 'Cheque']]" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!(paise() > 0) || !payer().trim()" [busy]="do.busy()" (click)="received()">Payment received</button></sc-sheet>}
    @case ('discount') {<sc-sheet heading="Ask for a discount" (closed)="open.set(null)"><sc-field label="Amount" prefix="₹" keys="decimal" [(value)]="amount" [hint]="'Left to pay: ' + rupees(due())" /><sc-field label="Reason" [(value)]="why" hint="An administrator or the chairman reads this and decides" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!(paise() > 0) || !why().trim()" [busy]="do.busy()" (click)="discount()">Send for approval</button></sc-sheet>}
    @case ('void') {<sc-sheet heading="Remove charge" (closed)="open.set(null)"><sc-pick label="Charge" [(value)]="line" [options]="lines()" /><sc-field label="Reason" [(value)]="why" hint="This is kept in the activity log" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc="danger" [full]="true" [off]="!line() || !why().trim()" [busy]="do.busy()" (click)="remove()">Remove</button></sc-sheet>}
  }` })
export class BillDesk extends View {
  readonly data = input.required<Out<'bill'>>(); readonly visitId = input.required<string>(); readonly ready = input(false);
  protected readonly do = doer(); protected readonly open = signal<null | 'add' | 'take' | 'void' | 'discount'>(null); protected readonly amount = signal(''); protected readonly payer = signal(''); protected readonly why = signal(''); protected readonly method = signal<any>('cash'); protected readonly line = signal<string | null>(null);
  protected readonly due = computed(() => this.data().bill.due); protected readonly paise = computed(() => toPaise(this.amount())); protected readonly billing = computed(() => this.role() === 'billing');
  protected readonly lines = computed(() => this.data().bill.lines.filter((l: any) => l.category !== 'room' && l.amount > 0).map((l: any) => [l.id, `${l.label}, ${this.rupees(l.amount)}`] as [string, string]));
  protected start(o: 'add' | 'void' | 'discount') { this.amount.set(''); this.why.set(''); this.line.set(null); this.do.error.set(null); this.open.set(o); }
  protected take() { this.do.error.set(null); this.amount.set(String(Math.max(0, this.due()) / 100)); this.payer.set(this.data().patient.name); this.open.set('take'); }
  protected async received() { if (await this.do.run('pay.desk', { visitId: this.visitId(), amount: this.paise(), method: this.method(), payer: this.payer() }, 'Payment recorded')) this.open.set(null); }
  protected async discount() { if (await this.do.run('discount.ask', { visitId: this.visitId(), amount: this.paise(), reason: this.why() }, 'Sent for approval')) this.open.set(null); }
  protected async remove() { if (await this.do.run('charge.void', { id: this.line()!, reason: this.why() }, 'Charge removed')) this.open.set(null); }
}
