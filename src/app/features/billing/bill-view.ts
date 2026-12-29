import { Component, computed, input, output, signal } from '@angular/core';
import type { Out } from '../../core/api';
import { load } from '../../core/load';
import { UI, View } from '../../ui';
import { MyInsurance } from '../insurance/my-insurance';
import { Papers } from '../insurance/papers';
import { BillDesk } from './bill-desk';
import { ClaimLog } from './claim-log';
import { Pay, Rooms, Split, SplitBar, type Share } from './shares';

type Past = Out<'care'>['visits'];
@Component({ selector: 'sc-past-bills', imports: [UI], template: `<sc-section heading="Earlier visits"><div class="list">@for (v of list(); track v.id) {<button type="button" (click)="open.emit(v.id)"><span class="grow"><span class="w5">{{ dateLabel(v.date) }}</span><br /><span class="small muted">{{ v.doctor?.name }}{{ v.reason ? '. ' + v.reason : '' }}</span></span><sc-icon name="right" [size]="18" /></button>}</div></sc-section>` })
export class PastBills extends View { readonly list = input.required<Past>(); readonly open = output<string>(); }

/** One bill, the same for the family and the billing desk: every line, who pays it, and why. */
@Component({ selector: 'sc-bill-view', imports: [UI, BillDesk, ClaimLog, MyInsurance, Papers, PastBills, Pay, Rooms, Split, SplitBar], templateUrl: './bill-view.html' })
export class BillView extends View {
  readonly visitId = input.required<string>(); readonly back = input(false); readonly past = input<Past>([]);
  /** Shows the family's saved policies under the bill. */
  readonly cover = input(false);
  /** For the billing desk: whether closing the final bill is the next step. Null for everyone else. */
  readonly desk = input<{ ready: boolean } | null>(null);
  readonly goBack = output<void>(); readonly pick = output<string>();
  protected readonly got = load('bill', () => ({ visitId: this.visitId() }));
  protected readonly open = signal<null | 'pay' | 'split' | 'rooms'>(null); protected readonly share = signal<Share | null>(null);
  protected readonly mine = computed(() => this.got.data()?.shares.find(x => x.status === 'open' && x.phone === this.app.me()?.phone) as Share | undefined);
  protected readonly canPay = computed(() => { const d = this.got.data(); return !!d && d.access.pay && d.bill.due > 0 && !d.ended; });
  protected readonly status = computed(() => { const s = this.got.data()?.bill.insurerStatus; return s === 'estimate' ? this.t('estimate') : s === 'confirmed' ? this.t('confirmed') : s === 'rejected' ? this.t('rejectedByInsurer') : null; });
  protected pay(s: Share | null) { this.share.set(s); this.open.set('pay'); }
}
