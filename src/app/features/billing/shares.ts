import { Component, computed, effect, input, output, signal, type OnInit } from '@angular/core';
import type { Out } from '../../core/api';
import { toPaise } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';

type Bill = Out<'bill'>;
export interface Share { id: string; amount: number }

/** What the insurer pays and what the family pays, as one bar with both numbers under it. */
@Component({ selector: 'sc-split-bar', imports: [UI], host: { class: 'stack tight' }, template: `<div class="share-bar" aria-hidden="true">@if (insurer() > 0) {<i class="insurer" [style.flex-grow]="insurer()"></i>}<i [style.flex-grow]="you() > 0 ? you() : 0"></i></div>
  <div class="row top between"><div><p class="row tight muted"><sc-dot [little]="true" who="insurance" />{{ t('insurancePays') }}</p><p class="w6 num">{{ rupees(insurer()) }}</p></div><div class="end"><p class="row tight muted"><sc-dot [little]="true" who="family" />{{ t('youPay') }}</p><p class="w6 num">{{ rupees(you()) }}</p></div></div>` })
export class SplitBar extends View { readonly insurer = input.required<number>(); readonly you = input.required<number>(); }

/** Pays a share, an advance or the whole bill. The app never sees card details: the payment page belongs to the payment company. */
@Component({ selector: 'sc-pay', imports: [UI], host: { class: 'stack' }, template: `
  @if (!bill().payMode) {<sc-notice tone="warn">Online payment is not switched on yet. Please pay at the billing desk</sc-notice>}
  @else if (pending(); as p) {
    @if (p.mode === 'test') {<sc-notice tone="warn">This is a practice payment. No money will move, because the hospital’s payment account is not connected yet</sc-notice><p class="big-text w6 num">{{ rupees(paise()) }}</p><button sc [full]="true" [busy]="do.busy()" (click)="practice(p.id)">Complete practice payment</button>@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}}
    @else {<p>Finish paying on the page that opened. This screen updates by itself once the bank confirms.</p><a class="btn main full" [href]="p.url" target="_blank" rel="noopener">Open the payment page again</a>}
  } @else {
    @if (share(); as s) {<p class="big-text w6 num">{{ rupees(s.amount) }}</p>} @else {<sc-field label="Amount" prefix="₹" keys="decimal" [(value)]="amount" [hint]="bill().locked ? 'Left to pay: ' + rupees(bill().bill.due) + '. You can pay part of it' : 'An advance is taken off the final bill. Anything extra is refunded'" />}
    <sc-pick label="Pay with" [(value)]="method" [options]="[['upi', 'UPI'], ['card', 'Card'], ['netbanking', 'Net banking']]" />@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
    <button sc [full]="true" [off]="!(paise() > 0)" [busy]="do.busy()" (click)="pay()">{{ paise() > 0 ? 'Pay ' + rupees(paise()) : 'Enter an amount' }}</button>
  }` })
export class Pay extends View implements OnInit {
  readonly bill = input.required<Bill>(); readonly visitId = input.required<string>(); readonly share = input<Share | null>(null); readonly done = output<void>();
  protected readonly do = doer(); protected readonly amount = signal(''); protected readonly method = signal<'upi' | 'card' | 'netbanking'>('upi'); protected readonly pending = signal<{ id: string; url: string | null; mode: string } | null>(null);
  protected readonly paise = computed(() => toPaise(this.amount()));
  ngOnInit() { const b = this.bill(); this.amount.set(String((this.share()?.amount ?? (b.locked ? b.bill.due : Math.min(b.bill.due, 10_000_00))) / 100)); }
  constructor() {
    super();
    effect(onCleanup => {
      const p = this.pending(); if (!p?.url) return;
      const i = setInterval(async () => { const r = await this.app.call('pay.status', { id: p.id }).catch(() => null); if (r?.status === 'paid') { this.app.refresh(); this.finished(r.receipt); } }, 3000);
      onCleanup(() => clearInterval(i));
    });
  }
  private finished(receipt: string | null) { this.app.say(`Paid ${this.rupees(this.paise())}. Receipt ${receipt}`); this.done.emit(); }
  protected async pay() { const s = this.share(), r = await this.do.run('pay.start', { visitId: this.visitId(), amount: this.paise(), method: this.method(), ...(s ? { shareId: s.id } : {}) }); if (r) { this.pending.set(r); if (r.url) window.open(r.url, '_blank', 'noopener'); } }
  protected async practice(id: string) { const r = await this.do.run('pay.test', { id }); if (r) this.finished(r.receipt); }
}

/** Shares what is left between family members. The last one takes the odd rupees, so it always adds up. */
@Component({ selector: 'sc-split', imports: [UI], host: { class: 'stack' }, template: `@if (got.data()) {
  <p class="muted">{{ rupees(bill().bill.due) }} is shared equally between the people you choose. Each one sees and pays their own share.</p>
  @for (p of people(); track p.id) {<button type="button" role="checkbox" class="card row between" [class.on]="part(p.id) !== null" [attr.aria-checked]="part(p.id) !== null" [attr.aria-label]="p.name" (click)="flip(p.id)"><span class="row"><span class="check">@if (part(p.id) !== null) {<sc-icon name="check" [size]="16" />}</span><span class="w5">{{ p.name }}</span></span><span class="num">{{ part(p.id) === null ? '–' : rupees(part(p.id)!) }}</span></button>}
  @if (someCannot()) {<p class="small muted">To include someone else, turn on bills for them in Family.</p>}@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  <button sc [full]="true" [off]="!chosen().length" [busy]="do.busy()" (click)="send()">Send shares</button>} @else {<sc-loading [error]="got.error()" />}`, styles: `.card { display: flex; }` })
export class Split extends View {
  readonly bill = input.required<Bill>(); readonly visitId = input.required<string>(); readonly done = output<void>(); protected readonly do = doer();
  protected readonly got = load('family.list', () => ({ patientId: this.bill().patient.id })); private readonly picked = signal<string[] | null>(null);
  protected readonly people = computed(() => [{ id: '', name: this.bill().patient.name as string }, ...(this.got.data() ?? []).filter(p => p.can_pay).map(p => ({ id: p.id as string, name: p.name as string }))]);
  protected readonly someCannot = computed(() => (this.got.data() ?? []).some(p => !p.can_pay));
  protected readonly chosen = computed(() => this.picked() ?? this.people().map(p => p.id));
  protected part(id: string) { const list = this.chosen(), i = list.indexOf(id), due = this.bill().bill.due, each = Math.floor(due / Math.max(1, list.length) / 100) * 100; return i < 0 ? null : i === list.length - 1 ? due - each * i : each; }
  protected flip(id: string) { const now = this.chosen(); this.picked.set(now.includes(id) ? now.filter(x => x !== id) : [...now, id]); }
  protected async send() { if (await this.do.run('share.set', { visitId: this.visitId(), shares: this.chosen().map(id => ({ attenderId: id || null, amount: this.part(id)! })) }, 'Shares sent')) this.done.emit(); }
}

/** What each kind of room would cost this family, with their own policy applied. */
@Component({ selector: 'sc-rooms', imports: [UI, SplitBar], host: { class: 'stack' }, template: `<sc-pick label="How many more days?" [(value)]="days" [options]="[['2', '2 days'], ['3', '3 days'], ['5', '5 days']]" />
  @for (r of got.data(); track r.category) {<div class="card stack mid" [class.on]="r.current"><div class="row between"><div><p class="w6">{{ roomName[r.category] }}</p><p class="small muted">{{ rupees(r.rate) }} a day. {{ r.current ? 'Your room now' : r.free ? r.free + ' free' : 'Full' }}</p></div><div class="end"><p class="small muted">You pay</p><p class="w6 lead num">{{ rupees(r.you) }}</p></div></div><sc-split-bar [insurer]="r.insurer" [you]="r.you" /></div>} @empty {<sc-loading [error]="got.error()" />}
  <p class="small muted">An estimate for room, nursing and doctor visits only. A room above your policy’s limit also lowers what the insurer pays for nursing, doctors and surgery. Ask the front desk to move rooms.</p>` })
export class Rooms extends View { readonly visitId = input.required<string>(); protected readonly days = signal<'2' | '3' | '5'>('3'); protected readonly got = load('bill.rooms', () => ({ visitId: this.visitId(), days: Number(this.days()) })); }
