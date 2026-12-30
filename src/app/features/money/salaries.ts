import { Component, computed, input, output, signal, type OnInit } from '@angular/core';
import type { Row } from '@server/schema';
import { matches, monthName, plural, toPaise } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { short } from '../board/parts';
import { Stepper } from '../../ui/stepper';

const step = (m: string, n: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 15)).toISOString().slice(0, 7);
const days = (n: number) => plural(n, 'day');
const SAYS: Record<string, [string, 'plain' | 'warn' | 'good']> = { draft: ['Not sent yet', 'plain'], waiting: ['Waiting for the chairman', 'warn'], approved: ['Approved, ready to pay', 'good'], paid: ['Paid', 'good'] };

@Component({ selector: 'sc-pay-edit', imports: [UI], host: { class: 'stack' }, template: `<div class="row between"><p class="muted">Monthly salary</p><p class="num w5">{{ rupees(x().basic) }}</p></div><sc-field class="short" label="Unpaid days" keys="decimal" [(value)]="off" [hint]="x().leave ? days(x().leave) + ' of leave this month' : 'No leave this month'" /><sc-field label="Add" prefix="₹" keys="decimal" [(value)]="extra" hint="Extra shifts, bonus or an allowance" /><sc-field label="Take off" prefix="₹" keys="decimal" [(value)]="cut" hint="PF, ESI, tax or an advance. Ask your accountant for the amount" /><sc-field label="Note on the payslip (optional)" [(value)]="note" />
  <div class="row between"><p class="w6">To pay</p><p class="title w6 num">{{ valid() ? rupees(net()) : '–' }}</p></div>@if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [off]="!(net() >= 0)" [busy]="do.busy()" (click)="save()">Save</button>` })
class PayEdit extends View implements OnInit {
  readonly x = input.required<Row>(); readonly month = input.required<string>(); readonly all = input.required<number>(); readonly done = output<void>(); protected readonly do = doer(); protected readonly days = days;
  protected readonly off = signal(''); protected readonly extra = signal(''); protected readonly cut = signal(''); protected readonly note = signal('');
  ngOnInit() { const x = this.x(), rs = (n: number) => n ? String(n / 100) : ''; this.off.set(x.unpaid_days ? String(x.unpaid_days) : ''); this.extra.set(rs(x.extra)); this.cut.set(rs(x.cut)); this.note.set(x.note ?? ''); }
  private readonly sums = computed(() => ({ unpaidDays: Number(this.off()) || 0, extra: this.extra() ? toPaise(this.extra()) : 0, cut: this.cut() ? toPaise(this.cut()) : 0 }));
  protected readonly net = computed(() => { const s = this.sums(), b = this.x().basic; return b - Math.round(b * s.unpaidDays / this.all()) + s.extra - s.cut; }); protected readonly valid = computed(() => Number.isFinite(this.net()));
  protected async save() { if (await this.do.run('pay.edit', { month: this.month(), userId: this.x().userId, ...this.sums(), note: this.note() }, 'Saved')) this.done.emit(); }
}

/** One month of salaries: checked by an administrator, approved by the chairman, then paid. */
@Component({ selector: 'sc-salaries', imports: [UI, PayEdit, Stepper], template: `
  <sc-page heading="Salaries" [deep]="true" [big]="got.data() ? short(got.data()!.total) : ''" [sub]="monthName(month()) + (got.data() ? ', ' + plural(got.data()!.list.length, 'person', 'people') : '')"><sc-stepper aside unit="Month" [label]="monthName(month())" [last]="month() >= now" (move)="month.set(step(month(), $event))" />
  @if (got.data(); as d) {
    @if (d.list.length) {<div class="panel stack mid"><div class="row between wrap"><div><p class="muted">{{ plural(d.list.length, 'person', 'people') }}, in all</p><p class="big-text w6 num">{{ rupees(d.total) }}</p></div><sc-tag [tone]="says[d.status][1]">{{ says[d.status][0] }}</sc-tag></div>
      @if (admin() && d.status === 'draft') {<sc-sure [label]="d.needsChairman ? 'Send to the chairman' : 'Close this month'" [sure]="'Yes, ' + rupees(d.total) + ' is right'" [busy]="do.busy() === 'pay.close'" (done)="do.run('pay.close', { month: month() }, d.needsChairman ? 'Sent to the chairman' : 'Closed. You can pay now')" /><p class="small muted">Check leave and unpaid days first. After this, the figures cannot change unless the chairman declines.</p>}
      @if (!admin() && d.status === 'waiting') {<button sc (click)="app.go('approvals')">Decide in Approvals</button>}
      @if (admin() && d.status === 'approved') {<sc-sure label="Mark all as paid" sure="Yes, everyone is paid" [busy]="do.busy() === 'pay.paid'" (done)="do.run('pay.paid', { month: month() }, 'Marked as paid. Everyone can see their payslip')" /><p class="small muted">Pay through your bank first. This app does not move the money.</p>}</div>}
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}@if (d.list.length > 8) {<sc-search [(value)]="q" label="Find a person" />}
    @if (d.list.length) {<div class="list">@for (x of list(); track x.userId) {@if (admin() && d.status === 'draft') {<button type="button" (click)="who.set(x)"><sc-face [name]="x.name" [size]="42" /><span class="grow"><b class="w6">{{ x.name }}</b><br /><span class="small muted">{{ about(x) }}</span>@if (changes(x)) {<br /><span class="small">{{ changes(x) }}</span>}</span><span class="num w6">{{ rupees(x.net) }}</span><sc-icon name="right" [size]="18" /></button>} @else {<div><sc-face [name]="x.name" [size]="42" /><span class="grow"><b class="w6">{{ x.name }}</b><br /><span class="small muted">{{ about(x) }}</span>@if (changes(x)) {<br /><span class="small">{{ changes(x) }}</span>}</span><span class="num w6">{{ rupees(x.net) }}</span></div>}}</div>}
    @else {<sc-empty icon="wallet">Set each person’s monthly salary first. Then this page works out the month for you</sc-empty>}
    @if (d.without.length && d.status === 'draft') {<sc-notice tone="warn">{{ d.without.length > 4 ? d.without.length + ' people have' : d.without.join(', ') + (d.without.length === 1 ? ' has' : ' have') }} no salary set, so they are not on this list.</sc-notice><button sc="plain" (click)="app.go('staff')">Set salaries in Staff</button>}
  } @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (who(); as x) {@if (got.data(); as d) {<sc-sheet [heading]="x.name" (closed)="who.set(null)"><sc-pay-edit [x]="x" [month]="month()" [all]="d.days" (done)="who.set(null)" /></sc-sheet>}}` })
export class Salaries extends View {
  protected readonly now = this.today().slice(0, 7); protected readonly month = signal(this.now); protected readonly got = load('pay.month', () => ({ month: this.month() })); protected readonly do = doer(); protected readonly who = signal<Row | null>(null); protected readonly q = signal('');
  protected readonly admin = computed(() => this.role() === 'admin'); protected readonly says = SAYS; protected readonly step = step; protected readonly monthName = monthName; protected readonly plural = plural; protected readonly short = short;
  protected readonly list = computed(() => (this.got.data()?.list ?? []).filter(x => matches(this.q(), x.name, this.roleName[x.role])));
  protected about(x: Row) { return `${this.roleName[x.role]}. ${x.duty ? `On duty ${days(x.duty)}` : 'No duty recorded'}${x.leave ? `, ${days(x.leave)} leave` : ''}`; }
  protected changes(x: Row) { return this.join(x.unpaid_days && `${days(x.unpaid_days)} unpaid`, x.extra && `${this.rupees(x.extra)} added`, x.cut && `${this.rupees(x.cut)} taken off`); }
}
