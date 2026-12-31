import { Component, computed, input, linkedSignal, output, signal, type OnInit } from '@angular/core';
import type { Row } from '@server/schema';
import { matches, monthName, plural, toPaise } from '../../core/format';
import { doer, load } from '../../core/load';
import { UI, View } from '../../ui';
import { short } from '../board/parts';
import { Stepper } from '../../ui/stepper';

const step = (m: string, n: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 15)).toISOString().slice(0, 7);
const days = (n: number) => plural(n, 'day');
const SAYS: Record<string, [string, 'plain' | 'warn' | 'good']> = { draft: ['Not sent yet', 'plain'], waiting: ['Waiting for the chairman', 'warn'], approved: ['Approved, ready to pay', 'good'], paid: ['Paid', 'good'] };

@Component({ selector: 'sc-pay-edit', imports: [UI], host: { class: 'stack' }, template: `<div class="row between"><p class="muted">Monthly salary</p><p class="num w5">{{ rupees(x().basic) }}</p></div><sc-field class="short" label="Unpaid days" keys="decimal" [(value)]="off" [hint]="x().leave ? days(x().leave) + ' of leave this month' : 'No leave this month'" /><sc-field label="Add" prefix="₹" keys="decimal" [(value)]="extra" hint="Extra shifts, bonus or an allowance" /><sc-field label="Take off" prefix="₹" keys="decimal" [(value)]="cut" hint="An advance or a loan. PF, ESI and tax are worked out below" /><sc-field label="Income tax for the month (optional)" prefix="₹" keys="decimal" [(value)]="tax" hint="Leave it empty to use the app’s estimate" /><sc-field label="Note on the payslip (optional)" [(value)]="note" />
  @if (sum(); as s) {<div class="list">@for (r of rows(s); track r[0]) {<div class="row between"><p class="muted">{{ r[0] }}</p><p class="num">{{ rupees(r[1]) }}</p></div>}</div>}
  <div class="row between"><p class="w6">To pay</p><p class="title w6 num">{{ sum() ? rupees(sum()!.net) : '–' }}</p></div>@if (do.error() || live.error()) {<sc-notice>{{ do.error() || live.error() }}</sc-notice>}<button sc [full]="true" [off]="!((sum()?.net ?? -1) >= 0)" [busy]="do.busy()" (click)="save()">Save</button>` })
class PayEdit extends View implements OnInit {
  readonly x = input.required<Row>(); readonly month = input.required<string>(); readonly done = output<void>(); protected readonly do = doer(); protected readonly days = days;
  protected readonly off = signal(''); protected readonly extra = signal(''); protected readonly cut = signal(''); protected readonly note = signal(''); protected readonly tax = signal('');
  ngOnInit() { const x = this.x(), rs = (n: number) => n ? String(n / 100) : ''; this.off.set(x.unpaid_days ? String(x.unpaid_days) : ''); this.extra.set(rs(x.extra)); this.cut.set(rs(x.cut)); this.note.set(x.note ?? ''); this.tax.set(x.tax_set != null ? String(x.tax_set / 100) : ''); }
  private readonly sums = computed(() => ({ unpaidDays: Number(this.off()) || 0, extra: this.extra() ? toPaise(this.extra()) : 0, cut: this.cut() ? toPaise(this.cut()) : 0, tax: this.tax() ? toPaise(this.tax()) : null }));
  /** The server works it out, so this is exactly what will be saved. The last figures stay while a new number is typed. */
  protected readonly live = load('pay.try', () => { const s = this.sums(); return s.unpaidDays <= 31 && s.unpaidDays * 2 % 1 === 0 && Number.isFinite(s.extra + s.cut + (s.tax ?? 0)) ? { month: this.month(), userId: this.x().userId, ...s } : null; }); protected readonly sum = this.live.data;
  protected rows(s: Row) { return ([['Unpaid days', -s.unpaid], ['Provident fund (PF)', -s.pf], ['ESI, health insurance', -s.esi], ['Professional tax', -s.pt], ['Income tax (TDS)', -s.tax], ['Added by the hospital: PF and ESI', s.er_pf + s.er_esi]] as [string, number][]).filter(r => r[1]); }
  protected async save() { if (await this.do.run('pay.edit', { month: this.month(), userId: this.x().userId, ...this.sums(), note: this.note() }, 'Saved')) this.done.emit(); }
}

/** Which deductions the hospital makes, and their limits. */
@Component({ selector: 'sc-pay-rules', imports: [UI], host: { class: 'stack' }, template: `@if (got.data(); as d) {<p class="muted">Filled in with India’s figures of December 2026, with Karnataka’s professional tax. Ask your accountant to confirm them.</p>
  <sc-toggle label="Provident fund (PF)" hint="12% from the person and 12% from the hospital" [(value)]="pf" /><sc-toggle label="ESI, health insurance" hint="0.75% from the person and 3.25% from the hospital" [(value)]="esi" /><sc-toggle label="Professional tax" hint="A fixed amount each month, set by the state" [(value)]="pt" /><sc-toggle label="Income tax (TDS)" hint="An estimate by the new tax rules. You can type another amount for each person" [(value)]="tax" />
  <sc-field class="short" label="Part of the salary that counts as wages, %" keys="numeric" [(value)]="wages" hint="By law at least 50" />@if (pf()) {<sc-field label="PF is taken on wages up to" prefix="₹" keys="decimal" [(value)]="pfMax" />}@if (esi()) {<sc-field label="ESI is for wages up to" prefix="₹" keys="decimal" [(value)]="esiMax" />}@if (pt()) {<sc-field label="Professional tax starts at a salary of" prefix="₹" keys="decimal" [(value)]="ptFrom" /><sc-field label="Professional tax each month" prefix="₹" keys="decimal" [(value)]="ptMonth" /><sc-field label="Professional tax in February" prefix="₹" keys="decimal" [(value)]="ptFeb" />}
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}<button sc [full]="true" [busy]="do.busy()" (click)="save()">Save</button>} @else {<sc-loading [error]="got.error()" />}` })
class PayRules extends View {
  readonly done = output<void>(); protected readonly got = load('pay.rules'); protected readonly do = doer(); private from<T>(f: (r: Row) => T, none: T) { return linkedSignal<T>(() => { const d = this.got.data(); return d ? f(d.rules) : none; }); }
  protected readonly pf = this.from(r => r.pf as boolean, false); protected readonly esi = this.from(r => r.esi as boolean, false); protected readonly pt = this.from(r => r.pt as boolean, false); protected readonly tax = this.from(r => r.tax as boolean, false);
  private rs(k: string) { return this.from(r => String(r[k] / 100), ''); } protected readonly wages = this.from(r => String(r.wages), ''); protected readonly pfMax = this.rs('pf_max'); protected readonly esiMax = this.rs('esi_max'); protected readonly ptFrom = this.rs('pt_from'); protected readonly ptMonth = this.rs('pt_month'); protected readonly ptFeb = this.rs('pt_feb');
  protected async save() { const p = (s: string) => s ? toPaise(s) : 0; if (await this.do.run('pay.rules.save', { pf: this.pf(), esi: this.esi(), pt: this.pt(), tax: this.tax(), wages: Number(this.wages()), pf_max: p(this.pfMax()), esi_max: p(this.esiMax()), pt_from: p(this.ptFrom()), pt_month: p(this.ptMonth()), pt_feb: p(this.ptFeb()) }, 'Saved')) this.done.emit(); }
}

/** One month of salaries: checked by an administrator, approved by the chairman, then paid. */
@Component({ selector: 'sc-salaries', imports: [UI, PayEdit, PayRules, Stepper], template: `
  <sc-page heading="Salaries" [deep]="true" [big]="got.data() ? short(got.data()!.total) : ''" [sub]="monthName(month()) + (got.data() ? ', ' + plural(got.data()!.list.length, 'person', 'people') : '')"><sc-stepper aside unit="Month" [label]="monthName(month())" [last]="month() >= now" (move)="month.set(step(month(), $event))" />
  @if (got.data(); as d) {
    @if (d.list.length) {<div class="panel stack mid"><div class="row between wrap"><div><p class="muted">{{ plural(d.list.length, 'person', 'people') }}, in all</p><p class="big-text w6 num">{{ rupees(d.total) }}</p></div><sc-tag [tone]="says[d.status][1]">{{ says[d.status][0] }}</sc-tag></div>
      @if (admin() && d.status === 'draft') {<sc-sure [label]="d.needsChairman ? 'Send to the chairman' : 'Close this month'" [sure]="'Yes, ' + rupees(d.total) + ' is right'" [busy]="do.busy() === 'pay.close'" (done)="do.run('pay.close', { month: month() }, d.needsChairman ? 'Sent to the chairman' : 'Closed. You can pay now')" /><p class="small muted">Check leave and unpaid days first. After this, the figures cannot change unless the chairman declines.</p>}
      @if (!admin() && d.status === 'waiting') {<button sc (click)="app.go('approvals')">Decide in Approvals</button>}
      @if (admin() && d.status === 'approved') {<sc-sure label="Mark all as paid" sure="Yes, everyone is paid" [busy]="do.busy() === 'pay.paid'" (done)="do.run('pay.paid', { month: month() }, 'Marked as paid. Everyone can see their payslip')" /><p class="small muted">Pay through your bank first. This app does not move the money.</p>}</div>}
    @if (d.dues.total) {<sc-section heading="PF, ESI and tax"><div class="list">@for (r of owed(d.dues); track r[0]) {<div class="row between"><p class="muted">{{ r[0] }}</p><p class="num">{{ rupees(r[1]) }}</p></div>}<div class="row between"><p class="w6">To pay on top of salaries</p><p class="w6 num">{{ rupees(d.dues.total) }}</p></div></div>
      @if (d.duesPaid) {<sc-tag tone="good" icon="check">Paid {{ dayTime(d.duesPaid) }}</sc-tag>} @else if (admin() && d.status === 'paid') {<sc-sure label="Mark PF, ESI and tax as paid" [sure]="'Yes, ' + rupees(d.dues.total) + ' is paid'" [busy]="do.busy() === 'pay.dues'" (done)="do.run('pay.dues', { month: month() }, 'Marked as paid and added to Spending')" />}</sc-section>}
    @if (admin()) {<button sc="line" icon="setup" (click)="rules.set(true)">Salary rules</button>}
    @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}@if (d.list.length > 8) {<sc-search [(value)]="q" label="Find a person" />}
    @if (d.list.length) {<div class="list">@for (x of list(); track x.userId) {@if (admin() && d.status === 'draft') {<button type="button" (click)="who.set(x)"><sc-face [name]="x.name" [size]="42" /><span class="grow"><b class="w6">{{ x.name }}</b><br /><span class="small muted">{{ about(x) }}</span>@if (changes(x)) {<br /><span class="small">{{ changes(x) }}</span>}</span><span class="num w6">{{ rupees(x.net) }}</span><sc-icon name="right" [size]="18" /></button>} @else {<div><sc-face [name]="x.name" [size]="42" /><span class="grow"><b class="w6">{{ x.name }}</b><br /><span class="small muted">{{ about(x) }}</span>@if (changes(x)) {<br /><span class="small">{{ changes(x) }}</span>}</span><span class="num w6">{{ rupees(x.net) }}</span></div>}}</div>}
    @else {<sc-empty icon="wallet">Set each person’s monthly salary first. Then this page works out the month for you</sc-empty>}
    @if (d.without.length && d.status === 'draft') {<sc-notice tone="warn">{{ d.without.length > 4 ? d.without.length + ' people have' : d.without.join(', ') + (d.without.length === 1 ? ' has' : ' have') }} no salary set, so they are not on this list.</sc-notice><button sc="plain" (click)="app.go('staff')">Set salaries in Staff</button>}
  } @else {<sc-loading [error]="got.error()" />}</sc-page>
  @if (who(); as x) {@if (got.data(); as d) {<sc-sheet [heading]="x.name" (closed)="who.set(null)"><sc-pay-edit [x]="x" [month]="month()" (done)="who.set(null)" /></sc-sheet>}}
  @if (rules()) {<sc-sheet heading="Salary rules" (closed)="rules.set(false)"><sc-pay-rules (done)="rules.set(false)" /></sc-sheet>}` })
export class Salaries extends View {
  protected readonly now = this.today().slice(0, 7); protected readonly month = signal(this.now); protected readonly got = load('pay.month', () => ({ month: this.month() })); protected readonly do = doer(); protected readonly who = signal<Row | null>(null); protected readonly q = signal(''); protected readonly rules = signal(false);
  protected owed(d: Row) { return ([['Provident fund (PF)', d.pf], ['ESI, health insurance', d.esi], ['Professional tax', d.pt], ['Income tax (TDS)', d.tax]] as [string, number][]).filter(r => r[1]); }
  protected readonly admin = computed(() => this.role() === 'admin'); protected readonly says = SAYS; protected readonly step = step; protected readonly monthName = monthName; protected readonly plural = plural; protected readonly short = short;
  protected readonly list = computed(() => (this.got.data()?.list ?? []).filter(x => matches(this.q(), x.name, this.roleName[x.role])));
  protected about(x: Row) { return `${this.roleName[x.role]}. ${x.duty ? `On duty ${days(x.duty)}` : 'No duty recorded'}${x.leave ? `, ${days(x.leave)} leave` : ''}`; }
  protected changes(x: Row) { return this.join(x.unpaid_days && `${days(x.unpaid_days)} unpaid`, x.extra && `${this.rupees(x.extra)} added`, (x.cut + x.pf + x.esi + x.pt + x.tax) && `${this.rupees(x.cut + x.pf + x.esi + x.pt + x.tax)} taken off`); }
}
